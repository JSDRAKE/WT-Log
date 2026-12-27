import { useEffect, useState } from 'react'

export function useSettings() {
  const [settings, setSettings] = useState({})

  useEffect(() => {
    window.api.settings.getAll().then(setSettings)
  }, [])

  const setSetting = (key, value) => {
    setSettings((s) => ({ ...s, [key]: value }))
    window.api.settings.set(key, value)
  }

  return { settings, setSetting }
}
