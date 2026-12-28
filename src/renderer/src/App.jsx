import { useEffect, useState } from 'react'
import { useContacts } from './hooks/useContacts'
import { ContactForm } from './components/ContactForm'
import { ContactTable } from './components/ContactTable'
import { UtcClock } from './components/UtcClock'
import { SettingsModal } from './components/SettingsModal'
import { AboutModal } from './components/AboutModal'
import { SpaceWeatherPanel } from './components/SpaceWeatherPanel'
import { PropagationMapModal } from './components/PropagationMapModal'
import { ProfileSetupModal } from './components/ProfileSetupModal'
import { ExportModal } from './components/ExportModal'
import { ImportModal } from './components/ImportModal'
import { ManualModal } from './components/ManualModal'
import { UpdateModal } from './components/UpdateModal'
import './styles/index.css'

function App() {
  const [operator, setOperator] = useState('')
  const { contacts, add } = useContacts(operator)
  const [showSettings, setShowSettings] = useState(false)
  const [showAbout, setShowAbout] = useState(false)
  const [showPropagation, setShowPropagation] = useState(false)
  const [showMap, setShowMap] = useState(false)
  const [needsProfile, setNeedsProfile] = useState(false)
  const [operators, setOperators] = useState([])
  const [showExport, setShowExport] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [showManual, setShowManual] = useState(false)
  const [updateInfo, setUpdateInfo] = useState(null)

  const refreshOperators = () =>
    window.api.operators.list().then((ops) => {
      setOperators(ops)
      return ops
    })

  useEffect(() => {
    window.api.settings.getAll().then((s) => {
      if (s.active_operator) setOperator(s.active_operator)
    })
    refreshOperators().then((ops) => {
      if (ops.length === 0) setNeedsProfile(true)
    })
  }, [])

  const activeProfile = operators.find((o) => o.callsign === operator)
  const hasDb = !!activeProfile?.hasDb

  const changeOperator = (callsign) => {
    setOperator(callsign)
    window.api.settings.set('active_operator', callsign)
  }

  useEffect(() => {
    const offSettings = window.api.onMenu('menu:configuracion', () => setShowSettings(true))
    const offAbout = window.api.onMenu('menu:acerca-de', () => setShowAbout(true))
    const offPropagation = window.api.onMenu('menu:propagacion', () => setShowPropagation(true))
    const offMap = window.api.onMenu('menu:mapa-propagacion', () => setShowMap(true))
    const offExport = window.api.onMenu('menu:exportar-adif', () => setShowExport(true))
    const offImport = window.api.onMenu('menu:importar-adif', () => setShowImport(true))
    const offVerLog = window.api.onMenu('menu:ver-log', () => window.api.openLogWindow())
    const offManual = window.api.onMenu('menu:manual', () => setShowManual(true))
    const offCheckUpdate = window.api.onMenu('menu:check-update', async () => {
      const res = await window.api.checkForUpdates()
      if (!res.ok) alert(res.message)
    })
    const offUpdateReady = window.api.onUpdateReady((info) => setUpdateInfo(info))
    return () => {
      offSettings()
      offAbout()
      offPropagation()
      offMap()
      offExport()
      offImport()
      offVerLog()
      offManual()
      offCheckUpdate()
      offUpdateReady()
    }
  }, [])

  return (
    <div className="app">
      <header>
        <div>
          <h1>WT Log</h1>
          <p>Libro de Guardia para Radioaficionados</p>
        </div>
        <UtcClock />
      </header>

      <ContactForm onAdd={add} operator={operator} hasDb={hasDb} />
      <div className="active-db-bar">
        <span className="active-db-label">Perfil</span>
        <strong>{operator || '— Sin perfil —'}</strong>
        {hasDb && (
          <>
            <span className="active-db-sep">·</span>
            <span className="active-db-label">Base de datos</span>
            <code title={activeProfile.dbPath}>{activeProfile.dbPath?.split(/[\\/]/).pop()}</code>
          </>
        )}
        {!operator && <span className="settings-hint">Creá un perfil en Configuración.</span>}
        {operator && !hasDb && (
          <span className="settings-hint">Este perfil no tiene base de datos.</span>
        )}
      </div>
      <ContactTable contacts={contacts.slice(0, 10)} />

      {showSettings && (
        <SettingsModal
          onClose={() => {
            setShowSettings(false)
            refreshOperators()
          }}
          operator={operator}
          onOperatorChange={changeOperator}
        />
      )}
      {showAbout && <AboutModal onClose={() => setShowAbout(false)} />}
      {showPropagation && (
        <div className="modal-overlay" onClick={() => setShowPropagation(false)}>
          <div className="swx-modal" onClick={(e) => e.stopPropagation()}>
            <button
              className="modal-close swx-modal-close"
              onClick={() => setShowPropagation(false)}
              aria-label="Cerrar"
            >
              ✕
            </button>
            <SpaceWeatherPanel />
          </div>
        </div>
      )}
      {showMap && <PropagationMapModal onClose={() => setShowMap(false)} />}
      {showExport && (
        <ExportModal
          operator={operator}
          contactCount={contacts.length}
          onClose={() => setShowExport(false)}
        />
      )}
      {showImport && <ImportModal operator={operator} onClose={() => setShowImport(false)} />}
      {showManual && <ManualModal onClose={() => setShowManual(false)} />}
      {updateInfo && (
        <UpdateModal version={updateInfo.version} onClose={() => setUpdateInfo(null)} />
      )}
      {needsProfile && (
        <ProfileSetupModal
          onClose={() => setNeedsProfile(false)}
          onCreate={() => {
            setNeedsProfile(false)
            setShowSettings(true)
          }}
        />
      )}
    </div>
  )
}

export default App
