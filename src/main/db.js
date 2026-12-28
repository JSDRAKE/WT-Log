import { DatabaseSync } from 'node:sqlite'
import { join } from 'path'
import { existsSync, mkdirSync, readdirSync, unlinkSync } from 'fs'
import { app } from 'electron'

const GLOBAL_DB_NAME = 'wt-log.db'
const STATIONS_DIR_NAME = 'wt-log-db'
const dbs = new Map()

function globalDbPath() {
  return join(app.getPath('userData'), GLOBAL_DB_NAME)
}

function defaultDbDir() {
  return join(app.getPath('userData'), STATIONS_DIR_NAME)
}

function dbDir() {
  const dir = defaultDbDir()
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

function stationFileName(callsign) {
  return `${callsign.replace(/[^A-Za-z0-9]/g, '_')}.db`
}

// A file is only a station DB if it contains our schema — other .db files
// in the directory (e.g. Chromium's declarative_performance_observer.db)
// must be ignored.
function isStationDbFile(path) {
  try {
    const probe = new DatabaseSync(path, { readOnly: true })
    const found = probe
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'contacts'")
      .get()
    const columns = found
      ? probe
          .prepare('PRAGMA table_info(contacts)')
          .all()
          .map((c) => c.name)
      : []
    probe.close()
    return columns.includes('operator')
  } catch {
    return false
  }
}

function stationDbEntries() {
  const dir = dbDir()
  let files = []
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.db') && f !== GLOBAL_DB_NAME)
  } catch {
    // unreadable directory
  }
  return files
    .map((f) => ({ file: join(dir, f), callsign: f.slice(0, -3) }))
    .filter((e) => isStationDbFile(e.file))
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      datetime TEXT NOT NULL,
      frequency_khz REAL NOT NULL,
      mode TEXT NOT NULL DEFAULT '',
      callsign TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      rst_sent TEXT NOT NULL DEFAULT '',
      rst_rcvd TEXT NOT NULL DEFAULT '',
      locator TEXT NOT NULL DEFAULT '',
      station TEXT NOT NULL DEFAULT '',
      operator TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      time_off TEXT NOT NULL DEFAULT '',
      ext_state TEXT NOT NULL DEFAULT '{}'
    )
  `)
  db.exec(`
    CREATE TABLE IF NOT EXISTS operators (
      callsign TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT '',
      db_path TEXT NOT NULL DEFAULT ''
    )
  `)
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT ''
    )
  `)

  // Migrations for existing databases
  const columns = db
    .prepare('PRAGMA table_info(contacts)')
    .all()
    .map((c) => c.name)
  if (!columns.includes('rst_sent')) {
    db.exec("ALTER TABLE contacts ADD COLUMN rst_sent TEXT NOT NULL DEFAULT ''")
  }
  if (!columns.includes('rst_rcvd')) {
    db.exec("ALTER TABLE contacts ADD COLUMN rst_rcvd TEXT NOT NULL DEFAULT ''")
  }
  if (columns.includes('report')) {
    db.exec('ALTER TABLE contacts DROP COLUMN report')
  }
  if (!columns.includes('operator')) {
    db.exec("ALTER TABLE contacts ADD COLUMN operator TEXT NOT NULL DEFAULT ''")
    db.exec("UPDATE contacts SET operator = station WHERE operator = '' AND station != ''")
  }
  if (!columns.includes('ext_state')) {
    db.exec("ALTER TABLE contacts ADD COLUMN ext_state TEXT NOT NULL DEFAULT '{}'")
  }
  if (!columns.includes('time_off')) {
    db.exec("ALTER TABLE contacts ADD COLUMN time_off TEXT NOT NULL DEFAULT ''")
  }

  const operatorColumns = db
    .prepare('PRAGMA table_info(operators)')
    .all()
    .map((c) => c.name)
  if (!operatorColumns.includes('db_path')) {
    db.exec("ALTER TABLE operators ADD COLUMN db_path TEXT NOT NULL DEFAULT ''")
  }
}

// Copies legacy per-station data out of the global database into a new
// per-station database file. Runs once per station (marked in settings).
function migrateFromGlobal(db, callsign) {
  const flag = db.prepare("SELECT value FROM settings WHERE key = 'migrated'").get()
  if (flag) return

  const global = getDb(null)
  const contacts = global.prepare('SELECT * FROM contacts WHERE operator = ?').all(callsign)
  const insertContact = db.prepare(`
    INSERT INTO contacts
      (datetime, frequency_khz, mode, callsign, name, rst_sent, rst_rcvd, locator, station, operator, notes)
    VALUES
      (@datetime, @frequency_khz, @mode, @callsign, @name, @rst_sent, @rst_rcvd, @locator, @station, @operator, @notes)
  `)
  for (const c of contacts) insertContact.run(c)

  const ownSettings = global
    .prepare("SELECT key, value FROM settings WHERE substr(key, 1, length(?) + 1) = ? || ':'")
    .all(`${callsign}:`, `${callsign}:`)
  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)')
  for (const s of ownSettings) {
    insertSetting.run(s.key.slice(callsign.length + 1), s.value)
  }

  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('migrated', '1')").run()
}

