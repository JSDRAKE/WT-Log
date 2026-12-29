import { useState } from 'react'
import PropTypes from 'prop-types'
import { MODES, BANDS } from '../qsoConstants'

export function ContactEditModal({ contact, operator, onClose }) {
  const [form, setForm] = useState({
    datetime: (contact.datetime || '').slice(0, 19),
    frequency_khz: String(contact.frequency_khz ?? ''),
    mode: contact.mode || 'SSB',
    callsign: contact.callsign || '',
    name: contact.name || '',
    rst_sent: contact.rst_sent || '',
    rst_rcvd: contact.rst_rcvd || '',
    locator: contact.locator || '',
    time_off: (contact.time_off || '').slice(0, 8),
    notes: contact.notes || ''
  })
  const [band, setBand] = useState(() => {
    const freq = parseFloat(contact.frequency_khz)
    return BANDS.find((b) => freq >= b.min && freq <= b.max)?.name || ''
  })
  const [busy, setBusy] = useState(false)
  const [lookupBusy, setLookupBusy] = useState(false)
  const [lookupMsg, setLookupMsg] = useState('')
  const [error, setError] = useState('')

  const handleLookup = async () => {
    const cs = form.callsign.trim()
    if (cs.length < 3) {
      setLookupMsg('Indicativo muy corto para buscar')
      return
    }
    setLookupBusy(true)
    setLookupMsg('')
    try {
      const res = await window.api.lookupCallsign(cs, operator || null)
      if (res?.ok) {
        setForm((f) => ({
          ...f,
          name: res.name || f.name,
          locator: res.locator || f.locator
        }))
        setLookupMsg(`Datos actualizados desde ${res.service === 'qrz' ? 'QRZ' : 'HAMQTH'}`)
      } else {
        setLookupMsg(res?.message || 'Sin datos en QRZ/HAMQTH')
      }
    } catch {
      setLookupMsg('Error al consultar los servicios')
    } finally {
      setLookupBusy(false)
    }
  }

  const handleDelete = async () => {
    if (
      !window.confirm(
        `¿Eliminar el QSO con ${contact.callsign} del ${String(contact.datetime).slice(0, 10)}?`
      )
    )
      return
    setBusy(true)
    try {
      await window.api.contacts.remove(contact.id, operator)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

  const handleBandChange = (e) => {
    const name = e.target.value
    setBand(name)
    const selected = BANDS.find((b) => b.name === name)
    if (selected) setForm((f) => ({ ...f, frequency_khz: String(selected.min) }))
  }

  const handleFrequencyChange = (e) => {
    const value = e.target.value
    setForm((f) => ({ ...f, frequency_khz: value }))
    const freq = parseFloat(value)
    const match = BANDS.find((b) => freq >= b.min && freq <= b.max)
    setBand(match ? match.name : '')
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.callsign.trim()) {
      setError('El indicativo es obligatorio')
      return
    }
    setBusy(true)
    try {
      const res = await window.api.contacts.update(contact.id, operator, {
        datetime: `${form.datetime}.000Z`,
        frequency_khz: parseFloat(form.frequency_khz),
        mode: form.mode,
        callsign: form.callsign.trim().toUpperCase(),
        name: form.name,
        rst_sent: form.rst_sent,
        rst_rcvd: form.rst_rcvd,
        locator: form.locator,
        time_off: form.time_off || '',
        notes: form.notes
      })
      if (!res.ok) setError('No se pudo actualizar el contacto')
      else onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal export-modal" onClick={(e) => e.stopPropagation()}>
        <div className="export-modal-header">
          <h2>Editar QSO — {contact.callsign}</h2>
          <button className="modal-close" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>

        <form className="export-modal-body" onSubmit={handleSave}>
          <div className="row">
            <label>
              Fecha y hora (UTC)
              <input
                type="datetime-local"
                step={1}
                value={form.datetime}
                onChange={set('datetime')}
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
                value={form.frequency_khz}
                onChange={handleFrequencyChange}
                required
              />
            </label>
            <label>
              Modo
              <select value={form.mode} onChange={set('mode')}>
                {MODES.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="row">
            <label>
              Indicativo
              <span className="callsign-lookup">
                <input
                  type="text"
                  value={form.callsign}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      callsign: e.target.value.toUpperCase().replace(/[^A-Z0-9/]/g, '')
                    }))
                  }
                  required
                />
                <button
                  type="button"
                  className="lookup-btn"
                  onClick={handleLookup}
                  disabled={busy || lookupBusy}
                  title="Actualizar nombre y locator desde QRZ/HAMQTH"
                >
                  {lookupBusy ? '…' : '🔍'}
                </button>
              </span>
            </label>
            <label>
              Nombre
              <input type="text" value={form.name} onChange={set('name')} />
            </label>
            <label>
              RST Enviado
              <input type="text" value={form.rst_sent} onChange={set('rst_sent')} />
            </label>
            <label>
              RST Recibido
              <input type="text" value={form.rst_rcvd} onChange={set('rst_rcvd')} />
            </label>
            <label>
              Locator
              <input type="text" value={form.locator} onChange={set('locator')} />
            </label>
          </div>

          <div className="row">
            <label>
              Hora fin (UTC)
              <input type="time" step={1} value={form.time_off} onChange={set('time_off')} />
            </label>
            <label className="grow">
              Notas
              <input type="text" value={form.notes} onChange={set('notes')} />
            </label>
          </div>

          {lookupMsg && <p className="export-modal-hint">{lookupMsg}</p>}
          {error && <p className="error">{error}</p>}

          <div className="export-modal-actions">
            <button
              type="button"
              className="btn-secondary delete"
              onClick={handleDelete}
              disabled={busy || lookupBusy}
            >
              Eliminar
            </button>
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary" disabled={busy || lookupBusy}>
              {busy ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

ContactEditModal.propTypes = {
  contact: PropTypes.object.isRequired,
  operator: PropTypes.string.isRequired,
  onClose: PropTypes.func.isRequired
}
