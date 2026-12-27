import { useCallback, useEffect, useState } from 'react'

export function useContacts(operator) {
  const [contacts, setContacts] = useState([])

  const refresh = useCallback(() => {
    window.api.contacts.list(operator).then(setContacts)
  }, [operator])

  useEffect(() => {
    refresh()
  }, [refresh])

  const add = async (contact) => {
    await window.api.contacts.add({ ...contact, operator })
    refresh()
  }

  const remove = async (id) => {
    await window.api.contacts.remove(id, operator)
    refresh()
  }

  return { contacts, add, remove }
}
