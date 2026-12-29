import net from 'node:net'
import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { spawn } from 'node:child_process'
import { app } from 'electron'

// CAT client for hamlib rigctld — plain TCP text protocol.
// Two modes:
//  - bundled: WT Log spawns its own rigctld (resources/rigctld/<platform>)
//    with the configured model/device/baud — like WSJT-X does internally.
//  - external: connects to a rigctld the user already runs (no model set).
// Default endpoint 127.0.0.1:4532. Read: \get_freq, \get_mode.
// Write: f <Hz>, m <mode>. Responses are single lines.

let socket = null
let buf = ''
let connected = false
let pollTimer = null
let reconnectTimer = null
let cmdQueue = [] // { cmd, resolve, timeout }
let cmdActive = null // { cmd, resolve, timer }
let skipLines = 0 // late replies to timed-out commands get discarded
let lastState = null
let onState = null
let rigChild = null
let opts = null
let failCount = 0

// Radio mode -> WT Log mode (read direction)
const READ_MODE_MAP = {
  USB: 'SSB',
  LSB: 'SSB',
  CW: 'CW',
  AM: 'AM',
  FM: 'FM',
  RTTY: 'RTTY',
  'CW-RTTY': 'RTTY',
  PKTUSB: 'Otro',
  PKTLSB: 'Otro',
  DIGI: 'Otro',
  PSK31: 'PSK31'
}

// WT Log mode -> hamlib mode token (write direction).
// SSB and digital modes need a sideband: USB at >=10 MHz, LSB below.
function writeMode(mode, freqKhz) {
  const sideband = freqKhz >= 10000 ? 'USB' : 'LSB'
  switch ((mode || '').toUpperCase()) {
    case 'SSB':
    case 'FT8':
    case 'FT4':
    case 'JT65':
    case 'PSK31':
      return sideband
    case 'CW':
    case 'AM':
    case 'FM':
    case 'RTTY':
      return mode.toUpperCase()
    default:
      return ''
  }
}

// rigctld has no request IDs, so commands must be strictly serialized:
// one outstanding command at a time, responses resolve FIFO. A timed-out
// command's late reply is discarded via skipLines to avoid desync.
function handleLine(line) {
  const text = line.trim()
  if (!text) return
  if (skipLines > 0) {
    skipLines--
    return
  }
  finishCmd(text)
}

function finishCmd(response) {
  if (!cmdActive) return
  clearTimeout(cmdActive.timer)
  const { resolve } = cmdActive
  cmdActive = null
  resolve(response)
  pumpCmd()
}

function pumpCmd() {
  if (cmdActive || !connected || !socket || !cmdQueue.length) return
  cmdActive = cmdQueue.shift()
  try {
    socket.write(`${cmdActive.cmd}\n`)
  } catch {
    finishCmd('')
    return
  }
  cmdActive.timer = setTimeout(() => {
    // Radio didn't answer in time — resolve empty and discard the late reply.
    skipLines++
    finishCmd('')
  }, cmdActive.timeout)
}

function sendCmd(cmd, timeoutMs = 3000) {
  return new Promise((resolve) => {
    if (!connected || !socket) return resolve('')
    cmdQueue.push({ cmd, resolve, timeout: timeoutMs })
    pumpCmd()
  })
}

async function readState() {
  const freqHz = parseInt(await sendCmd('\\get_freq'), 10)
  const modeRaw = await sendCmd('\\get_mode')
  const mode = READ_MODE_MAP[(modeRaw || '').toUpperCase()] || ''
  const freqKhz = Number.isFinite(freqHz) && freqHz > 0 ? freqHz / 1000 : 0
  if (!freqKhz && !mode) return null
  return { freqKhz, mode, connected: true }
}

async function poll() {
  const state = await readState()
  if (state) {
    if (!lastState) console.log(`[cat] estado inicial: ${state.freqKhz} kHz ${state.mode}`)
    lastState = state
    onState?.(state)
  } else {
    onState?.({ connected: false })
  }
}

