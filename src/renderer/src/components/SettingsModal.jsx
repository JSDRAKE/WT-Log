import { useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import { useSettings } from '../hooks/useSettings'

const SECTIONS = [
  {
    id: 'usuario',
    label: 'Información de Usuario',
    fields: [
      { key: 'user_name', label: 'Nombre', type: 'text' },
      { key: 'user_callsign', label: 'Indicativo', type: 'text' },
      { key: 'user_email', label: 'Email', type: 'text' },
      { key: 'user_locator', label: 'Locator', type: 'text' }
    ]
  },
  {
    id: 'estacion',
    label: 'Estación',
    fields: [
      { key: 'station_name', label: 'Nombre de la estación', type: 'text' },
      { key: 'station_power', label: 'Potencia (W)', type: 'number' },
      { key: 'station_antenna', label: 'Antena', type: 'text' }
    ]
  },
  { id: 'base-datos', label: 'Base de datos', custom: 'dbinfo' },
  {
    id: 'servicios',
    label: 'Servicios Externos',
    fields: [
      { key: 'srv_qrz_user', label: 'QRZ.com usuario', type: 'text' },
      { key: 'srv_qrz_pass', label: 'QRZ.com contraseña', type: 'password' },
      { key: 'srv_lotw_user', label: 'LoTW usuario', type: 'text' },
      {
        key: 'srv_qrz_lookup',
        label: 'Consulta QRZ automática al agregar contacto',
        type: 'checkbox'
      }
    ]
  },
  {
    id: 'hardware',
    label: 'Configuración de Hardware',
    children: [
      {
        id: 'audio-keyer',
        label: 'Audio y Keyer',
        fields: [
          {
            key: 'hw_audio_in',
            label: 'Entrada de audio',
            type: 'text',
            placeholder: 'e.g. USB Audio CODEC'
          },
          {
            key: 'hw_audio_out',
            label: 'Salida de audio (sidetone)',
            type: 'text',
            placeholder: 'e.g. Realtek HD Audio'
          },
          {
            key: 'hw_keyer_type',
            label: 'Tipo de keyer',
            type: 'select',
            options: ['K1EL', 'Winkeyer', 'Elecraft', 'Ratón (mouse)', 'Otro']
          },
          { key: 'hw_wpm', label: 'Velocidad CW (WPM)', type: 'number' }
        ]
      },
      {
        id: 'cat',
        label: 'Interface CAT',
        fields: [
          { key: 'hw_cat_port', label: 'Puerto serie', type: 'text', placeholder: 'e.g. COM3' },
          {
            key: 'hw_cat_baud',
            label: 'Baudrate',
            type: 'select',
            options: ['4800', '9600', '19200', '38400', '57600', '115200']
          },
          {
            key: 'hw_cat_radio',
            label: 'Modelo de radio',
            type: 'text',
            placeholder: 'e.g. Yaesu FT-891'
          }
        ]
      }
    ]
  },
  {
    id: 'software',
    label: 'Software Integración',
    fields: [
      { key: 'sw_wsjtx_path', label: 'Ruta de WSJT-X', type: 'text' },
      { key: 'sw_jtalert', label: 'Habilitar integración JTAlert', type: 'checkbox' },
      { key: 'sw_log4om', label: 'Habilitar integración Log4OM', type: 'checkbox' }
    ]
  },
  {
    id: 'conexiones',
    label: 'Conexiones',
    fields: [
      { key: 'conn_host', label: 'Host', type: 'text' },
      { key: 'conn_port', label: 'Puerto', type: 'number' },
      { key: 'conn_allow_incoming', label: 'Permitir conexiones entrantes', type: 'checkbox' }
    ]
  }
]

function flatten(sections) {
  return sections.flatMap((s) => (s.children ? flatten(s.children) : [s]))
}

function Field({ field, value, onChange }) {
  if (field.type === 'checkbox') {
    return (
      <label className="check">
        <input
          type="checkbox"
          checked={value === '1'}
          onChange={(e) => onChange(e.target.checked ? '1' : '')}
        />
        {field.label}
      </label>
    )
  }
  return (
    <label>
      {field.label}
      {field.type === 'select' ? (
        <select value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {field.options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      ) : (
        <input
          type={field.type}
          placeholder={field.placeholder}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  )
}

Field.propTypes = {
  field: PropTypes.shape({
    key: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    type: PropTypes.string,
    options: PropTypes.arrayOf(PropTypes.string),
    placeholder: PropTypes.string
  }).isRequired,
  value: PropTypes.string,
  onChange: PropTypes.func.isRequired
}

function DbInfoPanel() {
  const [info, setInfo] = useState(null)

  useEffect(() => {
    window.api.dbInfo().then(setInfo)
  }, [])

  if (!info) return <p className="settings-hint">Cargando…</p>

  return (
    <div className="dbinfo">
      <div className="dbinfo-row">
        <span>Archivo de base de datos</span>
        <code>{info.path}</code>
      </div>
      <div className="dbinfo-row">
        <span>Contactos registrados</span>
        <strong>{info.contacts}</strong>
      </div>
    </div>
  )
}

export function SettingsModal({ onClose }) {
  const { settings, setSetting } = useSettings()
  const allSections = flatten(SECTIONS)
  const [activeId, setActiveId] = useState('usuario')
  const active = allSections.find((s) => s.id === activeId) || allSections[0]

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <aside className="settings-nav">
          <h2>Configuración</h2>
          {SECTIONS.map((section) =>
            section.children ? (
              <div key={section.id} className="nav-group">
                <span className="nav-group-title">{section.label}</span>
                {section.children.map((child) => (
                  <button
                    key={child.id}
                    className={child.id === activeId ? 'active' : ''}
                    onClick={() => setActiveId(child.id)}
                  >
                    {child.label}
                  </button>
                ))}
              </div>
            ) : (
              <button
                key={section.id}
                className={section.id === activeId ? 'active' : ''}
                onClick={() => setActiveId(section.id)}
              >
                {section.label}
              </button>
            )
          )}
        </aside>

        <section className="settings-content">
          <header className="settings-content-header">
            <h3>{active.label}</h3>
            <button className="modal-close" onClick={onClose} aria-label="Cerrar">
              ✕
            </button>
          </header>

          {active.custom === 'dbinfo' ? (
            <DbInfoPanel />
          ) : (
            <div className="settings-fields">
              {active.fields.map((field) => (
                <Field
                  key={field.key}
                  field={field}
                  value={settings[field.key]}
                  onChange={(value) => setSetting(field.key, value)}
                />
              ))}
              <p className="settings-hint">Los cambios se guardan automáticamente.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

SettingsModal.propTypes = {
  onClose: PropTypes.func.isRequired
}
