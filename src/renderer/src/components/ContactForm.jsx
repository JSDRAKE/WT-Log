import { useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { useSettings } from '../hooks/useSettings'
import { MODES, BANDS, rstForMode } from '../qsoConstants'

const emptyForm = {
  datetime: '',
  frequency_khz: '7000',
  mode: 'SSB',
  callsign: '',
  name: '',
  rst_sent: '59',
  rst_rcvd: '59',
  locator: '',
  notes: ''
}

function nowUtc() {
  return new Date().toISOString().slice(0, 19)
}

export function ContactForm({ onAdd, operator, hasDb }) {
  const [form, setForm] = useState({ ...emptyForm, datetime: nowUtc() })
  const [band, setBand] = useState('40m')
  const [error, setError] = useState('')
  const [datetimeDirty, setDatetimeDirty] = useState(false)
  const callsignRef = useRef(null)
  const lookupTimer = useRef(null)
  const lastCat = useRef(null)
  const { settings } = useSettings(operator)

  useEffect(() => {
    const timer = setInterval(() => {
      if (datetimeDirty) return
      const now = nowUtc()
      setForm((f) => (f.datetime === now ? f : { ...f, datetime: now }))
    }, 1000)
    return () => clearInterval(timer)
  }, [datetimeDirty])

  useEffect(() => () => clearTimeout(lookupTimer.current), [])

  // CAT (rigctld): sync radio frequency into the form when the radio changes.
  // Mode is NOT synced — the radio only reports sidebands (USB/LSB/CW), while
  // the real mode (FT8, RTTY...) comes from digital programs like JTDX and
  // is set manually in the form.
  useEffect(() => {
    if (settings.cat_enabled !== '1') return undefined
    return window.api.cat.onState((s) => {
      if (!s?.connected || !s.freqKhz) return
      const freq = String(s.freqKhz)
      if (lastCat.current === freq) return
      lastCat.current = freq
      setForm((f) => ({ ...f, frequency_khz: freq }))
      const freqNum = parseFloat(freq)
      const match = Number.isFinite(freqNum)
        ? BANDS.find((b) => freqNum >= b.min && freqNum <= b.max)
        : null
      if (match) setBand(match.name)
    })
  }, [settings.cat_enabled])

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

  const sendToRadio = (freqKhz, mode) => {
    if (settings.cat_enabled !== '1') return
    const freq = parseFloat(freqKhz)
    if (!Number.isFinite(freq) || freq <= 0) return
    window.api.cat.set(freq, mode).catch(() => {})
  }

  const handleModeChange = (e) => {
    const mode = e.target.value
    const rst = rstForMode(mode)
    setForm((f) => ({ ...f, mode, rst_sent: rst, rst_rcvd: rst }))
  }

  const handleBandChange = (e) => {
    const name = e.target.value
    setBand(name)
    const selected = BANDS.find((b) => b.name === name)
    if (selected) {
      setForm((f) => ({
        ...f,
        frequency_khz: String(selected.min)
      }))
      sendToRadio(selected.min, form.mode)
    }
  }

  const handleCallsignChange = (e) => {
    const value = e.target.value.toUpperCase().replace(/[^A-Z0-9/]/g, '')
    setForm((f) => ({ ...f, callsign: value }))
    clearTimeout(lookupTimer.current)
    lookupTimer.current = setTimeout(() => lookup(value), 900)
  }

  const lookup = async (callsign) => {
    const cs = callsign.trim()
    if (cs.length < 3) return
    try {
      const result = await window.api.lookupCallsign(cs, operator || null)
      if (result?.ok) {
        setForm((f) => ({
          ...f,
          name: f.name || result.name || '',
          locator: f.locator || result.locator || ''
        }))
      }
    } catch {
      // lookup is best-effort
    }
  }

  const handleFrequencyChange = (e) => {
    const value = e.target.value
    setForm((f) => ({ ...f, frequency_khz: value }))
    const freq = parseFloat(value)
    const match = BANDS.find((b) => freq >= b.min && freq <= b.max)
    setBand(match ? match.name : '')
  }

  const handleFrequencyKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      sendToRadio(form.frequency_khz, form.mode)
    }
  }

  const handleDateTimeChange = (e) => {
    setForm((f) => ({ ...f, datetime: e.target.value }))
    setDatetimeDirty(true)
  }

  const handleClear = () => {
    clearTimeout(lookupTimer.current)
    setForm((f) => ({
      ...f,
      callsign: '',
      name: '',
      locator: '',
      notes: ''
    }))
    setError('')
    callsignRef.current?.focus()
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.callsign.trim()) {
      setError('El indicativo es obligatorio')
      return
    }
    if (!form.frequency_khz) {
      setError('La frecuencia es obligatoria')
      return
    }
    try {
      await onAdd({
        ...form,
        station: settings.station_name || settings.user_callsign || '',
        datetime:
          form.datetime.length === 16 ? `${form.datetime}:00.000Z` : `${form.datetime}.000Z`,
        // QSO end time defaults to the moment the contact is logged.
        time_off: new Date().toISOString().slice(11, 19),
        frequency_khz: parseFloat(form.frequency_khz)
      })
      setForm({ ...emptyForm, datetime: nowUtc(), frequency_khz: form.frequency_khz })
      setDatetimeDirty(false)
      callsignRef.current?.focus()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit}>
      <div className="row">
        <label>
          Fecha y hora (UTC)
          <input
            type="datetime-local"
            step={1}
            value={form.datetime}
            onChange={handleDateTimeChange}
            required
          />
        </label>
        <label>
          Banda
          <select value={band} onChange={handleBandChange}>
            <option value="">—</option>
            {BANDS.map((b) => (
              <option key={b.name} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Frecuencia (kHz)
          <input
            type="number"
            step="0.001"
            min="0"
            placeholder="e.g. 14250"
            value={form.frequency_khz}
            onChange={handleFrequencyChange}
            onKeyDown={handleFrequencyKeyDown}
            required
          />
        </label>
        <label>
          Modo
          <select value={form.mode} onChange={handleModeChange}>
            {MODES.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="row">
        <label>
          Indicativo
          <input
            ref={callsignRef}
            type="text"
            placeholder="e.g. LU1ABC"
            value={form.callsign}
            onChange={handleCallsignChange}
            required
          />
        </label>
        <label>
          Nombre
          <input type="text" value={form.name} onChange={set('name')} />
        </label>
        <label>
          RST Enviado
          <input
            type="text"
            placeholder="e.g. 59"
            value={form.rst_sent}
            onChange={set('rst_sent')}
          />
        </label>
        <label>
          RST Recibido
          <input
            type="text"
            placeholder="e.g. 57"
            value={form.rst_rcvd}
            onChange={set('rst_rcvd')}
          />
        </label>
        <label>
          Locator
          <input
            type="text"
            placeholder="e.g. GF05"
            value={form.locator}
            onChange={set('locator')}
          />
        </label>
      </div>

      <div className="row">
        <label className="grow">
          Notas
          <input type="text" value={form.notes} onChange={set('notes')} />
        </label>
        <div className="form-actions">
          <button type="button" className="btn-clear" onClick={handleClear}>
            Limpiar
          </button>
          <button type="submit" disabled={!operator || !hasDb}>
            Agregar contacto
          </button>
        </div>
      </div>

      {!operator && (
        <p className="settings-hint">
          Seleccioná un perfil en Configuración para poder guardar contactos.
        </p>
      )}
      {operator && !hasDb && (
        <p className="settings-hint">
          Este perfil no tiene base de datos. Creala desde Configuración → Base de datos.
        </p>
      )}
      {error && <p className="error">{error}</p>}
    </form>
  )
}

ContactForm.propTypes = {
  onAdd: PropTypes.func.isRequired,
  operator: PropTypes.string,
  hasDb: PropTypes.bool
}
