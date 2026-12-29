import { useState } from 'react'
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

export function ContactTable({ contacts, onDelete, onEdit, onRowDoubleClick, limit }) {
  // `limit` is the reveal batch: starts showing that many rows and
  // appends another batch each time the scroll nears the bottom.
  const batch = limit || contacts.length || 10
  const [shown, setShown] = useState(batch)
  const [prevBatch, setPrevBatch] = useState(batch)
  if (batch !== prevBatch) {
    setPrevBatch(batch)
    setShown(batch)
  }

  const handleScroll = (e) => {
    const el = e.currentTarget
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 80 && shown < contacts.length) {
      setShown((s) => Math.min(s + batch, contacts.length))
    }
  }

  const visible = contacts.slice(0, shown)
  return (
    <div className="table-scroll" onScroll={handleScroll}>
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
            {(onDelete || onEdit) && <th></th>}
          </tr>
        </thead>
        <tbody>
          {visible.map((c) => (
            <tr
              key={c.id}
              className={onRowDoubleClick ? 'clickable' : undefined}
              onDoubleClick={onRowDoubleClick ? () => onRowDoubleClick(c) : undefined}
            >
              <td>{formatDateTime(c.datetime)}</td>
              <td>{c.frequency_khz} kHz</td>
              <td>{c.mode}</td>
              <td>{c.callsign}</td>
              <td>{c.name}</td>
              <td>{c.rst_sent}</td>
              <td>{c.rst_rcvd}</td>
              <td>{c.locator}</td>
              {(onDelete || onEdit) && (
                <td className="row-actions">
                  {onEdit && (
                    <button className="edit" onClick={() => onEdit(c)}>
                      Editar
                    </button>
                  )}
                  {onDelete && (
                    <button className="delete" onClick={() => onDelete(c.id)}>
                      Eliminar
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
          {contacts.length === 0 && (
            <tr>
              <td colSpan={onDelete || onEdit ? 9 : 8} className="empty">
                Todavía no hay contactos. Agregá el primero arriba.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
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
  onDelete: PropTypes.func,
  onEdit: PropTypes.func,
  onRowDoubleClick: PropTypes.func,
  limit: PropTypes.number
}
