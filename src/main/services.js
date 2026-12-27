import { getAllSettings } from './db'

const TIMEOUT_MS = 10000

async function checkQrz(owner) {
  const settings = getAllSettings(owner)
  const user = settings.srv_qrz_user
  const pass = settings.srv_qrz_pass
  if (!user || !pass) {
    return { ok: false, message: 'Completá usuario y contraseña QRZ', ms: 0 }
  }
  const url =
    'https://www.qrz.com/xml/current/' +
    `?username=${encodeURIComponent(user)}&password=${encodeURIComponent(pass)}` +
    '&callsign=W1AW&option=1'
  const start = Date.now()
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'User-Agent': 'WTLog/1.0' }
  })
  const ms = Date.now() - start
  const text = await res.text()
  const error = text.match(/<error>([^<]+)<\/error>/i)
  if (error) return { ok: false, message: error[1].trim(), ms }
  if (/<call-sign>W1AW<\/call-sign>/i.test(text) || text.includes('W1AW')) {
    return { ok: true, message: 'Credenciales válidas', ms }
  }
  return { ok: res.ok, message: res.ok ? 'Respuesta recibida' : `HTTP ${res.status}`, ms }
}

const HAMQTH_API = 'https://www.hamqth.com/api/v2'
const hamqthTokens = new Map()

async function hamqthLogin(user, pass) {
  const key = `${user}|${pass}`
  const cached = hamqthTokens.get(key)
  if (cached && cached.expiresAt > Date.now() + 30000) return cached.token
  const res = await fetch(`${HAMQTH_API}/login`, {
    method: 'POST',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'WTLog/1.0' },
    body: JSON.stringify({ callsign: user, password: pass })
  })
  if (!res.ok) {
    hamqthTokens.delete(key)
    const problem = await res.json().catch(() => ({}))
    throw new Error(problem.detail || problem.title || `HTTP ${res.status}`)
  }
  const data = await res.json()
  const expiresIn = Math.max(60, (data.expiresIn || 3600) - 60)
  hamqthTokens.set(key, { token: data.token, expiresAt: Date.now() + expiresIn * 1000 })
  return data.token
}

async function checkHamqth(owner) {
  const settings = getAllSettings(owner)
  const user = settings.srv_hamqth_user
  const pass = settings.srv_hamqth_pass
  if (!user || !pass) {
    return { ok: false, message: 'Completá usuario y contraseña HAMQTH', ms: 0 }
  }
  const start = Date.now()
  try {
    await hamqthLogin(user, pass)
    return { ok: true, message: 'Credenciales válidas', ms: Date.now() - start }
  } catch (err) {
    return {
      ok: false,
      message: err.message || 'Credenciales inválidas',
      ms: Date.now() - start
    }
  }
}

export async function checkService(service, owner) {
  try {
    if (service === 'qrz') return await checkQrz(owner)
    if (service === 'hamqth') return await checkHamqth(owner)
    return { ok: false, message: 'Servicio desconocido', ms: 0 }
  } catch (err) {
    return { ok: false, message: err.name === 'TimeoutError' ? 'Timeout' : err.message, ms: 0 }
  }
}

async function lookupQrz(callsign, owner) {
  const settings = getAllSettings(owner)
  const user = settings.srv_qrz_user
  const pass = settings.srv_qrz_pass
  if (!user || !pass) return { ok: false, message: 'QRZ sin credenciales' }
  const url =
    'https://www.qrz.com/xml/current/' +
    `?username=${encodeURIComponent(user)}&password=${encodeURIComponent(pass)}` +
    `&callsign=${encodeURIComponent(callsign)}&option=1`
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'User-Agent': 'WTLog/1.0' }
  })
  const text = await res.text()
  const error = text.match(/<error>([^<]+)<\/error>/i)
  if (error) return { ok: false, message: error[1].trim() }
  const fname = text.match(/<fname>([^<]*)<\/fname>/i)?.[1]?.trim() || ''
  const name = fname
  const locator =
    text.match(/<grid-locator>([^<]+)<\/grid-locator>/i)?.[1]?.trim() ||
    text.match(/<grid>([^<]+)<\/grid>/i)?.[1]?.trim() ||
    ''
  return { ok: true, name, locator }
}

async function lookupHamqth(callsign, owner) {
  const settings = getAllSettings(owner)
  const user = settings.srv_hamqth_user
  const pass = settings.srv_hamqth_pass
  if (!user || !pass) return { ok: false, message: 'HAMQTH sin credenciales' }
  const token = await hamqthLogin(user, pass)
  const res = await fetch(`${HAMQTH_API}/callbook/${encodeURIComponent(callsign)}?app=WT-Log`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'WTLog/1.0' }
  })
  if (res.status === 404) return { ok: false, message: 'Indicativo no encontrado en HAMQTH' }
  if (!res.ok) {
    const problem = await res.json().catch(() => ({}))
    return { ok: false, message: problem.detail || problem.title || `HTTP ${res.status}` }
  }
  const data = await res.json()
  // HAMQTH "name" is the full name; take only the first word (given name).
  const name = (data.name || '').trim().split(/\s+/)[0] || (data.nick || '').trim()
  const locator = (data.location?.grid || '').trim()
  if (!name && !locator) return { ok: false, message: 'HAMQTH sin datos del indicativo' }
  return { ok: true, name, locator }
}

const LOOKUP_FUNCS = { qrz: lookupQrz, hamqth: lookupHamqth }

// Queries QRZ first, then HAMQTH as fallback. A service is used whenever
// its credentials are configured — no manual activation needed.
export async function lookupCallsign(callsign, owner) {
  const settings = getAllSettings(owner)
  const cs = callsign.trim().toUpperCase()
  if (cs.length < 3) return { ok: false, message: 'Indicativo muy corto' }

  const order = []
  if (settings.srv_qrz_user && settings.srv_qrz_pass) order.push('qrz')
  if (settings.srv_hamqth_user && settings.srv_hamqth_pass) order.push('hamqth')

  if (order.length === 0) return { ok: false, message: 'Sin servicios de consulta configurados' }

  // First successful service wins; later services only fill fields the
  // first one left empty (e.g. QRZ free accounts don't return grid locator,
  // but HAMQTH does).
  let merged = null
  let service = ''
  let lastError = ''
  for (const name of order) {
    try {
      const result = await LOOKUP_FUNCS[name](cs, owner)
      if (result.ok) {
        if (!merged) {
          merged = { name: result.name || '', locator: result.locator || '' }
          service = name
        }
        merged.name = merged.name || result.name || ''
        merged.locator = merged.locator || result.locator || ''
        if (merged.name && merged.locator) break
      } else {
        lastError = result.message
      }
    } catch (err) {
      lastError = err.name === 'TimeoutError' ? 'Timeout' : err.message
    }
  }
  if (merged && (merged.name || merged.locator)) return { ok: true, ...merged, service }
  return { ok: false, message: lastError || 'Consulta fallida' }
}
