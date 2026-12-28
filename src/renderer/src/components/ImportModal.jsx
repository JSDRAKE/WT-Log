import { useState } from 'react'
import PropTypes from 'prop-types'

export function ImportModal({ operator, onClose }) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const handleImport = async () => {
    setBusy(true)
    setResult(null)
    try {
      const res = await window.api.importAdif(operator)
      if (res.canceled) {
        onClose()
        return
      }
      if (res.ok) {
        const skipped = res.skipped?.length ? ` — ${res.skipped.length} omitidos` : ''
        setResult({
          ok: true,
          text: `Importados ${res.imported} contactos desde ${res.path.split(/[\\/]/).pop()}${skipped}`,
          skipped: res.skipped || []
        })
      } else {
        setResult({ ok: false, text: res.message || 'No se pudo importar' })
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal export-modal" onClick={(e) => e.stopPropagation()}>
        <div className="export-modal-header">
          <h2>Importar ADIF</h2>
          <button className="modal-close" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>

        <div className="export-modal-body">
          <p className="export-modal-info">
            Los contactos se importan al perfil <strong>{operator || '— Sin perfil —'}</strong>.
          </p>
          <p className="export-modal-hint">
            Se aceptan archivos .adi/.adif (ADIF 3.x). Los registros duplicados
            (misma llamada y fecha/hora) se omiten automáticamente.
          </p>

          {result && (
            <>
              <p className={result.ok ? 'export-result ok' : 'export-result err'}>
                {result.text}
              </p>
              {result.ok && result.skipped.length > 0 && (
                <ul className="export-skipped">
                  {result.skipped.slice(0, 20).map((s, i) => (
                    <li key={i}>
                      {s.callsign}: {s.reason}
                    </li>
                  ))}
                  {result.skipped.length > 20 && (
                    <li>… y {result.skipped.length - 20} más</li>
                  )}
                </ul>
              )}
            </>
          )}
        </div>

        <div className="export-modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            Cerrar
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={handleImport}
            disabled={busy || !operator}
          >
            {busy ? 'Importando…' : 'Elegir archivo ADIF'}
          </button>
        </div>
      </div>
    </div>
  )
}

ImportModal.propTypes = {
  operator: PropTypes.string.isRequired,
  onClose: PropTypes.func.isRequired
}
