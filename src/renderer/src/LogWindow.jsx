import { useEffect, useMemo, useState } from 'react'
import { useContacts } from './hooks/useContacts'
import { ContactTable } from './components/ContactTable'
import { ContactEditModal } from './components/ContactEditModal'

export function LogWindow() {
  const [operator, setOperator] = useState('')
  const { contacts, refresh } = useContacts(operator)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState(null)
  const [enriching, setEnriching] = useState(null) // { done, total } | null
  const [enrichMsg, setEnrichMsg] = useState('')

  useEffect(() => {
    window.api.settings.getAll().then((s) => {
      if (s.active_operator) setOperator(s.active_operator)
    })
  }, [])

  useEffect(() => {
    const off = window.api.onEnrichProgress((info) => setEnriching(info))
    return off
  }, [])

  const missingCount = useMemo(
    () => contacts.filter((c) => !c.name || !c.locator).length,
    [contacts]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return contacts
    return contacts.filter((c) =>
      [c.callsign, c.name, c.mode, c.locator, c.station, c.notes]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    )
  }, [contacts, search])

  const handleEnrich = async () => {
    if (missingCount === 0) {
      setEnrichMsg('No hay contactos pendientes de completar')
      return
    }
    setEnrichMsg('')
    try {
      const res = await window.api.contacts.enrich(operator)
      setEnrichMsg(
        res.total === 0
          ? 'Todos los contactos ya tienen nombre y locator'
          : `Enriquecidos ${res.updated} de ${res.total}` +
              (res.failed ? ` (${res.failed} sin datos)` : '')
      )
      refresh()
    } catch (err) {
      setEnrichMsg(`Error: ${err.message}`)
    } finally {
      setEnriching(null)
    }
  }

  const enrichLabel = enriching
    ? `Completando ${enriching.done}/${enriching.total}…`
    : missingCount
      ? `Completar datos (${missingCount})`
      : 'Completar datos'

  return (
    <div className="app log-window">
      <header>
        <div>
          <h1>WT Log</h1>
          <p>
            Log completo — {operator || 'sin perfil'} ({filtered.length}
            {search ? ` de ${contacts.length}` : ''} contactos) — doble clic para editar
          </p>
        </div>
        <div className="log-toolbar">
          <input
            type="search"
            className="log-search"
            placeholder="Buscar por indicativo, nombre, modo, locator…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button
            type="button"
            className="btn-secondary"
            onClick={handleEnrich}
            disabled={!!enriching || !operator}
            title="Consulta QRZ/HAMQTH y completa nombre/locator faltantes en todos los contactos"
          >
            {enrichLabel}
          </button>
        </div>
      </header>
      {enrichMsg && <p className="export-modal-hint log-enrich-msg">{enrichMsg}</p>}
      <ContactTable contacts={filtered} onRowDoubleClick={(c) => setEditing(c)} />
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
