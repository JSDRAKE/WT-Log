import { useState } from 'react'
import PropTypes from 'prop-types'

export function ExportModal({ operator, contactCount, onClose }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const handleExport = async () => {
    setBusy(true)
    setResult(null)
    try {
      const res = await window.api.exportAdif({
        operator,
        from: from || null,
        to: to || null
      })
      if (res.ok) {
        setResult({
          ok: true,
          text: `Exportados ${res.count} contactos a ${res.path.split(/[\\/]/).pop()}` +
            (res.skipped?.length ? ` (${res.skipped.length} omitidos)` : '')
        })
      } else if (!res.canceled) {
        setResult({ ok: false, text: res.message || 'No se pudo exportar' })
      } else {
        onClose()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal export-modal" onClick={(e) => e.stopPropagation()}>
        <div className="export-modal-header">
          <h2>Exportar ADIF</h2>
          <button className="modal-close" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>

        <div className="export-modal-body">
          <p className="export-modal-info">
            Perfil <strong>{operator}</strong> — {contactCount} contactos en la base.
          </p>

          <div className="export-dates">
            <label>
              Desde
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(e) => setFrom(e.target.value)}
              />
            </label>
            <label>
              Hasta
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
          </div>
          <p className="export-modal-hint">
            Sin fechas se exportan todos los contactos. El archivo incluye encabezado ADIF
            3.1.4 y un registro por QSO.
          </p>

          {result && (
            <p className={result.ok ? 'export-result ok' : 'export-result err'}>{result.text}</p>
          )}
        </div>

        <div className="export-modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            Cerrar
          </button>
          <button type="button" className="btn-primary" onClick={handleExport} disabled={busy}>
            {busy ? 'Exportando…' : 'Exportar'}
          </button>
        </div>
      </div>
    </div>
  )
}

ExportModal.propTypes = {
  operator: PropTypes.string.isRequired,
  contactCount: PropTypes.number.isRequired,
  onClose: PropTypes.func.isRequired
}
