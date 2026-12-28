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
    if (service === 'qrzlog') return await checkQrzLogbook(owner)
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

// ---------------------------------------------------------------------------
// QRZ Logbook API — automatic QSO upload
// https://docs.qrz.com/development/logbook-api/
// ---------------------------------------------------------------------------

const QRZ_LOGBOOK_API = 'https://logbook.qrz.com/api'

const BANDS_KHZ = [
  [1800, 2000, '160m'],
  [3500, 4000, '80m'],
  [5250, 5450, '60m'],
  [7000, 7200, '40m'],
  [10100, 10150, '30m'],
  [14000, 14350, '20m'],
  [18068, 18168, '17m'],
  [21000, 21450, '15m'],
  [24890, 24990, '12m'],
  [28000, 29700, '10m'],
  [50000, 54000, '6m'],
  [144000, 148000, '2m'],
  [222000, 225000, '1.25m'],
  [420000, 450000, '70cm'],
  [902000, 928000, '33cm'],
  [1240000, 1300000, '23cm']
]

function bandForFreq(khz) {
  const freq = parseFloat(khz)
  if (!Number.isFinite(freq)) return ''
  return BANDS_KHZ.find(([min, max]) => freq >= min && freq <= max)?.[2] || ''
}

function adifField(name, value) {
  const v = String(value ?? '')
    .replace(/[<>]/g, '')
    .replace(/[:;'()]/g, (ch) => `{${ch}}`)
    .trim()
  if (!v) return ''
  return `<${name.toUpperCase()}:${v.length}>${v}`
}

export function contactToAdif(contact, stationCallsign) {
  const d = new Date(contact.datetime)
  if (Number.isNaN(d.getTime())) throw new Error('Fecha/hora del QSO inválida')
  const band = bandForFreq(contact.frequency_khz)
  if (!band)
    throw new Error(`Frecuencia ${contact.frequency_khz} kHz fuera de las bandas conocidas`)
  return [
    adifField('station_callsign', stationCallsign),
    adifField('call', contact.callsign),
    adifField('qso_date', d.toISOString().slice(0, 10).replace(/-/g, '')),
    adifField('time_on', d.toISOString().slice(11, 19).replace(/:/g, '')),
    adifField('time_off', String(contact.time_off || '').replace(/:/g, '')),
    adifField('band', band),
    adifField('mode', contact.mode),
    adifField('freq', Math.round(parseFloat(contact.frequency_khz) * 1000)),
    adifField('rst_sent', contact.rst_sent),
    adifField('rst_rcvd', contact.rst_rcvd),
    adifField('name', contact.name),
    adifField('gridsquare', contact.locator),
    adifField('comment', contact.notes),
    '<eor>'
  ].join('')
}

async function qrzLogbookPost(params, callsign) {
  const res = await fetch(QRZ_LOGBOOK_API, {
    method: 'POST',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': `WTLog/1.0 (${callsign || 'UNKNOWN'})`
    },
    body: new URLSearchParams(params).toString()
  })
  return res.text()
}

function parseLogbookResponse(text) {
  const result = text.match(/RESULT=([A-Z]+)/)?.[1] || ''
  const logid = text.match(/LOGID(?:S)?=(\d+)/)?.[1] || ''
  const reason = text.match(/REASON=([^&\s]+)/)?.[1] || ''
  return { result, logid, reason: decodeURIComponent(reason.replace(/\+/g, ' ')) }
}

async function checkQrzLogbook(owner) {
  const settings = getAllSettings(owner)
  const key = settings.ext_qrz_key
  if (!key) return { ok: false, message: 'Completá la API Key del Logbook QRZ', ms: 0 }
  const start = Date.now()
  try {
    const text = await qrzLogbookPost({ KEY: key, ACTION: 'STATUS' }, owner)
    const { result, reason } = parseLogbookResponse(text)
    const ms = Date.now() - start
    if (result === 'OK') return { ok: true, message: 'API Key válida', ms }
    return {
      ok: false,
      message:
        result === 'AUTH'
          ? 'API Key inválida o sin suscripción'
          : reason || `RESULT=${result || 'sin respuesta'}`,
      ms
    }
  } catch (err) {
    return {
      ok: false,
      message: err.name === 'TimeoutError' ? 'Timeout' : err.message,
      ms: Date.now() - start
    }
  }
}

// Uploads one QSO to the QRZ logbook. Returns { ok, logid?, message? }.
export async function uploadQrz(contact, owner) {
  const settings = getAllSettings(owner)
  const key = settings.ext_qrz_key
  if (!key) return { ok: false, message: 'QRZ Logbook sin API Key' }
  const adif = contactToAdif(contact, owner)
  const text = await qrzLogbookPost({ KEY: key, ACTION: 'INSERT', ADIF: adif }, owner)
  const { result, logid, reason } = parseLogbookResponse(text)
  if (result === 'OK' || result === 'REPLACE') {
    return { ok: true, logid, message: result === 'REPLACE' ? 'Reemplazó duplicado' : undefined }
  }
  return { ok: false, message: reason || `RESULT=${result || 'sin respuesta'}` }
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

// Builds a complete ADIF file (comment header + ADIF header + one
// <eor> record per contact) for export. Contacts that can't be
// converted (bad date/frequency) are skipped and reported in `skipped`.
export function contactsToAdif(contacts, stationCallsign, version = '1.0.0') {
  const call = (stationCallsign || 'WTLog').toUpperCase()
  const site = 'https://lu9wt.jsdrake.com.ar'
  const now = new Date()
  const created =
    now.toLocaleDateString('es-AR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }) +
    ' ' +
    now.toLocaleTimeString('es-AR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }) +
    'Hs'
  const progVer = `<PROGRAMVERSION:${version.length}>${version}`
  const header = [
    '#++++++++++++++++++++++++++++++++++++',
    `#   WT Log by ${call} version ${version}`,
    `#   ${site}`,
    `#   created: ${created}`,
    '#++++++++++++++++++++++++++++++++++++',
    '',
    `<ADIF_VERS:5>3.1.4<PROGRAMID:6>WTLog${progVer}<eoh>`
  ].join('\n')
  const records = []
  const skipped = []
  for (const c of contacts) {
    try {
      records.push(contactToAdif(c, c.station || stationCallsign))
    } catch {
      skipped.push(c.callsign)
    }
  }
  return { adif: [header, ...records].join('\n'), skipped }
}

// Representative kHz per ADIF band name, used when a record has BAND
// but no FREQ field.
const ADIF_BAND_FREQ = {
  '160m': 1830,
  '80m': 3600,
  '60m': 5300,
  '40m': 7100,
  '30m': 10100,
  '20m': 14100,
  '17m': 18100,
  '15m': 21100,
  '12m': 24100,
  '10m': 28100,
  '6m': 50300,
  '2m': 145000,
  '70cm': 435000,
  '33cm': 915000,
  '23cm': 1296000,
  '13cm': 2400000
}

function adifUnescape(value) {
  return String(value).replace(/\{([<>:;'()])\}/g, '$1')
}

// Parses the `<TAG:LEN>value` fields of one ADIF chunk. Length-aware so
// values containing '<' don't break parsing.
function parseAdifFields(chunk) {
  const fields = {}
  const re = /<([A-Za-z0-9_]+)(?::(\d+))?>/g
  let m
  while ((m = re.exec(chunk))) {
    const name = m[1].toUpperCase()
    const start = re.lastIndex
    let value
    if (m[2] !== undefined) {
      const len = parseInt(m[2], 10)
      value = chunk.substr(start, len)
      re.lastIndex = start + len
    } else {
      const next = chunk.indexOf('<', start)
      value = chunk.slice(start, next === -1 ? undefined : next)
      re.lastIndex = next === -1 ? chunk.length : next
    }
    fields[name] = adifUnescape(value)
  }
  return fields
}

// HHMM or HHMMSS -> 'HH:MM:SS' (empty string when missing/invalid)
function adifTimeToHms(t) {
  const s = String(t || '').replace(/\D/g, '')
  if (s.length < 4) return ''
  const hh = s.slice(0, 2)
  const mm = s.slice(2, 4)
  const ss = s.slice(4, 6) || '00'
  return `${hh}:${mm}:${ss}`
}

// ADIF FREQ is ambiguous in the wild: Log4OM writes MHz (14.074300),
// some programs write kHz, others Hz. When BAND is present we pick the
// interpretation that lands inside the band's kHz range; otherwise we
// fall back to magnitude (<3000 => MHz, <3 MHz-range kHz, else Hz).
function freqKhzFromAdif(freqStr, bandName) {
  const v = parseFloat(String(freqStr || '').replace(',', '.'))
  if (!Number.isFinite(v) || v <= 0) return ''
  const band = BANDS_KHZ.find(([, , name]) => name === String(bandName).toLowerCase())
  const candidates = [v * 1000, v, v / 1000] // MHz, kHz, Hz -> kHz
  if (band) {
    const hit = candidates.find((c) => c >= band[0] && c <= band[1])
    if (hit) return Math.round(hit * 1000) / 1000
  }
  const khz = v < 3000 ? v * 1000 : v < 3000000 ? v : v / 1000
  return Math.round(khz * 1000) / 1000
}

// Parses an ADIF file body into WT Log contact objects. Returns
// { contacts, skipped } where skipped lists { callsign, reason }.
export function adifToContacts(text) {
  // Header ends with <eoh>; each QSO record ends with <eor>.
  const chunks = String(text).split(/<eo[hr]>/i)
  const contacts = []
  const skipped = []
  for (const chunk of chunks) {
    const f = parseAdifFields(chunk)
    const callsign = (f.CALL || '').trim().toUpperCase()
    if (!callsign) continue

    const date = (f.QSO_DATE || '').replace(/\D/g, '')
    const timeOn = (f.TIME_ON || '').replace(/\D/g, '')
    let datetime = ''
    if (date.length === 8 && timeOn.length >= 4) {
      const iso =
        `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T` +
        `${timeOn.slice(0, 2)}:${timeOn.slice(2, 4)}:${timeOn.slice(4, 6) || '00'}.000Z`
      if (!Number.isNaN(new Date(iso).getTime())) datetime = iso
    }
    if (!datetime) {
      skipped.push({ callsign, reason: 'fecha/hora inválida o ausente' })
      continue
    }

    const bandName = (f.BAND || '').trim()
    const frequency_khz = freqKhzFromAdif(f.FREQ, bandName) ||
      ADIF_BAND_FREQ[bandName.toLowerCase()] ||
      ''
    if (!frequency_khz) {
      skipped.push({ callsign, reason: 'frecuencia/banda desconocida' })
      continue
    }

    contacts.push({
      callsign,
      datetime,
      time_off: adifTimeToHms(f.TIME_OFF),
      frequency_khz,
      mode: (f.MODE || '').trim().toUpperCase(),
      rst_sent: (f.RST_SENT || '').trim(),
      rst_rcvd: (f.RST_RCVD || '').trim(),
      name: (f.NAME || '').trim(),
      locator: (f.GRIDSQUARE || '').trim().toUpperCase(),
      station: (f.STATION_CALLSIGN || f.OPERATOR || '').trim().toUpperCase(),
      notes: (f.COMMENT || '').trim()
    })
  }
  return { contacts, skipped }
}
