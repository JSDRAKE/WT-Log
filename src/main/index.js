import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'path'
import { writeFileSync, readFileSync } from 'fs'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import {
  listContacts,
  addContact,
  deleteContact,
  listOperators,
  addOperator,
  deleteOperator,
  getAllSettings,
  setSetting,
  getDbInfo,
  listStationDbs,
  createStationDb,
  getContact,
  setContactUploadState,
  updateContact,
  findContactByExternalId,
  stationDbExists
} from './db'
import { createAppMenu } from './menu'
import { getSpaceWeather } from './spacewx'
import {
  checkService,
  lookupCallsign,
  uploadQrz,
  contactsToAdif,
  contactToAdif,
  adifToContacts
} from './services'
import { autoUpdater } from 'electron-updater'
import { startWsJtx, stopWsJtx } from './wsjtx'
import { startCat, stopCat, catSetFreqMode, catGetState, listSerialPorts } from './cat'
import {
  startN1mm,
  stopN1mm,
  buildN1mmContactinfo,
  buildN1mmContactdelete,
  sendN1mmPacket
} from './n1mm'
import { randomUUID } from 'crypto'

let mainWindow
let logWindow = null

// QSOs marked pending are uploaded to QRZ only after this delay, giving
// the operator time to delete (or fix) a mistakenly logged contact.
const UPLOAD_DELAY_MS = 60_000
const UPLOAD_SCAN_INTERVAL_MS = 15_000

async function processPendingUploads() {
  const cutoff = Date.now() - UPLOAD_DELAY_MS
  for (const op of listOperators()) {
    for (const contact of listContacts(op.callsign)) {
      let state
      try {
        state = JSON.parse(contact.ext_state || '{}')
      } catch {
        continue
      }
      const qrz = state.qrz
      if (!qrz?.pending) continue
      const queuedAt = Date.parse(qrz.at || '')
      if (!queuedAt || queuedAt > cutoff) continue
      try {
        const upload = await uploadQrz(contact, op.callsign)
        setContactUploadState(contact.id, op.callsign, 'qrz', {
          ok: upload.ok,
          logid: upload.logid,
          error: upload.ok ? undefined : upload.message
        })
      } catch (err) {
        setContactUploadState(contact.id, op.callsign, 'qrz', { ok: false, error: err.message })
      }
    }
  }
}

// Saves a contact and, when the profile has QRZ auto-upload enabled,
// marks it pending for the delayed upload queue.
function insertContactWithUploadQueue(contact) {
  const result = addContact(contact)
  try {
    const settings = getAllSettings(contact.operator)
    if (settings.ext_qrz_upload === '1' && settings.ext_qrz_key) {
      setContactUploadState(result.id, contact.operator, 'qrz', { pending: true })
    }
  } catch {
    // state marking is best-effort
  }
  return result
}

// Resolves which profile an externally received QSO belongs to: the
// profile matching the sender's "my call", else the active profile,
// else the first one.
function resolveExternalOperator(myCall) {
  const operators = listOperators()
  if (operators.length === 0) return ''
  const call = (myCall || '').toUpperCase()
  const match = operators.find((o) => o.callsign === call)
  if (match) return match.callsign
  const active = getAllSettings(null).active_operator
  return operators.find((o) => o.callsign === active)?.callsign || operators[0].callsign
}

function notifyContactsChanged() {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('contacts:changed')
  }
}

// Keys of externally received QSOs currently being processed (dedup
// guard across the async lookup gap).
const externalInFlight = new Set()

// Fills missing name/locator via the configured external lookup services
// (QRZ first, HAMQTH fallback) for contacts received from external apps.
async function enrichWithLookup(callsign, operator, fields) {
  if (!callsign || (fields.name && fields.locator)) return fields
  try {
    const res = await lookupCallsign(callsign, operator)
    console.log(`[lookup] ${callsign} (${operator}):`, JSON.stringify(res))
    if (res.ok) {
      return {
        ...fields,
        name: fields.name || res.name || '',
        locator: fields.locator || res.locator || ''
      }
    }
  } catch {
    // lookup is best-effort
  }
  return fields
}

