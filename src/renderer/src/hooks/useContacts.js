import { useEffect, useState } from 'react'

export function useContacts() {
  const [contacts, setContacts] = useState([])

  const refresh = () => window.api.contacts.list().then(setContacts)

  useEffect(() => {
    refresh()
  }, [])

  const add = async (contact) => {
    await window.api.contacts.add(contact)
    refresh()
  }

  const remove = async (id) => {
    await window.api.contacts.remove(id)
    refresh()
  }

  return { contacts, add, remove }
}
