import { useState } from 'react'
import PropTypes from 'prop-types'

const AREAS = [
  { id: 'europe', label: 'Europa' },
  { id: 'africa', label: 'África' },
  { id: 'n-america', label: 'Norteamérica' },
  { id: 's-america', label: 'Sudamérica' },
  { id: 'asia', label: 'Asia' },
  { id: 'australia', label: 'Australia' }
]

const BANDS = ['10M', '12M', '15M', '17M', '20M', '30M', '40M', '80M']
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))

function currentUtcHour() {
  return new Date().toISOString().slice(11, 13)
}

export function PropagationMapModal({ onClose }) {
  const [area, setArea] = useState('s-america')
  const [band, setBand] = useState('20M')
  const [hour, setHour] = useState(currentUtcHour)

  const imgUrl = `https://img.propagation.dr2w.de/${area}/${band}/dr2w_${band}_${hour}.png`

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="swx-modal map-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close swx-modal-close" onClick={onClose} aria-label="Cerrar">
          ✕
        </button>

        <h2 className="map-title">Mapa de Propagación DR2W</h2>

        <div className="map-controls">
          <label>
            Región
            <select value={area} onChange={(e) => setArea(e.target.value)}>
              {AREAS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Banda
            <select value={band} onChange={(e) => setBand(e.target.value)}>
              {BANDS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
          <label>
            Hora UTC
            <select value={hour} onChange={(e) => setHour(e.target.value)}>
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {h}:00
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="map-image-wrap">
          <img src={imgUrl} alt={`Mapa de propagación ${band} ${hour} UTC`} />
        </div>

        <p className="map-credit">
          Mapa calculado con VOACAPL por HZ1JW — DR2W DX Propagation ·{' '}
          <a href="https://dr2w.de/dx-propagation/" target="_blank" rel="noopener noreferrer">
            dr2w.de
          </a>
        </p>
      </div>
    </div>
  )
}

PropagationMapModal.propTypes = {
  onClose: PropTypes.func.isRequired
}