// WSJT-X/JTDX UDP listener — receives "QSO Logged" datagrams and stores
// them in the matching profile's database.
async function handleWsJtxQso(qso) {
  console.log('[wsjtx] QSO recibido:', qso.callsign, qso.myCall)
  const operator = resolveExternalOperator(qso.myCall)
  if (!operator) return
  const iso = new Date(qso.datetime).getTime()
  const duplicate = listContacts(operator).some(
    (c) => c.callsign === qso.callsign && Math.abs(new Date(c.datetime).getTime() - iso) < 120_000
  )
  if (duplicate) return
  const settings = getAllSettings(operator)
  const flightKey = `${operator}|${qso.callsign}|${new Date(qso.datetime).getTime()}`
  if (externalInFlight.has(flightKey)) return
  externalInFlight.add(flightKey)
  try {
    const enriched = await enrichWithLookup(qso.callsign, operator, {
      datetime: qso.datetime,
      frequency_khz: qso.frequency_khz,
      mode: qso.mode,
      callsign: qso.callsign,
      name: qso.name,
      rst_sent: qso.rst_sent,
      rst_rcvd: qso.rst_rcvd,
      locator: qso.locator,
      station: settings.station_name || qso.station || '',
      operator,
      notes: qso.notes,
      time_off: new Date().toISOString().slice(11, 19)
    })
    const result = insertContactWithUploadQueue(enriched)
    if (result?.id) {
      maybeSendContactUdp(operator, { ...enriched, id: result.id })
    }
    notifyContactsChanged()
  } finally {
    externalInFlight.delete(flightKey)
  }
}

// N1MM/DXLog UDP listener — contactinfo adds, contactreplace updates
// and contactdelete removals, matched by the packet's GUID stored in
// ext_state.n1mm.id.
async function handleN1mmMessage(msg) {
  console.log('[n1mm]', msg.action, msg.callsign, msg.myCall)
  const operator = resolveExternalOperator(msg.myCall)
  if (!operator) return

  if (msg.action === 'delete') {
    const existing =
      findContactByExternalId(operator, 'n1mm', msg.id) ||
      listContacts(operator).find((c) => {
        const ref = msg.oldDateTime || msg.datetime
        return (
          c.callsign === msg.callsign &&
          ref &&
          Math.abs(new Date(c.datetime).getTime() - new Date(ref).getTime()) < 120_000
        )
      })
    if (existing) {
      deleteContact(existing.id, operator)
      notifyContactsChanged()
    }
    return
  }

  if (msg.action === 'replace') {
    const existing =
      findContactByExternalId(operator, 'n1mm', msg.id) ||
      listContacts(operator).find((c) => {
        const ref = msg.oldDateTime || msg.datetime
        return (
          c.callsign === (msg.oldCallsign || msg.callsign) &&
          ref &&
          Math.abs(new Date(c.datetime).getTime() - new Date(ref).getTime()) < 120_000
        )
      })
    if (existing) {
      updateContact(existing.id, operator, {
        datetime: msg.datetime,
        frequency_khz: msg.frequency_khz,
        mode: msg.mode,
        callsign: msg.callsign,
        name: msg.name,
        rst_sent: msg.rst_sent,
        rst_rcvd: msg.rst_rcvd,
        locator: msg.locator,
        notes: msg.notes,
        station: getAllSettings(operator).station_name || msg.station || ''
      })
      notifyContactsChanged()
    }
    return
  }

  // contactinfo — new QSO
  if (!msg.datetime) return
  const iso = new Date(msg.datetime).getTime()
  const already =
    findContactByExternalId(operator, 'n1mm', msg.id) ||
    listContacts(operator).find(
      (c) => c.callsign === msg.callsign && Math.abs(new Date(c.datetime).getTime() - iso) < 120_000
    )
  if (already) return
  const flightKey = `${operator}|${msg.callsign}|${iso}|n1mm`
  if (externalInFlight.has(flightKey)) return
  externalInFlight.add(flightKey)
  try {
    const fields = await enrichWithLookup(msg.callsign, operator, {
      datetime: msg.datetime,
      frequency_khz: msg.frequency_khz,
      mode: msg.mode,
      callsign: msg.callsign,
      name: msg.name,
      rst_sent: msg.rst_sent,
      rst_rcvd: msg.rst_rcvd,
      locator: msg.locator,
      station: getAllSettings(operator).station_name || msg.station || '',
      operator,
      notes: msg.notes,
      time_off: new Date().toISOString().slice(11, 19)
    })
    const result = insertContactWithUploadQueue(fields)
    if (msg.id) setContactUploadState(result.id, operator, 'n1mm', { id: msg.id })
    notifyContactsChanged()
  } finally {
    externalInFlight.delete(flightKey)
  }
}

