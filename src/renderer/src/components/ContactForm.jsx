import { useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { useSettings } from '../hooks/useSettings'

const MODES = ['SSB', 'CW', 'FM', 'AM', 'FT8', 'FT4', 'RTTY', 'PSK31', 'JT65', 'Otro']
const CW_MODES = ['CW', 'PSK31', 'RTTY']
const DIGITAL_MODES = ['FT8', 'FT4', 'JT65']

const BANDS = [
  { name: '160m', min: 1800, max: 2000 },
  { name: '80m', min: 3500, max: 4000 },
  { name: '60m', min: 5250, max: 5450 },
  { name: '40m', min: 7000, max: 7200 },
  { name: '30m', min: 10100, max: 10150 },
  { name: '20m', min: 14000, max: 14350 },
  { name: '17m', min: 18068, max: 18168 },
  { name: '15m', min: 21000, max: 21450 },
  { name: '12m', min: 24890, max: 24990 },
  { name: '10m', min: 28000, max: 29700 },
  { name: '6m', min: 50000, max: 54000 },
  { name: '2m', min: 144000, max: 148000 },
  { name: '1.25m', min: 222000, max: 225000 },
  { name: '70cm', min: 420000, max: 450000 },
  { name: '33cm', min: 902000, max: 928000 },
  { name: '23cm', min: 1240000, max: 1300000 }
]

function rstForMode(mode) {
  if (CW_MODES.includes(mode)) return '599'
  if (DIGITAL_MODES.includes(mode)) return '+00'
  return '59'
}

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

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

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
