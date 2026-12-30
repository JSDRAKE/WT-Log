import dgram from 'node:dgram'

// N1MM Logger+ / DXLog UDP broadcast — XML contactinfo packets.
// DXLog emits the same format when "Use N1MM QSO Format" is enabled.
// Docs: n1mmwp.hamdocs.com/appendices/external-udp-broadcasts/
// Default port 12060. Frequencies arrive in 10 Hz units.

let socket = null
let onMessage = null
let retryTimer = null

function decodeEntities(s) {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&amp;/g, '&')
}

function xmlFields(xml) {
  const fields = {}
  const re = /<([A-Za-z0-9_]+)>([^<]*)<\/\1>/g
  let m
  while ((m = re.exec(xml))) {
    fields[m[1].toLowerCase()] = decodeEntities(m[2].trim())
  }
  return fields
}

// N1MM timestamps are local PC time: "YYYY-MM-DD HH:MM:SS".
function parseTimestamp(value) {
  if (!value) return null
  const d = new Date(value.replace(' ', 'T'))
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

function bandToKhz(band) {
  // band is MHz with a localized delimiter, e.g. "3.5" or "3,5"
  const mhz = parseFloat(String(band || '').replace(',', '.'))
  return Number.isFinite(mhz) && mhz > 0 ? mhz * 1000 : 0
}

// Parses one UDP datagram. Returns { action, ...contact } or null.
export function parseN1mmMessage(buf) {
  const xml = buf.toString('utf8')
  const action = /<contactinfo[\s>]/.test(xml)
    ? 'info'
    : /<contactreplace[\s>]/.test(xml)
      ? 'replace'
      : /<contactdelete[\s>]/.test(xml)
        ? 'delete'
        : null
  if (!action) return null

  const f = xmlFields(xml)
  const callsign = (f.call || '').toUpperCase()
  if (!callsign) return null

  const freqKhz =
    (parseFloat(f.txfreq) || 0) / 100 || (parseFloat(f.rxfreq) || 0) / 100 || bandToKhz(f.band)

  const notes = [f.comment, f.misctext].filter(Boolean).join(' — ')

  return {
    action,
    id: f.id || '',
    datetime: parseTimestamp(f.timestamp) || parseTimestamp(f.oldtimestamp),
    oldDateTime: parseTimestamp(f.oldtimestamp),
    oldCallsign: (f.oldcall || '').toUpperCase(),
    frequency_khz: freqKhz,
    mode: f.mode || '',
    callsign,
    name: f.name || '',
    rst_sent: f.snt || '',
    rst_rcvd: f.rcv || '',
    locator: (f.gridsquare || '').toUpperCase(),
    station: f.stationprefix || f.mycall || '',
    myCall: (f.mycall || '').toUpperCase(),
    notes
  }
}

export function startN1mm({ port, onMessage: cb }) {
  stopN1mm()
  onMessage = cb
  let attempts = 0

  const bind = () => {
    socket = dgram.createSocket({ type: 'udp4', reuseAddr: true })
    socket.on('message', (msg) => {
      try {
        const parsed = parseN1mmMessage(msg)
        if (parsed) onMessage?.(parsed)
      } catch (err) {
        console.error('[n1mm] failed to parse datagram:', err.message)
      }
    })
    socket.on('error', (err) => {
      console.error('[n1mm] UDP socket error:', err.message)
      // Transient bind failures (port still held by a previous instance
      // shutting down, etc.) — retry instead of leaving the listener dead.
      const code = err.code || ''
      if ((code === 'EACCES' || code === 'EADDRINUSE') && attempts < 15) {
        attempts++
        try {
          socket.close()
        } catch {
          // already closed
        }
        socket = null
        retryTimer = setTimeout(bind, 1000)
      }
    })
    socket.bind(port, '0.0.0.0')
  }
  bind()
}

export function stopN1mm() {
  if (retryTimer) {
    clearTimeout(retryTimer)
    retryTimer = null
  }
  if (socket) {
    try {
      socket.close()
    } catch {
      // already closed
    }
    socket = null
  }
  onMessage = null
}

// ---------------------------------------------------------------------------
// Outbound: WT Log sends QSO packets to Log4OM / N1MM / DXLog listeners.
// ---------------------------------------------------------------------------

function xmlEscape(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

const pad2 = (n) => String(n).padStart(2, '0')

// N1MM timestamps are local PC time: "YYYY-MM-DD HH:MM:SS".
function localTimestamp(iso) {
  const d = iso ? new Date(iso) : new Date()
  if (Number.isNaN(d.getTime())) return ''
  return (
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ` +
    `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
  )
}

function field(name, value) {
  const v = String(value ?? '').trim()
  return v ? `<${name}>${xmlEscape(v)}</${name}>` : ''
}

// Builds a <contactinfo> XML datagram in N1MM format.
export function buildN1mmContactinfo(qso) {
  const freqKhz = parseFloat(qso.frequency_khz) || 0
  const freq10hz = Math.round(freqKhz * 100)
  const bandMhz = freqKhz > 0 ? parseFloat((freqKhz / 1000).toFixed(4)) : 0
  return (
    `<?xml version="1.0" encoding="utf-8"?>` +
    `<contactinfo>` +
    field('app', 'WTLog') +
    field('mycall', qso.myCall) +
    field('stationprefix', qso.station) +
    field('timestamp', localTimestamp(qso.datetime)) +
    field('band', bandMhz) +
    field('rxfreq', freq10hz) +
    field('txfreq', freq10hz) +
    field('mode', qso.mode) +
    field('call', (qso.callsign || '').toUpperCase()) +
    field('snt', qso.rst_sent) +
    field('rcv', qso.rst_rcvd) +
    field('gridsquare', (qso.locator || '').toUpperCase()) +
    field('name', qso.name) +
    field('comment', qso.notes) +
    field('ID', qso.id) +
    `</contactinfo>`
  )
}

// Builds a <contactdelete> XML datagram in N1MM format.
export function buildN1mmContactdelete(qso) {
  return (
    `<?xml version="1.0" encoding="utf-8"?>` +
    `<contactdelete>` +
    field('app', 'WTLog') +
    field('mycall', qso.myCall) +
    field('timestamp', localTimestamp(qso.datetime)) +
    field('call', (qso.callsign || '').toUpperCase()) +
    field('ID', qso.id) +
    `</contactdelete>`
  )
}

// Sends one XML datagram. Resolves true on success, false on error.
export function sendN1mmPacket(xml, { host = '127.0.0.1', port = 12060 } = {}) {
  return new Promise((resolve) => {
    const s = dgram.createSocket('udp4')
    s.once('error', (err) => {
      console.error('[n1mm-out] send failed:', err.message)
      s.close()
      resolve(false)
    })
    s.send(Buffer.from(xml, 'utf8'), port, host, (err) => {
      s.close()
      if (err) {
        console.error('[n1mm-out] send failed:', err.message)
        resolve(false)
      } else {
        resolve(true)
      }
    })
  })
}
