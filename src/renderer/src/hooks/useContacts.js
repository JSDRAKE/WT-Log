import { useCallback, useEffect, useState } from 'react'

export function useContacts(operator) {
  const [contacts, setContacts] = useState([])

  const refresh = useCallback(() => {
    window.api.contacts.list(operator).then(setContacts)
  }, [operator])

  useEffect(() => {
    refresh()
  }, [refresh])

  useEffect(() => {
    const offIpc = window.api.onContactsChanged(refresh)
    const offDom = () => refresh()
    window.addEventListener('wtlog:contacts-refresh', offDom)
    return () => {
      offIpc()
      window.removeEventListener('wtlog:contacts-refresh', offDom)
    }
  }, [refresh])

  const add = async (contact) => {
    const result = await window.api.contacts.add({ ...contact, operator })
    refresh()
    return result
  }

  const remove = async (id) => {
    await window.api.contacts.remove(id, operator)
    refresh()
  }

  return { contacts, add, remove, refresh }
}