// Resolves the .db file for a profile: a custom path stored in the global
// operators registry wins; otherwise it lives in the default stations dir.
function stationDbFile(callsign) {
  const row = getDb(null).prepare('SELECT db_path FROM operators WHERE callsign = ?').get(callsign)
  if (row?.db_path) return row.db_path
  return join(dbDir(), stationFileName(callsign))
}

export function getDb(callsign) {
  const file = callsign ? stationDbFile(callsign) : globalDbPath()
  if (!dbs.has(file)) {
    const db = new DatabaseSync(file, { timeout: 5000 })
    initSchema(db)
    if (callsign) migrateFromGlobal(db, callsign)
    dbs.set(file, db)
  }
  return dbs.get(file)
}

export function listContacts(operator) {
  if (!operator || !stationDbExists(operator)) return []
  return getDb(operator)
    .prepare('SELECT * FROM contacts WHERE operator = ? ORDER BY datetime DESC, id DESC')
    .all(operator)
}

export function addContact(contact) {
  const operator = contact.operator || ''
  if (operator && !stationDbExists(operator)) {
    throw new Error(
      'Este perfil no tiene base de datos. Creala desde Configuración → Base de datos.'
    )
  }
  const stmt = getDb(operator || null).prepare(`
    INSERT INTO contacts
      (datetime, frequency_khz, mode, callsign, name, rst_sent, rst_rcvd, locator, station, operator, notes, time_off)
    VALUES
      (@datetime, @frequency_khz, @mode, @callsign, @name, @rst_sent, @rst_rcvd, @locator, @station, @operator, @notes, @time_off)
  `)
  const result = stmt.run({
    datetime: contact.datetime,
    frequency_khz: contact.frequency_khz,
    mode: contact.mode || '',
    callsign: contact.callsign.trim().toUpperCase(),
    name: contact.name || '',
    rst_sent: contact.rst_sent || '',
    rst_rcvd: contact.rst_rcvd || '',
    locator: contact.locator || '',
    station: contact.station || '',
    operator,
    notes: contact.notes || '',
    time_off: contact.time_off || ''
  })
  return { id: Number(result.lastInsertRowid) }
}

export function deleteContact(id, operator) {
  getDb(operator || null)
    .prepare('DELETE FROM contacts WHERE id = ?')
    .run(id)
}

export function updateContact(id, operator, fields) {
  if (!operator || !stationDbExists(operator)) return false
  const allowed = [
    'datetime',
    'frequency_khz',
    'mode',
    'callsign',
    'name',
    'rst_sent',
    'rst_rcvd',
    'locator',
    'station',
    'notes',
    'time_off'
  ]
  const sets = []
  const values = []
  for (const key of allowed) {
    if (fields[key] !== undefined) {
      sets.push(`${key} = ?`)
      values.push(key === 'callsign' ? String(fields[key]).toUpperCase() : fields[key])
    }
  }
  if (sets.length === 0) return false
  values.push(id)
  getDb(operator)
    .prepare(`UPDATE contacts SET ${sets.join(', ')} WHERE id = ?`)
    .run(...values)
  return true
}

// Finds a contact by an external system's record id stored in ext_state.
export function findContactByExternalId(operator, service, extId) {
  if (!extId) return null
  for (const c of listContacts(operator)) {
    try {
      if (JSON.parse(c.ext_state || '{}')?.[service]?.id === extId) return c
    } catch {
      // corrupted state
    }
  }
  return null
}

export function getContact(id, operator) {
  if (!operator || !stationDbExists(operator)) return null
  return getDb(operator).prepare('SELECT * FROM contacts WHERE id = ?').get(id) || null
}

// ext_state is a JSON map: { "<service>": { ok, logid?, error?, at } }
export function setContactUploadState(id, operator, service, state) {
  const contact = getContact(id, operator)
  if (!contact) return
  let ext = {}
  try {
    ext = JSON.parse(contact.ext_state || '{}')
  } catch {
    // corrupted state — start fresh
  }
  ext[service] = { ...state, at: new Date().toISOString() }
  getDb(operator)
    .prepare('UPDATE contacts SET ext_state = ? WHERE id = ?')
    .run(JSON.stringify(ext), id)
}

