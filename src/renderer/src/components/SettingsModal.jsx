import { useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import { useSettings } from '../hooks/useSettings'

const SECTIONS = [
  {
    id: 'usuario',
    label: 'Información de Usuario',
    title: true,
    children: [
      {
        id: 'estacion',
        label: 'Estación',
        fields: [
          {
            row: [
              { key: 'station_name', label: 'Estación', type: 'text' },
              { key: 'operator_name', label: 'Operador', type: 'text' }
            ]
          },
          { key: 'full_name', label: 'Nombre', type: 'text' },
          { key: 'address', label: 'Dirección', type: 'text' },
          {
            row: [
              { key: 'cq_zone', label: 'Zona CQ', type: 'text' },
              { key: 'itu_zone', label: 'Zona ITU', type: 'text' },
              { key: 'grid_locator', label: 'Grid Locator', type: 'text' }
            ]
          },
          { key: 'email', label: 'Correo Electrónico', type: 'text' }
        ]
      },
      { id: 'base-datos', label: 'Base de datos', custom: 'dbinfo' }
    ]
  },
  {
    id: 'servicios',
    label: 'Servicios Externos',
    children: [
      {
        id: 'proveedores',
        label: 'Proveedores Externos',
        fields: [
          { type: 'title', label: 'QRZ.com' },
          {
            row: [
              { key: 'srv_qrz_user', label: 'Usuario', type: 'text' },
              { key: 'srv_qrz_pass', label: 'Contraseña', type: 'password' }
            ]
          },
          { type: 'service', service: 'qrz' },
          { type: 'title', label: 'HAMQTH.com' },
          {
            row: [
              { key: 'srv_hamqth_user', label: 'Usuario', type: 'text' },
              { key: 'srv_hamqth_pass', label: 'Contraseña', type: 'password' }
            ]
          },
          { type: 'service', service: 'hamqth' }
        ]
      },
      {
        id: 'bd-externa',
        label: 'Base de Datos Externo',
        fields: [
          { type: 'title', label: 'QRZ.com Logbook' },
          {
            row: [
              {
                key: 'ext_qrz_key',
                label: 'API Key del Logbook',
                type: 'password',
                placeholder: 'XXXX-XXXX-XXXX-XXXX'
              }
            ]
          },
          { type: 'service', service: 'qrzlog' },
          {
            key: 'ext_qrz_upload',
            label: 'Subir QSOs a QRZ automáticamente (espera 60 s antes de subir)',
            type: 'checkbox'
          },
          { type: 'action', action: 'qrzPending', label: 'Subir QSOs pendientes a QRZ' },
          {
            type: 'note',
            label: 'La API Key se obtiene en logbook.qrz.com/logbook (requiere suscripción QRZ).'
          }
        ]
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
        label: 'CAT (hamlib)',
        fields: [
          {
            key: 'cat_enabled',
            label: 'Habilitar CAT (rigctld / hamlib)',
            type: 'checkbox'
          },
          {
            key: 'cat_model',
            label: 'Modelo de radio',
            type: 'select',
            options: [
              { value: '', label: 'Externo — rigctld ya está corriendo' },
              { value: '3073', label: 'Icom IC-7300' },
              { value: '3094', label: 'Icom IC-7300 MKII' },
              { value: '3085', label: 'Icom IC-705' },
              { value: '3070', label: 'Icom IC-7100' },
              { value: '3056', label: 'Icom IC-7800' },
              { value: '3075', label: 'Icom IC-7850/7851' },
              { value: '3060', label: 'Icom IC-7000' },
              { value: '3063', label: 'Icom IC-7600' },
              { value: '3078', label: 'Icom IC-7610' },
              { value: '3081', label: 'Icom IC-9700' },
              { value: '3068', label: 'Icom IC-9100' },
              { value: '1036', label: 'Yaesu FT-891' },
              { value: '1049', label: 'Yaesu FT-710' },
              { value: '1035', label: 'Yaesu FT-991' },
              { value: '1040', label: 'Yaesu FTDX-101D' },
              { value: '1044', label: 'Yaesu FTDX-101MP' },
              { value: '1042', label: 'Yaesu FTDX-10' },
              { value: '1028', label: 'Yaesu FT-950' },
              { value: '1029', label: 'Yaesu FT-2000' },
              { value: '1027', label: 'Yaesu FT-450' },
              { value: '1016', label: 'Yaesu FT-990' },
              { value: '1020', label: 'Yaesu FT-817' },
              { value: '2041', label: 'Kenwood TS-890S' },
              { value: '2031', label: 'Kenwood TS-590S' },
              { value: '2037', label: 'Kenwood TS-590SG' },
              { value: '2039', label: 'Kenwood TS-990S' },
              { value: '2010', label: 'Kenwood TS-870S' },
              { value: '2004', label: 'Kenwood TS-570D' },
              { value: '2014', label: 'Kenwood TS-2000' },
              { value: '2029', label: 'Elecraft K3' },
              { value: '2043', label: 'Elecraft K3S' },
              { value: '2045', label: 'Elecraft KX3' },
              { value: '2047', label: 'Elecraft K4' },
              { value: '2048', label: 'FlexRadio PowerSDR' }
            ]
          },
          {
            row: [
              {
                key: 'cat_device',
                label: 'Dispositivo serie',
                type: 'text',
                placeholder: 'COM5 o /dev/ttyUSB0'
              },
              {
                key: 'cat_baud',
                label: 'Baudrate',
                type: 'select',
                options: ['4800', '9600', '19200', '38400', '57600', '115200']
              }
            ]
          },
          {
            key: 'cat_set_on_save',
            label: 'Setear frecuencia y modo en la radio al guardar un QSO',
            type: 'checkbox'
          },
          {
            type: 'note',
            label:
              'Elegí el modelo de tu radio y WT Log arranca rigctld (hamlib) automáticamente en 127.0.0.1:4532 — igual que WSJT-X. Dispositivo serie: el puerto CAT de la radio (IC-7300 por USB aparece como COMx en Windows o /dev/ttyUSBx en Linux; baudrate típico 115200). Si ya hay un rigctld corriendo en ese puerto, WT Log se conecta a él como cliente. Si dejás el modelo en "Externo", WT Log usa un rigctld externo en 127.0.0.1:4532. WT Log lee frecuencia/modo para autocompletar el formulario y, si activás la opción, también los setea al guardar. Para compartir la radio con WSJT-X/JTDX: en ellos elegí Rig "Hamlib NET rigctl" y servidor 127.0.0.1:4532 — así todos usan el mismo rigctld y nadie más abre el puerto serie.'
          }
        ]
      }
    ]
  },
  {
    id: 'software',
    label: 'Integración de Software',
    children: [
      {
        id: 'conexiones',
        label: 'Conexiones',
        fields: [
          {
            key: 'conn_udp_enabled',
            label: 'Enviar QSOs por UDP (Log4OM / N1MM / DXLog)',
            type: 'checkbox'
          },
          {
            row: [
              { key: 'conn_host', label: 'Host destino', type: 'text' },
              { key: 'conn_port', label: 'Puerto', type: 'number' }
            ]
          },
          {
            key: 'conn_udp_format',
            label: 'Formato de envío',
            type: 'select',
            options: [
              { value: 'n1mm', label: 'N1MM (Log4OM / N1MM / DXLog)' },
              { value: 'adif', label: 'ADIF (Log4OM — incluye hora fin)' }
            ]
          },
          {
            key: 'conn_allow_incoming',
            label: 'Permitir conexiones entrantes',
            type: 'checkbox'
          },
          {
            type: 'note',
            label:
              'Envía cada QSO al Host:Puerto indicado. Formato N1MM: contactinfo/contactdelete (Log4OM, N1MM, DXLog). Formato ADIF: un registro ADIF por QSO — usar en Log4OM si querés la columna QSO End Date (TIME_OFF); en Log4OM configurá el listener como ADIF_MESSAGE en ese puerto. N1MM/DXLog escuchan en Broadcast Data (por defecto 12060).'
          }
        ]
      }
    ]
  },
  { id: 'adif', label: 'Funciones de ADIF', children: [] },
  {
    id: 'aplicaciones',
    label: 'Aplicaciones',
    children: [
      {
        id: 'wsjtx',
        label: 'WSJTX/JTDX',
        fields: [
          {
            key: 'swjtx_udp_enabled',
            label: 'Recibir contactos por UDP (WSJT-X/JTDX)',
            type: 'checkbox'
          },
          {
            key: 'swjtx_udp_port',
            label: 'Puerto UDP',
            type: 'text',
            placeholder: '2237'
          },
          {
            type: 'note',
            label:
              'En WSJT-X: File → Settings → Reporting → UDP Server (ej. 127.0.0.1:2237 o multicast 239.255.0.0:2237). Los QSOs registrados en WSJT-X se guardan automáticamente en el perfil activo.'
          },
          { type: 'title', label: 'N1MM/DXLog' },
          {
            key: 'n1mm_udp_enabled',
            label: 'Recibir contactos por UDP (N1MM/DXLog)',
            type: 'checkbox'
          },
          {
            key: 'n1mm_udp_port',
            label: 'Puerto UDP',
            type: 'text',
            placeholder: '12060'
          },
          {
            type: 'note',
            label:
              'N1MM: Config → Config Ports → Broadcast Data → Contacts → 127.0.0.1:PUERTO. DXLog: Options → Broadcast → QSOs + "Use N1MM QSO Format" y configurar el puerto en Network configuration. Altas, ediciones y borrados se reflejan automáticamente.'
          }
        ]
      },
      {
        id: 'otros',
        label: 'Otros',
        note: 'Otras integraciones de aplicaciones. Próximamente.'
      }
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
          {field.options.map((o) => {
            const opt = typeof o === 'string' ? { value: o, label: o } : o
            return (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            )
          })}
        </select>
      ) : (
        <>
          <input
            type={field.type}
            placeholder={field.placeholder}
            list={field.datalist ? `dl-${field.key}` : undefined}
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
          />
          {field.datalist && (
            <datalist id={`dl-${field.key}`}>
              {field.datalist.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          )}
        </>
      )}
    </label>
  )
}

Field.propTypes = {
  field: PropTypes.shape({
    key: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    type: PropTypes.string,
    options: PropTypes.arrayOf(
      PropTypes.oneOfType([
        PropTypes.string,
        PropTypes.shape({ value: PropTypes.string, label: PropTypes.string })
      ])
    ),
    placeholder: PropTypes.string,
    datalist: PropTypes.arrayOf(PropTypes.string)
  }).isRequired,
  value: PropTypes.string,
  onChange: PropTypes.func.isRequired
}

function ServiceCheck({ service, operator }) {
  const [status, setStatus] = useState(null)

  const handleTest = async () => {
    setStatus({ checking: true })
    const result = await window.api.checkService(service, operator || null)
    setStatus({ checking: false, result })
  }

  return (
    <div className="service-check">
      <button
        type="button"
        className="service-test"
        onClick={handleTest}
        disabled={status?.checking}
      >
        {status?.checking ? 'Probando…' : 'Probar conexión'}
      </button>
      {status?.result && (
        <span className={`service-status ${status.result.ok ? 'ok' : 'fail'}`}>
          {status.result.ok ? '✓' : '✗'} {status.result.message}
          {status.result.ms ? ` (${status.result.ms} ms)` : ''}
        </span>
      )}
    </div>
  )
}

ServiceCheck.propTypes = {
  service: PropTypes.string.isRequired,
  operator: PropTypes.string
}

function QrzUploadButton({ operator }) {
  const [status, setStatus] = useState(null)

  const handleUpload = async () => {
    setStatus({ running: true })
    const result = await window.api.uploadQrzPending(operator)
    setStatus({ running: false, result })
    window.dispatchEvent(new Event('wtlog:contacts-refresh'))
  }

  return (
    <div className="service-check">
      <button
        type="button"
        className="service-test"
        onClick={handleUpload}
        disabled={status?.running || !operator}
      >
        {status?.running ? 'Subiendo…' : 'Subir QSOs pendientes a QRZ'}
      </button>
      {status?.result && (
        <span className={`service-status ${status.result.failed ? 'fail' : 'ok'}`}>
          {status.result.uploaded} subidos, {status.result.failed} fallidos
          {status.result.errors?.length ? ` — ${status.result.errors[0]}` : ''}
        </span>
      )}
    </div>
  )
}

QrzUploadButton.propTypes = {
  operator: PropTypes.string
}

function DbInfoPanel({ operator, onOperatorChange, onChanged }) {
  const [info, setInfo] = useState(null)
  const [stations, setStations] = useState([])
  const [newCallsign, setNewCallsign] = useState('')
  const [error, setError] = useState('')

  const refresh = () => {
    window.api.dbInfo().then(setInfo)
    window.api.listStationDbs().then(setStations)
  }

  useEffect(() => {
    refresh()
  }, [])

  const handleCreate = async () => {
    const callsign = newCallsign
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9/]/g, '')
    if (!callsign) {
      setError('Ingresá un indicativo')
      return
    }
    const dir = await window.api.pickDirectory(info?.dir)
    if (!dir) return
    await window.api.createStationDb(callsign, dir)
    setNewCallsign('')
    setError('')
    refresh()
    onChanged()
    onOperatorChange(callsign)
  }

  const handleDelete = async (callsign) => {
    const ok = window.confirm(
      `¿Eliminar la base de datos de ${callsign} con todos sus QSOs y su configuración?`
    )
    if (!ok) return
    await window.api.operators.remove(callsign)
    refresh()
    onChanged()
    if (operator === callsign) onOperatorChange('')
  }

  return (
    <div className="dbinfo">
      <div className="dbinfo-row">
        <span>Carpeta de bases de datos</span>
        <code>{info?.dir}</code>
      </div>

      <div className="dbinfo-row">
        <span>Bases de datos por estación</span>
        <div className="db-stations">
          {stations.length === 0 && <p className="settings-hint">No hay estaciones creadas.</p>}
          {stations.map((s) => (
            <div key={s.callsign} className="db-station" title={s.path}>
              <span className="db-station-name">
                {s.callsign}
                {s.name ? ` — ${s.name}` : ''}
              </span>
              <span className="db-station-count">{s.contacts} QSOs</span>
              <button
                type="button"
                className="db-station-delete"
                onClick={() => handleDelete(s.callsign)}
                title="Eliminar base de datos"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="dbinfo-row">
        <span>Nueva base de datos</span>
        <div className="operator-new">
          <input
            type="text"
            placeholder="INDICATIVO"
            value={newCallsign}
            onChange={(e) => setNewCallsign(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
          />
          <button type="button" onClick={handleCreate}>
            Crear
          </button>
        </div>
        {error && <p className="error">{error}</p>}
      </div>

      <p className="settings-hint">
        Cada base de datos se guarda en un archivo propio; la carpeta se elige al momento de
        crearla.
      </p>
    </div>
  )
}

DbInfoPanel.propTypes = {
  operator: PropTypes.string,
  onOperatorChange: PropTypes.func.isRequired,
  onChanged: PropTypes.func.isRequired
}

export function SettingsModal({ onClose, operator, onOperatorChange }) {
  const { settings, setSetting } = useSettings(operator || null)
  const allSections = flatten(SECTIONS)
  const [activeId, setActiveId] = useState('estacion')
  const activeParent = SECTIONS.find((s) => s.children?.some((c) => c.id === 'estacion'))?.id
  const [collapsed, setCollapsed] = useState(
    () => new Set(SECTIONS.map((s) => s.id).filter((id) => id !== activeParent))
  )
  const active = allSections.find((s) => s.id === activeId) || allSections[0]
  const toggleGroup = (id) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const [operators, setOperators] = useState([])
  const activeProfile = operators.find((o) => o.callsign === operator)
  const profileReady = !!operator && !!activeProfile?.hasDb
  const [addingNew, setAddingNew] = useState(false)
  const [newCallsign, setNewCallsign] = useState('')
  const [operatorError, setOperatorError] = useState('')
  const [serialPorts, setSerialPorts] = useState([])

  const refreshOperators = () => window.api.operators.list().then(setOperators)

  useEffect(() => {
    refreshOperators()
    window.api.cat.listPorts().then(setSerialPorts).catch(() => {})
  }, [])

  const withPorts = (f) =>
    f.key === 'cat_device' && serialPorts.length ? { ...f, datalist: serialPorts } : f

  const handleOperatorSelect = (e) => {
    setOperatorError('')
    setAddingNew(false)
    onOperatorChange(e.target.value)
  }

  const handleAddOperator = async () => {
    const callsign = newCallsign
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9/]/g, '')
    if (!callsign) {
      setOperatorError('Ingresá un indicativo')
      return
    }
    await window.api.operators.add(callsign)
    setNewCallsign('')
    setAddingNew(false)
    setOperatorError('')
    await refreshOperators()
    onOperatorChange(callsign)
  }

  const handleDeleteOperator = async () => {
    if (!operator) return
    const ok = window.confirm(
      `¿Eliminar el perfil ${operator} con todos sus QSOs y su configuración?`
    )
    if (!ok) return
    await window.api.operators.remove(operator)
    await refreshOperators()
    onOperatorChange('')
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <aside className="settings-nav">
          <h2>Configuración</h2>
          <div className="operator-picker">
            <div className="operator-row">
              <label>
                Estación
                <select value={operator || ''} onChange={handleOperatorSelect}>
                  <option value="" disabled>
                    — Sin perfil —
                  </option>
                  {operators.map((o) => (
                    <option key={o.callsign} value={o.callsign}>
                      {o.callsign}
                      {o.name ? ` — ${o.name}` : ''}
                      {o.hasDb ? '' : ' (sin base de datos)'}
                    </option>
                  ))}
                </select>
              </label>
              <div className="operator-actions">
                <button
                  type="button"
                  className={addingNew ? 'active' : ''}
                  onClick={() => setAddingNew((v) => !v)}
                  title="Crear perfil"
                >
                  ＋
                </button>
                <button
                  type="button"
                  onClick={handleDeleteOperator}
                  disabled={!operator}
                  title="Eliminar perfil"
                >
                  ✕
                </button>
              </div>
            </div>
            {addingNew && (
              <div className="operator-new">
                <input
                  type="text"
                  placeholder="INDICATIVO"
                  value={newCallsign}
                  onChange={(e) => setNewCallsign(e.target.value.toUpperCase())}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddOperator()}
                  autoFocus
                />
                <button type="button" onClick={handleAddOperator}>
                  Crear
                </button>
              </div>
            )}
            {operatorError && <p className="error">{operatorError}</p>}
          </div>
          {SECTIONS.map((section) => {
            const hasChildren = section.children?.length > 0
            const isOpen = hasChildren && !collapsed.has(section.id)
            return (
              <div key={section.id} className="nav-group">
                {hasChildren ? (
                  <button
                    type="button"
                    className={`nav-group-toggle nav-title-accent${isOpen ? ' open' : ''}`}
                    onClick={() => toggleGroup(section.id)}
                    aria-expanded={isOpen}
                  >
                    <span className="nav-caret">▸</span>
                    <span className="nav-group-label">{section.label}</span>
                  </button>
                ) : (
                  <span className="nav-group-title nav-title-accent">
                    <span className="nav-group-label">{section.label}</span>
                  </span>
                )}
                {isOpen && (
                  <div className="nav-children">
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
                )}
              </div>
            )
          })}
        </aside>

        <section className="settings-content">
          <header className="settings-content-header">
            <h3>{active.label}</h3>
            <button className="modal-close" onClick={onClose} aria-label="Cerrar">
              ✕
            </button>
          </header>

          {active.custom === 'dbinfo' ? (
            <DbInfoPanel
              operator={operator}
              onOperatorChange={onOperatorChange}
              onChanged={refreshOperators}
            />
          ) : !operator ? (
            <p className="settings-hint">
              Seleccioná o creá un perfil con el botón ＋ para configurar sus datos.
            </p>
          ) : !profileReady ? (
            <p className="settings-hint">
              Este perfil no tiene base de datos. Creala desde la sección Base de datos con el botón
              Crear.
            </p>
          ) : active.note ? (
            <p className="settings-hint">{active.note}</p>
          ) : (
            <div className="settings-fields">
              {active.fields.map((field) =>
                field.type === 'title' ? (
                  <h4 className="settings-subtitle" key={field.label}>
                    {field.label}
                  </h4>
                ) : field.type === 'service' ? (
                  <ServiceCheck key={field.service} service={field.service} operator={operator} />
                ) : field.type === 'note' ? (
                  <p className="settings-hint" key={field.label}>
                    {field.label}
                  </p>
                ) : field.type === 'action' ? (
                  <QrzUploadButton key={field.action} operator={operator} />
                ) : field.row ? (
                  <div className="settings-row" key={field.row.map((f) => f.key).join('-')}>
                    {field.row.map((f) => (
                      <Field
                        key={f.key}
                        field={withPorts(f)}
                        value={settings[f.key]}
                        onChange={(value) => setSetting(f.key, value)}
                      />
                    ))}
                  </div>
                ) : (
                  <Field
                    key={field.key}
                    field={withPorts(field)}
                    value={settings[field.key]}
                    onChange={(value) => setSetting(field.key, value)}
                  />
                )
              )}
              <p className="settings-hint">Los cambios se guardan automáticamente.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

SettingsModal.propTypes = {
  onClose: PropTypes.func.isRequired,
  operator: PropTypes.string,
  onOperatorChange: PropTypes.func.isRequired
}
