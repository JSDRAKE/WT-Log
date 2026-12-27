import { useEffect, useState } from 'react'
import PropTypes from 'prop-types'

function levelInfo(value) {
  const raw = String(value || '').trim()
  if (!raw) return { cls: '', label: '—' }
  const key = raw.toLowerCase()

  let cls = 'swx-fair'
  if (/good|open/.test(key)) cls = 'swx-good'
  else if (/poor|closed/.test(key)) cls = 'swx-poor'

  let label = raw
  if (key === 'good') label = 'Buena'
  else if (key === 'fair') label = 'Regular'
  else if (key === 'poor') label = 'Mala'
  else if (key === 'band closed') label = 'Banda Cerrada'
  else if (key === 'band open') label = 'Banda Abierta'
  else if (key.includes('closed')) label = 'Cerrada'
  else if (key.includes('open')) label = 'Abierta'

  return { cls, label }
}

function StatCard({ label, value, unit }) {
  return (
    <div className="swx-stat">
      <span className="swx-stat-value">
        {value ?? '—'}
        {unit && <small>{unit}</small>}
      </span>
      <span className="swx-stat-label">{label}</span>
    </div>
  )
}

StatCard.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  unit: PropTypes.string
}

export function SpaceWeatherPanel() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    window.api.spacewx
      .current()
      .then(setData)
      .catch((err) => setError(err.message))
  }, [])

  return (
    <section className="swx-panel">
      <header className="swx-header">
        <h2>Datos Solares y Propagación</h2>
        <span className="swx-updated">{data ? `${data.updated} · ${data.source}` : ''}</span>
      </header>

      {error && <p className="error">No se pudieron obtener datos solares: {error}</p>}
      {!data && !error && <p className="settings-hint">Cargando datos de HamQSL…</p>}

      {data && (
        <>
          <div className="swx-stats">
            <StatCard label="Flujo Solar (SFI)" value={data.sfi} />
            <StatCard label="Manchas Solares" value={data.ssn} />
            <StatCard label="Índice K" value={data.kIndex} />
            <StatCard label="Índice A" value={data.aIndex} />
            <StatCard label="Viento Solar" value={data.solarWind} unit="km/s" />
            <StatCard label="Rayos X" value={data.xray} />
            <StatCard label="Campo Magnético" value={data.magneticField} unit="nT" />
            <StatCard
              label="MUF"
              value={data.muf ?? (data.mufEstimate ? `~${data.mufEstimate} MHz` : '—')}
            />
          </div>

          {data.geomag && (
            <p
              className={`swx-geomag swx-${data.geomag.toLowerCase().includes('quiet') ? 'good' : data.geomag.toLowerCase().includes('storm') || data.geomag.toLowerCase().includes('warning') ? 'poor' : 'fair'}`}
            >
              {data.geomag}
            </p>
          )}

          <div className="swx-conditions">
            {data.bands.length > 0 && (
              <div className="swx-cond-col">
                <h3>Condiciones HF</h3>
                <div className="swx-bands-table">
                  {data.bands.map((b) => {
                    const day = levelInfo(b.day)
                    const night = levelInfo(b.night)
                    return (
                      <div key={b.name} className="swx-band-row">
                        <span className="swx-band-name">{b.name}</span>
                        <span className={`swx-band-cell ${day.cls}`}>
                          <small>Día</small> {day.label}
                        </span>
                        <span className={`swx-band-cell ${night.cls}`}>
                          <small>Noche</small> {night.label}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {data.vhf.length > 0 && (
              <div className="swx-cond-col">
                <h3>Condiciones VHF</h3>
                <div className="swx-bands-table">
                  {data.vhf.map((v) => {
                    const info = levelInfo(v.status)
                    return (
                      <div key={`${v.name}-${v.location}`} className={`swx-band-row ${info.cls}`}>
                        <span className="swx-band-name">{v.name}</span>
                        <span className="swx-vhf-loc">{v.location.replace(/_/g, ' ')}</span>
                        <span className={`swx-band-cell ${info.cls}`}>{info.label}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}