export function stationDbExists(callsign) {
  return existsSync(stationDbFile(callsign))
}

export function listOperators() {
  const map = new Map()
  for (const entry of stationDbEntries()) {
    map.set(entry.callsign, { name: '', hasDb: true })
  }
  const global = getDb(null)
  for (const row of global.prepare('SELECT callsign, name FROM operators').all()) {
    const cur = map.get(row.callsign) || { name: '', hasDb: stationDbExists(row.callsign) }
    cur.name = row.name || cur.name
    map.set(row.callsign, cur)
  }
  for (const row of global
    .prepare("SELECT DISTINCT operator AS callsign FROM contacts WHERE operator != ''")
    .all()) {
    if (!map.has(row.callsign)) {
      map.set(row.callsign, { name: '', hasDb: stationDbExists(row.callsign) })
    }
  }
  return [...map.entries()]
    .map(([callsign, v]) => ({
      callsign,
      ...v,
      dbPath: v.hasDb ? stationDbFile(callsign) : null
    }))
    .sort((a, b) => a.callsign.localeCompare(b.callsign))
}

// Registers a profile only — the .db file is created exclusively via
// createStationDb (Config → Base de datos).
export function addOperator(callsign, name = '') {
  getDb(null)
    .prepare(
      `INSERT INTO operators (callsign, name, created_at) VALUES (?, ?, ?)
       ON CONFLICT(callsign) DO NOTHING`
    )
    .run(callsign.trim().toUpperCase(), name, new Date().toISOString())
}

export function createStationDb(callsign, dir) {
  const cs = callsign.trim().toUpperCase()
  const targetDir = dir || dbDir()
  mkdirSync(targetDir, { recursive: true })
  const file = join(targetDir, stationFileName(cs))
  getDb(null)
    .prepare(
      `INSERT INTO operators (callsign, name, created_at, db_path) VALUES (?, '', ?, ?)
       ON CONFLICT(callsign) DO UPDATE SET db_path = excluded.db_path`
    )
    .run(cs, new Date().toISOString(), file)
  getDb(cs) // materialize the database file
}

export function deleteOperator(callsign) {
  const file = stationDbFile(callsign)
  const cached = dbs.get(file)
  if (cached) {
    cached.close()
    dbs.delete(file)
  }
  if (existsSync(file)) unlinkSync(file)
  const global = getDb(null)
  global.prepare('DELETE FROM contacts WHERE operator = ?').run(callsign)
  global
    .prepare("DELETE FROM settings WHERE substr(key, 1, length(?)) = ? || ':'")
    .run(callsign, callsign)
  global.prepare('DELETE FROM operators WHERE callsign = ?').run(callsign)
}

export function getAllSettings(owner) {
  if (owner && !stationDbExists(owner)) return {}
  const rows = getDb(owner || null)
    .prepare('SELECT key, value FROM settings')
    .all()
  return Object.fromEntries(rows.map((r) => [r.key, r.value]))
}

export function setSetting(key, value, owner) {
  if (owner && !stationDbExists(owner)) return
  getDb(owner || null)
    .prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    )
    .run(key, String(value))
}

function countContactsReadOnly(file) {
  try {
    const probe = new DatabaseSync(file, { readOnly: true })
    const c = probe.prepare('SELECT COUNT(*) AS c FROM contacts').get().c
    probe.close()
    return c
  } catch {
    return 0
  }
}

export function listStationDbs() {
  const global = getDb(null)
  const registry = new Map(
    global
      .prepare('SELECT callsign, name, db_path FROM operators')
      .all()
      .map((r) => [r.callsign, r])
  )
  const files = new Map()
  for (const [callsign, row] of registry) {
    if (row.db_path && existsSync(row.db_path)) files.set(callsign, row.db_path)
  }
  for (const entry of stationDbEntries()) {
    if (!files.has(entry.callsign)) files.set(entry.callsign, entry.file)
  }
  return [...files.entries()]
    .map(([callsign, file]) => ({
      callsign,
      name: registry.get(callsign)?.name || '',
      path: file,
      contacts: countContactsReadOnly(file)
    }))
    .sort((a, b) => a.callsign.localeCompare(b.callsign))
}

export function getDbInfo() {
  const global = getDb(null)
  const contacts = global.prepare("SELECT COUNT(*) AS c FROM contacts WHERE operator = ''").get().c
  return {
    path: globalDbPath(),
    dir: dbDir(),
    contacts,
    stations: listOperators().length
  }
}
