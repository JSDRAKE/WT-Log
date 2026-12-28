import PropTypes from 'prop-types'

export function UpdateModal({ version, onClose }) {
  const install = () => window.api.installUpdate()

  return (
    <div className="modal-overlay">
      <div className="modal update-modal" onClick={(e) => e.stopPropagation()}>
        <div className="export-modal-header">
          <h2>Nueva versión disponible</h2>
        </div>
        <div className="export-modal-body">
          <p className="export-modal-info">
            Hay una nueva versión de WT Log lista para instalar
            {version ? (
              <>
                : <strong>v{version}</strong>
              </>
            ) : (
              '.'
            )}
          </p>
          <p className="export-modal-hint">
            La aplicación se reiniciará para aplicar la actualización.
          </p>
        </div>
        <div className="export-modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Más tarde
          </button>
          <button type="button" className="btn-primary" onClick={install}>
            Actualizar ahora
          </button>
        </div>
      </div>
    </div>
  )
}

UpdateModal.propTypes = {
  version: PropTypes.string,
  onClose: PropTypes.func.isRequired
}
