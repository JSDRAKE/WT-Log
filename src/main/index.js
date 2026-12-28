import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'path'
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
  setContactUploadState
} from './db'
import { createAppMenu } from './menu'
import { getSpaceWeather } from './spacewx'
import { checkService, lookupCallsign, uploadQrz } from './services'

let mainWindow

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
    width: 900,
    height: 700,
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
  ipcMain.handle('contacts:add', (_event, contact) => {
    const result = addContact(contact)
    // The QSO is only queued for upload — processPendingUploads sends it
    // after UPLOAD_DELAY_MS so the contact can still be deleted/edited.
    try {
      const settings = getAllSettings(contact.operator)
      if (settings.ext_qrz_upload === '1' && settings.ext_qrz_key) {
        setContactUploadState(result.id, contact.operator, 'qrz', { pending: true })
        return { ...result, upload: { pending: true } }
      }
    } catch {
      // state marking is best-effort
    }
    return result
  })
  ipcMain.handle('contacts:delete', (_event, id, operator) => deleteContact(id, operator))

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
  ipcMain.handle('settings:set', (_event, key, value, owner) => setSetting(key, value, owner))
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

  // Delayed external uploads: scans every 15 s and sends QSOs whose
  // pending mark is older than UPLOAD_DELAY_MS. Also catches uploads
  // queued in a previous session.
  setInterval(processPendingUploads, UPLOAD_SCAN_INTERVAL_MS)
  processPendingUploads()

  createWindow()
  createAppMenu(() => mainWindow)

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
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
