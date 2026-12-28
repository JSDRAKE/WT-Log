import PropTypes from 'prop-types'

function formatDateTime(iso) {
  const d = new Date(iso)
  return `${d.toLocaleString('es-AR', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  })} UTC`
}

export function ContactTable({ contacts, onDelete }) {
  return (
    <table>
      <thead>
        <tr>
          <th>Fecha/Hora</th>
          <th>Frecuencia</th>
          <th>Modo</th>
          <th>Indicativo</th>
          <th>Nombre</th>
          <th>RST Tx</th>
          <th>RST Rx</th>
          <th>Locator</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {contacts.map((c) => (
          <tr key={c.id}>
            <td>{formatDateTime(c.datetime)}</td>
            <td>{c.frequency_khz} kHz</td>
            <td>{c.mode}</td>
            <td>{c.callsign}</td>
            <td>{c.name}</td>
            <td>{c.rst_sent}</td>
            <td>{c.rst_rcvd}</td>
            <td>{c.locator}</td>
            <td>
              <button className="delete" onClick={() => onDelete(c.id)}>
                Eliminar
              </button>
            </td>
          </tr>
        ))}
        {contacts.length === 0 && (
          <tr>
            <td colSpan="9" className="empty">
              Todavía no hay contactos. Agregá el primero arriba.
            </td>
          </tr>
        )}
      </tbody>
    </table>
  )
}

ContactTable.propTypes = {
  contacts: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.number.isRequired,
      datetime: PropTypes.string.isRequired,
      frequency_khz: PropTypes.number.isRequired,
      mode: PropTypes.string,
      callsign: PropTypes.string.isRequired,
      name: PropTypes.string,
      rst_sent: PropTypes.string,
      rst_rcvd: PropTypes.string,
      locator: PropTypes.string
    })
  ).isRequired,
  onDelete: PropTypes.func.isRequired
}