// Sends a contactinfo/contactdelete datagram to the UDP listeners
// configured in Conexiones (Log4OM / N1MM / DXLog). The GUID we send
// is stored in ext_state.udpout.sent_id so deletes can echo back the
// same ID. Contacts received FROM n1mm are never echoed (loop guard
// is at the call sites).
async function maybeSendContactUdp(operator, contact, { remove = false } = {}) {
  const s = getAllSettings(operator)
  if (s.conn_udp_enabled !== '1') return
  const host = s.conn_host || '127.0.0.1'
  const port = parseInt(s.conn_port, 10) || 12060
  const format = s.conn_udp_format === 'adif' ? 'adif' : 'n1mm'

  // ADIF has no delete concept — only contactinfo is sent in that mode.
  if (remove && format === 'adif') return

  let ext = {}
  try {
    ext = JSON.parse(contact.ext_state || '{}')
  } catch {
    // corrupted state
  }
  const sentId = ext.udpout?.sent_id || ext.n1mm?.id || ''
  const guid = remove ? sentId : randomUUID()
  if (!guid) return

  let xml
  if (format === 'adif') {
    try {
      xml = contactToAdif(
        { ...contact, station: contact.station || s.station_name || operator },
        operator
      )
    } catch (err) {
      console.error('[udp-out] ADIF build failed:', err.message)
      return
    }
  } else {
    const qso = {
      myCall: operator,
      station: contact.station || s.station_name || '',
      callsign: contact.callsign,
      datetime: contact.datetime,
      frequency_khz: contact.frequency_khz,
      mode: contact.mode,
      name: contact.name,
      rst_sent: contact.rst_sent,
      rst_rcvd: contact.rst_rcvd,
      locator: contact.locator,
      notes: contact.notes,
      id: guid
    }
    xml = remove ? buildN1mmContactdelete(qso) : buildN1mmContactinfo(qso)
  }
  const ok = await sendN1mmPacket(xml, { host, port })
  console.log(`[udp-out] ${format} → ${host}:${port} ${ok ? 'OK' : 'FAIL'}:`, xml.slice(0, 300))
  if (ok && !remove && contact.id) {
    setContactUploadState(contact.id, operator, 'udpout', { sent_id: guid })
  }
}

function refreshN1mmListener() {
  const global = getAllSettings(null)
  const op = global.active_operator || ''
  const s = op ? getAllSettings(op) : {}
  const enabled = s.n1mm_udp_enabled === '1'
  const port = parseInt(s.n1mm_udp_port, 10) || 12060
  if (enabled && op) {
    startN1mm({ port, onMessage: handleN1mmMessage })
  } else {
    stopN1mm()
  }
}

function refreshCatListener() {
  const global = getAllSettings(null)
  const op = global.active_operator || ''
  const s = op ? getAllSettings(op) : {}
  const enabled = s.cat_enabled === '1'
  if (enabled) {
    startCat({
      host: '127.0.0.1',
      port: 4532,
      model: s.cat_model || '',
      device: s.cat_device || '',
      baud: s.cat_baud || '',
      pollMs: 3000,
      onState: (state) => {
        for (const win of BrowserWindow.getAllWindows()) {
          if (!win.isDestroyed()) win.webContents.send('cat:state', state)
        }
      }
    })
  } else {
    stopCat()
  }
}

