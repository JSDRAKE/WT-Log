import { useEffect, useState } from 'react'
import { useContacts } from './hooks/useContacts'
import { ContactForm } from './components/ContactForm'
import { ContactTable } from './components/ContactTable'
import { UtcClock } from './components/UtcClock'
import { SettingsModal } from './components/SettingsModal'
import { AboutModal } from './components/AboutModal'
import { SpaceWeatherPanel } from './components/SpaceWeatherPanel'
import { PropagationMapModal } from './components/PropagationMapModal'
import './styles/index.css'

function App() {
  const { contacts, add, remove } = useContacts()
  const [showSettings, setShowSettings] = useState(false)
  const [showAbout, setShowAbout] = useState(false)
  const [showPropagation, setShowPropagation] = useState(false)
  const [showMap, setShowMap] = useState(false)

  useEffect(() => {
    const offSettings = window.api.onMenu('menu:configuracion', () => setShowSettings(true))
    const offAbout = window.api.onMenu('menu:acerca-de', () => setShowAbout(true))
    const offPropagation = window.api.onMenu('menu:propagacion', () => setShowPropagation(true))
    const offMap = window.api.onMenu('menu:mapa-propagacion', () => setShowMap(true))
    return () => {
      offSettings()
      offAbout()
      offPropagation()
      offMap()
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

      <ContactForm onAdd={add} />
      <ContactTable contacts={contacts} onDelete={remove} />

      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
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
    </div>
  )
}

export default App