// Resolves the bundled rigctld directory for this platform, or null when
// the binaries were not fetched (dev on an unsupported platform).
function rigctldDir() {
  const dir = `${process.platform}-${process.arch}`
  const exe = process.platform === 'win32' ? 'rigctld.exe' : 'rigctld'
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'rigctld', dir) : '',
    path.join(app.getAppPath(), 'resources', 'rigctld', dir)
  ]
  for (const d of candidates) {
    if (d && fs.existsSync(path.join(d, exe))) return { dir: d, exe: path.join(d, exe) }
  }
  return null
}

// Spawns the bundled rigctld daemon for the configured model/device.
// Returns true when the process started (readiness is confirmed by the
// TCP connect that follows).
function spawnRigctld() {
  if (rigChild || !opts?.model) return !!rigChild
  const found = rigctldDir()
  if (!found) {
    console.warn('[cat] rigctld bundled no encontrado — usando rigctld externo si existe')
    return false
  }
  const { dir, exe } = found
  const args = ['-m', String(opts.model), '-t', String(opts.port), '-T', '127.0.0.1']
  if (opts.device) args.push('-r', String(opts.device))
  if (opts.baud) args.push('-s', String(opts.baud))
  args.push('-v')
  // Bundled shared libs live in <dir>/lib on linux/macOS.
  const env = { ...process.env }
  const libDir = path.join(dir, 'lib')
  if (fs.existsSync(libDir)) {
    if (process.platform === 'linux') {
      env.LD_LIBRARY_PATH = `${libDir}${env.LD_LIBRARY_PATH ? `:${env.LD_LIBRARY_PATH}` : ''}`
    } else if (process.platform === 'darwin') {
      env.DYLD_LIBRARY_PATH = `${libDir}${env.DYLD_LIBRARY_PATH ? `:${env.DYLD_LIBRARY_PATH}` : ''}`
    }
  }
  console.log(`[cat] iniciando rigctld: ${exe} ${args.join(' ')}`)
  try {
    rigChild = spawn(exe, args, { stdio: ['ignore', 'pipe', 'pipe'], env })
  } catch (err) {
    console.error('[cat] no se pudo iniciar rigctld:', err.message)
    rigChild = null
    return false
  }
  rigChild.stdout.on('data', (d) => process.stdout.write(`[rigctld] ${d}`))
  rigChild.stderr.on('data', (d) => process.stderr.write(`[rigctld] ${d}`))
  rigChild.on('error', (err) => {
    console.error('[cat] rigctld error:', err.message)
    rigChild = null
  })
  rigChild.on('close', (code, signal) => {
    console.log(`[cat] rigctld terminó (code ${code}, signal ${signal})`)
    rigChild = null
    if (opts) scheduleReconnect()
  })
  return true
}

function killRigctld() {
  if (rigChild) {
    try {
      rigChild.kill()
    } catch {
      // already dead
    }
    rigChild = null
  }
}

function scheduleReconnect() {
  if (reconnectTimer || !opts) return
  // Exponential backoff: rigctld needs a moment to open its TCP port after
  // spawn, and a dead/misconfigured radio must not turn into a respawn storm.
  failCount++
  const base = rigChild ? 1500 : 5000
  const delay = Math.min(base * failCount, 30000)
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null
    connect()
  }, delay)
}

function openSocket() {
  socket = new net.Socket()
  socket.setNoDelay(true)
  socket.connect(opts.port, opts.host)
  socket.on('connect', () => {
    connected = true
    failCount = 0
    console.log(`[cat] conectado a rigctld ${opts.host}:${opts.port}`)
    poll()
  })
  socket.on('data', (chunk) => {
    buf += chunk.toString('utf8')
    let idx
    while ((idx = buf.indexOf('\n')) !== -1) {
      const line = buf.slice(0, idx)
      buf = buf.slice(idx + 1)
      if (line.trim()) handleLine(line)
    }
  })
  socket.on('error', (err) => console.error('[cat] socket error:', err.message))
  socket.on('close', () => {
    connected = false
    socket = null
    buf = ''
    cmdQueue = []
    if (cmdActive) {
      clearTimeout(cmdActive.timer)
      cmdActive.resolve('')
      cmdActive = null
    }
    skipLines = 0
    console.log('[cat] desconectado de rigctld')
    scheduleReconnect()
  })
}

