import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  contacts: {
    list: (operator) => ipcRenderer.invoke('contacts:list', operator),
    add: (contact) => ipcRenderer.invoke('contacts:add', contact),
    update: (id, operator, fields) => ipcRenderer.invoke('contacts:update', id, operator, fields),
    enrich: (operator) => ipcRenderer.invoke('contacts:enrich', operator),
    remove: (id, operator) => ipcRenderer.invoke('contacts:delete', id, operator)
  },
  operators: {
    list: () => ipcRenderer.invoke('operators:list'),
    add: (callsign, name) => ipcRenderer.invoke('operators:add', callsign, name),
    remove: (callsign) => ipcRenderer.invoke('operators:remove', callsign)
  },
  settings: {
    getAll: (owner) => ipcRenderer.invoke('settings:getAll', owner),
    set: (key, value, owner) => ipcRenderer.invoke('settings:set', key, value, owner)
  },
  dbInfo: () => ipcRenderer.invoke('db:info'),
  listStationDbs: () => ipcRenderer.invoke('db:listStations'),
  createStationDb: (callsign, dir) => ipcRenderer.invoke('db:createStation', callsign, dir),
  pickDirectory: (defaultPath) => ipcRenderer.invoke('dialog:pickDirectory', defaultPath),
  appInfo: () => ipcRenderer.invoke('app:info'),
  spacewx: {
    current: () => ipcRenderer.invoke('spacewx:current')
  },
  checkService: (service, owner) => ipcRenderer.invoke('services:check', service, owner),
  lookupCallsign: (callsign, owner) => ipcRenderer.invoke('services:lookup', callsign, owner),
  uploadQrzOne: (id, operator) => ipcRenderer.invoke('upload:qrzOne', id, operator),
  uploadQrzPending: (operator) => ipcRenderer.invoke('upload:qrzPending', operator),
  exportAdif: (options) => ipcRenderer.invoke('adif:export', options),
  importAdif: (operator) => ipcRenderer.invoke('adif:import', { operator }),
  openLogWindow: () => ipcRenderer.invoke('window:openLog'),
  onMenu: (channel, callback) => {
    const listener = () => callback()
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  },
  onEnrichProgress: (callback) => {
    const listener = (_event, info) => callback(info)
    ipcRenderer.on('contacts:enrich-progress', listener)
    return () => ipcRenderer.removeListener('contacts:enrich-progress', listener)
  },
  onContactsChanged: (callback) => {
    const listener = () => callback()
    ipcRenderer.on('contacts:changed', listener)
    return () => ipcRenderer.removeListener('contacts:changed', listener)
  },
  cat: {
    state: () => ipcRenderer.invoke('cat:state'),
    listPorts: () => ipcRenderer.invoke('cat:listPorts'),
    set: (freqKhz, mode) => ipcRenderer.invoke('cat:set', freqKhz, mode),
    onState: (callback) => {
      const listener = (_event, info) => callback(info)
      ipcRenderer.on('cat:state', listener)
      return () => ipcRenderer.removeListener('cat:state', listener)
    }
  },
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateReady: (callback) => {
    const listener = (_event, info) => callback(info)
    ipcRenderer.on('update:ready', listener)
    return () => ipcRenderer.removeListener('update:ready', listener)
  }
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  window.electron = electronAPI
  window.api = api
}
