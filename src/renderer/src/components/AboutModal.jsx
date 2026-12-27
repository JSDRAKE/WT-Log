import { useEffect, useState } from 'react'
import PropTypes from 'prop-types'

export function AboutModal({ onClose }) {
  const [version, setVersion] = useState('')

  useEffect(() => {
    window.api.appInfo().then((info) => setVersion(info.version))
  }, [])

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="about-card" onClick={(e) => e.stopPropagation()}>
        <div className="about-logo">WT</div>
        <h2>WT Log</h2>
        <p className="about-version">v{version || '…'}</p>
        <p className="about-desc">Libro de Guardia para Radioaficionados</p>
        <div className="about-author">
          <span>JSDRAKE — LU9WT</span>
          <a href="https://lu9wt.jsdrake.com.ar" target="_blank" rel="noopener noreferrer">
            <span>https://lu9wt.jsdrake.com.ar</span>
          </a>
        </div>
        <button className="about-close" onClick={onClose}>
          Cerrar
        </button>
      </div>
    </div>
  )
}

AboutModal.propTypes = {
  onClose: PropTypes.func.isRequired
}