function refreshWsJtxListener() {
  const global = getAllSettings(null)
  const op = global.active_operator || ''
  const s = op ? getAllSettings(op) : {}
  const enabled = s.swjtx_udp_enabled === '1'
  const port = parseInt(s.swjtx_udp_port, 10) || 2237
  if (enabled && op) {
    startWsJtx({ port, onQso: handleWsJtxQso })
  } else {
    stopWsJtx()
  }
}

// Checks GitHub Releases for a newer version (packaged builds only).
// Downloads happen silently; when ready, the renderer is notified via
// 'update:ready' and shows the update modal.
function initAutoUpdater() {
  if (!app.isPackaged) return
  autoUpdater.autoDownload = true
  autoUpdater.on('update-available', (info) =>
    console.log('[updater] nueva versión disponible:', info.version)
  )
  autoUpdater.on('update-not-available', () => console.log('[updater] la app está actualizada'))
  autoUpdater.on('update-downloaded', (info) => {
    console.log('[updater] descarga completa:', info.version)
    mainWindow?.webContents.send('update:ready', { version: info.version })
  })
  autoUpdater.on('error', (err) => console.error('[updater] error:', err.message))
  autoUpdater.checkForUpdates().catch((err) => console.error('[updater] check failed:', err))
}

const gotLock = app.requestSingleInstanceLock()

if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })
}

