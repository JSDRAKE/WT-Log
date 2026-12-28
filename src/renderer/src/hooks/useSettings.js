import { useEffect, useState } from 'react'

export function useSettings(owner) {
  const [settings, setSettings] = useState({})

  useEffect(() => {
    window.api.settings.getAll(owner).then(setSettings)
  }, [owner])

  const setSetting = (key, value) => {
    setSettings((s) => ({ ...s, [key]: value }))
    window.api.settings.set(key, value, owner)
  }

  return { settings, setSetting }
}
