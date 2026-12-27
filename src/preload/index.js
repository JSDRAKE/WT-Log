import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  contacts: {
    list: () => ipcRenderer.invoke('contacts:list'),
    add: (contact) => ipcRenderer.invoke('contacts:add', contact),
    remove: (id) => ipcRenderer.invoke('contacts:delete', id)
  },
  settings: {
    getAll: () => ipcRenderer.invoke('settings:getAll'),
    set: (key, value) => ipcRenderer.invoke('settings:set', key, value)
  },
  dbInfo: () => ipcRenderer.invoke('db:info'),
  appInfo: () => ipcRenderer.invoke('app:info'),
  spacewx: {
    current: () => ipcRenderer.invoke('spacewx:current')
  },
  onMenu: (channel, callback) => {
    const listener = () => callback()
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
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