function connect() {
  if (!opts || socket) return
  // If a rigctld is already serving the port (external daemon, or one owned
  // by another app like QLog), use it as a client instead of spawning our
  // own — only one process can own the radio's serial port.
  if (opts.model && !rigChild) {
    const probe = new net.Socket()
    probe.setTimeout(800)
    const proceed = (spawn) => {
      probe.destroy()
      if (spawn) spawnRigctld()
      openSocket()
    }
    probe.once('connect', () => proceed(false))
    probe.once('timeout', () => proceed(true))
    probe.once('error', () => proceed(true))
    probe.connect(opts.port, opts.host)
    return
  }
  if (opts.model) spawnRigctld()
  openSocket()
}

export function startCat({ host, port, model, device, baud, pollMs, onState: cb }) {
  stopCat()
  opts = {
    host: host || '127.0.0.1',
    port: parseInt(port, 10) || 4532,
    model: model ? String(model) : '',
    device: device || '',
    baud: parseInt(baud, 10) || 0,
    pollMs: parseInt(pollMs, 10) || 3000
  }
  onState = cb
  lastState = null
  failCount = 0
  connect()
  pollTimer = setInterval(poll, opts.pollMs)
}

export function stopCat() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  killRigctld()
  if (socket) {
    socket.destroy()
    socket = null
  }
  connected = false
  cmdQueue = []
  if (cmdActive) {
    clearTimeout(cmdActive.timer)
    cmdActive.resolve('')
    cmdActive = null
  }
  skipLines = 0
  onState = null
  opts = null
}

export function catGetState() {
  return lastState
}

// Lists available serial ports for the CAT device field.
// win32: PowerShell SerialPort.GetPortNames(); linux: /dev/ttyUSB|ACM|S*;
// macOS: /dev/cu.* (minus Bluetooth).
export function listSerialPorts() {
  return new Promise((resolve) => {
    const done = (err, stdout) => {
      if (err) return resolve([])
      resolve(
        stdout
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean)
      )
    }
    if (process.platform === 'win32') {
      execFile(
        'powershell.exe',
        ['-NoProfile', '-Command', '[System.IO.Ports.SerialPort]::GetPortNames()'],
        { timeout: 5000 },
        done
      )
    } else if (process.platform === 'darwin') {
      execFile(
        'sh',
        ['-c', 'ls /dev/cu.* 2>/dev/null | grep -v Bluetooth'],
        { timeout: 5000 },
        done
      )
    } else {
      execFile(
        'sh',
        ['-c', 'ls /dev/ttyUSB* /dev/ttyACM* /dev/ttyS* 2>/dev/null'],
        { timeout: 5000 },
        done
      )
    }
  })
}

// Sets frequency (kHz) and mode on the radio. Returns true on success.
export async function catSetFreqMode(freqKhz, mode) {
  if (!connected) {
    console.log('[cat] set freq/mode: no conectado a rigctld')
    return false
  }
  const hz = Math.round(parseFloat(freqKhz) * 1000)
  if (!Number.isFinite(hz) || hz <= 0) return false
  // rigctld: uppercase = set (F/M), lowercase = get (f/m).
  const freqResp = await sendCmd(`F ${hz}`, 4000)
  const m = writeMode(mode, parseFloat(freqKhz))
  const modeResp = m ? await sendCmd(`M ${m}`, 4000) : ''
  console.log(`[cat] set ${freqKhz} kHz ${mode}: f→"${freqResp}" m→"${modeResp}"`)
  return true
}
