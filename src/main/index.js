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
  createStationDb
} from './db'
import { createAppMenu } from './menu'
import { getSpaceWeather } from './spacewx'
import { checkService, lookupCallsign } from './services'

let mainWindow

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
  ipcMain.handle('contacts:add', (_event, contact) => addContact(contact))
  ipcMain.handle('contacts:delete', (_event, id, operator) => deleteContact(id, operator))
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