function createWindow() {
  // Create the browser window.
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 950,
    show: false,
    autoHideMenuBar: false,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))

  // Contacts (QSO logbook)
  ipcMain.handle('contacts:list', (_event, operator) => listContacts(operator))
  ipcMain.handle('contacts:add', async (_event, contact) => {
    // The QSO is only queued for upload — processPendingUploads sends it
    // after UPLOAD_DELAY_MS so the contact can still be deleted/edited.
    const result = insertContactWithUploadQueue(contact)
    await maybeSendContactUdp(contact.operator, { ...contact, id: result.id })
    try {
      const s = getAllSettings(contact.operator)
      if (s.cat_enabled === '1' && s.cat_set_on_save === '1') {
        const ok = await catSetFreqMode(contact.frequency_khz, contact.mode)
        console.log(`[cat] set freq/mode ${contact.frequency_khz} kHz ${contact.mode}: ${ok ? 'OK' : 'falló'}`)
      }
    } catch (err) {
      console.error('[cat] set on save failed:', err.message)
    }
    notifyContactsChanged()
    return result
  })
  ipcMain.handle('contacts:update', async (_event, id, operator, fields) => {
    const ok = updateContact(id, operator, fields)
    if (ok) notifyContactsChanged()
    return { ok }
  })
  // Bulk-enriches contacts missing name and/or locator via the
  // configured lookup services (QRZ -> HAMQTH). Only empty fields are
  // filled; existing values are never overwritten. Progress is pushed
  // to the caller as 'contacts:enrich-progress' events.
  ipcMain.handle('contacts:enrich', async (event, operator) => {
    const targets = listContacts(operator).filter((c) => !c.name || !c.locator)
    let updated = 0
    let failed = 0
    for (let i = 0; i < targets.length; i++) {
      const c = targets[i]
      try {
        const res = await lookupCallsign(c.callsign, operator)
        if (res?.ok && (res.name || res.locator)) {
          updateContact(c.id, operator, {
            name: c.name || res.name || '',
            locator: c.locator || res.locator || ''
          })
          updated++
        } else {
          failed++
        }
      } catch {
        failed++
      }
      event.sender.send('contacts:enrich-progress', { done: i + 1, total: targets.length })
      // Be gentle with the lookup services.
      await new Promise((r) => setTimeout(r, 120))
    }
    if (updated > 0) notifyContactsChanged()
    return { ok: true, total: targets.length, updated, failed }
  })

  ipcMain.handle('contacts:delete', async (_event, id, operator) => {
    const contact = getContact(id, operator)
    if (contact) await maybeSendContactUdp(operator, contact, { remove: true })
    deleteContact(id, operator)
    notifyContactsChanged()
  })

  // External logbook uploads
  ipcMain.handle('upload:qrzOne', async (_event, id, operator) => {
    const contact = getContact(id, operator)
    if (!contact) return { ok: false, message: 'Contacto no encontrado' }
    try {
      const upload = await uploadQrz(contact, operator)
      setContactUploadState(id, operator, 'qrz', {
        ok: upload.ok,
        logid: upload.logid,
        error: upload.ok ? undefined : upload.message
      })
      return upload
    } catch (err) {
      setContactUploadState(id, operator, 'qrz', { ok: false, error: err.message })
      return { ok: false, message: err.message }
    }
  })
  ipcMain.handle('upload:qrzPending', async (_event, operator) => {
    const summary = { uploaded: 0, failed: 0, skipped: 0, errors: [] }
    for (const contact of listContacts(operator)) {
      try {
        const state = JSON.parse(contact.ext_state || '{}')
        if (state.qrz?.ok) {
          summary.skipped++
          continue
        }
      } catch {
        // corrupted state — treat as pending
      }
      try {
        const upload = await uploadQrz(contact, operator)
        setContactUploadState(contact.id, operator, 'qrz', {
          ok: upload.ok,
          logid: upload.logid,
          error: upload.ok ? undefined : upload.message
        })
        if (upload.ok) summary.uploaded++
        else {
          summary.failed++
          summary.errors.push(`${contact.callsign}: ${upload.message}`)
        }
      } catch (err) {
        summary.failed++
        summary.errors.push(`${contact.callsign}: ${err.message}`)
        setContactUploadState(contact.id, operator, 'qrz', { ok: false, error: err.message })
      }
    }
    return summary
  })
  ipcMain.handle('operators:list', () => listOperators())
  ipcMain.handle('operators:add', (_event, callsign, name) => addOperator(callsign, name))
  ipcMain.handle('operators:remove', (_event, callsign) => deleteOperator(callsign))
  ipcMain.handle('settings:getAll', (_event, owner) => getAllSettings(owner))
  ipcMain.handle('settings:set', (_event, key, value, owner) => {
    setSetting(key, value, owner)
    if (
      key === 'active_operator' ||
      key.startsWith('swjtx_') ||
      key.startsWith('n1mm_') ||
      key.startsWith('cat_')
    ) {
      refreshWsJtxListener()
      refreshN1mmListener()
      refreshCatListener()
    }
  })
  ipcMain.handle('db:info', () => getDbInfo())
  ipcMain.handle('db:listStations', () => listStationDbs())
  ipcMain.handle('db:createStation', (_event, callsign, dir) => createStationDb(callsign, dir))
  ipcMain.handle('dialog:pickDirectory', async (_event, defaultPath) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Elegir carpeta para la base de datos',
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: defaultPath || undefined
    })
    return result.canceled ? null : result.filePaths[0]
  })
  ipcMain.handle('app:info', () => ({ version: app.getVersion() }))
  ipcMain.handle('spacewx:current', () => getSpaceWeather())
  ipcMain.handle('services:check', (_event, service, owner) => checkService(service, owner))
  ipcMain.handle('services:lookup', (_event, callsign, owner) => lookupCallsign(callsign, owner))

  // Auto-update: checkForUpdates downloads silently; when finished the
  // renderer shows the update modal. quitAndInstall restarts and applies.
  ipcMain.handle('update:check', () => {
    if (!app.isPackaged) return { ok: false, message: 'Solo disponible en la versión instalada' }
    autoUpdater.checkForUpdates().catch((err) => {
      console.error('[updater] check failed:', err.message)
    })
    return { ok: true }
  })
  ipcMain.handle('cat:state', () => catGetState())
  ipcMain.handle('cat:listPorts', () => listSerialPorts())
  ipcMain.handle('cat:set', (_event, freqKhz, mode) => catSetFreqMode(freqKhz, mode))
  ipcMain.handle('update:install', () => {
    autoUpdater.quitAndInstall()
  })

  // Opens (or focuses) the standalone full-log window. It loads the
  // same renderer with the #/log hash, which renders LogWindow instead
  // of the main UI.
  ipcMain.handle('window:openLog', () => {
    if (logWindow && !logWindow.isDestroyed()) {
      logWindow.focus()
      return { ok: true }
    }
    logWindow = new BrowserWindow({
      width: 1200,
      height: 800,
      autoHideMenuBar: true,
      title: 'WT Log — Contactos',
      ...(process.platform === 'linux' ? { icon } : {}),
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        sandbox: false
      }
    })
    logWindow.on('closed', () => {
      logWindow = null
    })
    if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
      logWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#/log`)
    } else {
      logWindow.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'log' })
    }
    return { ok: true }
  })

  ipcMain.handle('adif:export', async (_event, options = {}) => {
    const { operator, from, to } = options
    let contacts = listContacts(operator)
    if (from || to) {
      const fromTs = from ? new Date(`${from}T00:00:00`).getTime() : -Infinity
      const toTs = to ? new Date(`${to}T23:59:59.999`).getTime() : Infinity
      contacts = contacts.filter((c) => {
        const t = new Date(c.datetime).getTime()
        return t >= fromTs && t <= toTs
      })
    }
    if (contacts.length === 0)
      return { ok: false, message: 'No hay contactos para exportar en ese rango' }
    const stationCall = getAllSettings(operator).station_name || operator || ''
    const { adif, skipped } = contactsToAdif(contacts, stationCall, app.getVersion())
    const now = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    const stamp =
      `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` +
      `-${pad(now.getHours())}${pad(now.getMinutes())}`
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Exportar contactos a ADIF',
      defaultPath: `${operator || 'wt-log'}-${stamp}.adi`,
      filters: [{ name: 'ADIF', extensions: ['adi'] }]
    })
    if (result.canceled || !result.filePath) return { ok: false, canceled: true }
    writeFileSync(result.filePath, adif, 'utf8')
    return { ok: true, path: result.filePath, count: contacts.length - skipped.length, skipped }
  })

  ipcMain.handle('adif:import', async (_event, options = {}) => {
    const { operator } = options
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Importar contactos desde ADIF',
      properties: ['openFile'],
      filters: [
        { name: 'ADIF', extensions: ['adi', 'adif'] },
        { name: 'Todos los archivos', extensions: ['*'] }
      ]
    })
    if (result.canceled || result.filePaths.length === 0) return { ok: false, canceled: true }
    const filePath = result.filePaths[0]
    let parsed
    try {
      parsed = adifToContacts(readFileSync(filePath, 'utf8'))
    } catch (err) {
      return { ok: false, message: `No se pudo leer el archivo: ${err.message}` }
    }
    if (parsed.contacts.length === 0)
      return { ok: false, message: 'El archivo no contiene registros ADIF válidos', path: filePath }
    if (operator && !stationDbExists(operator))
      return {
        ok: false,
        message: 'Este perfil no tiene base de datos. Creala desde Configuración → Base de datos.'
      }

    // Dedup against existing contacts and within the file itself
    // (same callsign + datetime = same QSO).
    const seen = new Set(listContacts(operator).map((c) => `${c.callsign}|${c.datetime}`))
    let imported = 0
    const skipped = [...parsed.skipped]
    for (const c of parsed.contacts) {
      const key = `${c.callsign}|${c.datetime}`
      if (seen.has(key)) {
        skipped.push({ callsign: c.callsign, reason: 'duplicado' })
        continue
      }
      seen.add(key)
      try {
        addContact({ ...c, operator, station: c.station || operator || '' })
        imported++
      } catch (err) {
        skipped.push({ callsign: c.callsign, reason: err.message })
      }
    }
    if (imported > 0) notifyContactsChanged()
    return { ok: true, path: filePath, imported, skipped }
  })

  // Delayed external uploads: scans every 15 s and sends QSOs whose
  // pending mark is older than UPLOAD_DELAY_MS. Also catches uploads
  // queued in a previous session.
  setInterval(processPendingUploads, UPLOAD_SCAN_INTERVAL_MS)
  processPendingUploads()
  refreshWsJtxListener()
  refreshN1mmListener()
  refreshCatListener()

  createWindow()
  createAppMenu(() => mainWindow)
  initAutoUpdater()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  stopCat()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
