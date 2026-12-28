import { useEffect, useMemo, useState } from 'react'
import { useContacts } from './hooks/useContacts'
import { ContactTable } from './components/ContactTable'
import { ContactEditModal } from './components/ContactEditModal'

export function LogWindow() {
  const [operator, setOperator] = useState('')
  const { contacts, remove, refresh } = useContacts(operator)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState(null)

  useEffect(() => {
    window.api.settings.getAll().then((s) => {
      if (s.active_operator) setOperator(s.active_operator)
    })
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return contacts
    return contacts.filter((c) =>
      [c.callsign, c.name, c.mode, c.locator, c.station, c.notes]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    )
  }, [contacts, search])

  const handleDelete = async (id) => {
    const c = contacts.find((x) => x.id === id)
    if (!c) return
    if (!window.confirm(`¿Eliminar el QSO con ${c.callsign} del ${c.datetime.slice(0, 10)}?`))
      return
    await remove(id)
    refresh()
  }

  return (
    <div className="app log-window">
      <header>
        <div>
          <h1>WT Log</h1>
          <p>
            Log completo — {operator || 'sin perfil'} ({filtered.length}
            {search ? ` de ${contacts.length}` : ''} contactos)
          </p>
        </div>
        <input
          type="search"
          className="log-search"
          placeholder="Buscar por indicativo, nombre, modo, locator…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </header>
      <ContactTable
        contacts={filtered}
        onDelete={handleDelete}
        onEdit={(c) => setEditing(c)}
      />
      {editing && (
        <ContactEditModal
          contact={editing}
          operator={operator}
          onClose={() => {
            setEditing(null)
            refresh()
          }}
        />
      )}
    </div>
  )
}
