import PropTypes from 'prop-types'

export function ProfileSetupModal({ onClose, onCreate }) {
  return (
    <div className="modal-overlay">
      <div className="about-card profile-setup">
        <div className="about-logo">WT</div>
        <h2>WT Log</h2>
        <p className="about-desc">
          No hay ningún perfil creado. Cada perfil tiene su propia base de datos con sus contactos y
          configuración.
        </p>
        <button type="button" className="profile-setup-create" onClick={onCreate}>
          Crear perfil
        </button>
        <button className="about-close" onClick={onClose}>
          Más tarde
        </button>
      </div>
    </div>
  )
}

ProfileSetupModal.propTypes = {
  onClose: PropTypes.func.isRequired,
  onCreate: PropTypes.func.isRequired
}
