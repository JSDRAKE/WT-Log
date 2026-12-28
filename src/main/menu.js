import { Menu } from 'electron'
import { is } from '@electron-toolkit/utils'

function sendToRenderer(getWindow, channel) {
  const win = getWindow()
  if (win && !win.isDestroyed()) {
    win.webContents.send(channel)
  }
}

export function createAppMenu(getWindow) {
  const menuItem = (label, channel, accelerator) => ({
    label,
    accelerator,
    click: () => sendToRenderer(getWindow, channel)
  })

  const template = [
    {
      label: 'Archivo',
      submenu: [
        menuItem('Crear Log', 'menu:crear-log', 'CmdOrCtrl+N'),
        menuItem('Cargar Log', 'menu:cargar-log', 'CmdOrCtrl+O'),
        menuItem('Exportar ADIF', 'menu:exportar-adif', 'CmdOrCtrl+Shift+E'),
        menuItem('Importar ADIF', 'menu:importar-adif'),
        { type: 'separator' },
        menuItem('Configuración', 'menu:configuracion', 'CmdOrCtrl+,'),
        { type: 'separator' },
        { role: 'quit', label: 'Salir' }
      ]
    },
    {
      label: 'Log',
      submenu: [menuItem('Ver Log', 'menu:ver-log')]
    },
    {
      label: 'Editar',
      submenu: [
        menuItem('Editar QSO', 'menu:editar-qso', 'F2'),
        menuItem('Borrar QSO', 'menu:borrar-qso', 'Delete'),
        { type: 'separator' },
        menuItem('Buscar', 'menu:buscar', 'CmdOrCtrl+F')
      ]
    },
    {
      label: 'Propagación',
      submenu: [
        menuItem('Datos Solares y Propagación', 'menu:propagacion'),
        menuItem('Mapa de Propagación DR2W', 'menu:mapa-propagacion')
      ]
    },
    {
      label: 'Ayuda',
      submenu: [
        menuItem('Manual', 'menu:manual'),
        menuItem('Buscar Actualización', 'menu:check-update'),
        { type: 'separator' },
        menuItem('Acerca de WT Log', 'menu:acerca-de')
      ]
    }
  ]

  if (is.dev) {
    template.push({
      label: 'Desarrollo',
      submenu: [
        { role: 'reload', label: 'Recargar' },
        { role: 'forceReload', label: 'Forzar recarga' },
        { role: 'toggleDevTools', label: 'Alternar DevTools' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Restablecer zoom' },
        { role: 'zoomIn', label: 'Acercar' },
        { role: 'zoomOut', label: 'Alejar' }
      ]
    })
  }

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
