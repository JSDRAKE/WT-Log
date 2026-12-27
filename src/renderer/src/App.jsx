import { useEffect, useState } from 'react'
import { useContacts } from './hooks/useContacts'
import { ContactForm } from './components/ContactForm'
import { ContactTable } from './components/ContactTable'
import { UtcClock } from './components/UtcClock'
import { SettingsModal } from './components/SettingsModal'
import { AboutModal } from './components/AboutModal'
import './styles/index.css'

function App() {
  const { contacts, add, remove } = useContacts()
  const [showSettings, setShowSettings] = useState(false)
  const [showAbout, setShowAbout] = useState(false)

  useEffect(() => {
    const offSettings = window.api.onMenu('menu:configuracion', () => setShowSettings(true))
    const offAbout = window.api.onMenu('menu:acerca-de', () => setShowAbout(true))
    return () => {
      offSettings()
      offAbout()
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
    </div>
  )
}

export default App
