import { DatabaseSync } from 'node:sqlite'
import { join } from 'path'
import { app } from 'electron'

let db

export function getDb() {
  if (!db) {
    const dbPath = join(app.getPath('userData'), 'wt-log.db')
    db = new DatabaseSync(dbPath)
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
        notes TEXT NOT NULL DEFAULT ''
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
  }
  return db
}

export function listContacts() {
  return getDb().prepare('SELECT * FROM contacts ORDER BY datetime DESC, id DESC').all()
}

export function addContact(contact) {
  const stmt = getDb().prepare(`
    INSERT INTO contacts
      (datetime, frequency_khz, mode, callsign, name, rst_sent, rst_rcvd, locator, station, notes)
    VALUES
      (@datetime, @frequency_khz, @mode, @callsign, @name, @rst_sent, @rst_rcvd, @locator, @station, @notes)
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
    notes: contact.notes || ''
  })
  return { id: Number(result.lastInsertRowid) }
}

export function deleteContact(id) {
  getDb().prepare('DELETE FROM contacts WHERE id = ?').run(id)
}

export function getAllSettings() {
  const rows = getDb().prepare('SELECT key, value FROM settings').all()
  return Object.fromEntries(rows.map((r) => [r.key, r.value]))
}

export function setSetting(key, value) {
  getDb()
    .prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    )
    .run(key, String(value))
}

export function getDbInfo() {
  const dbPath = join(app.getPath('userData'), 'wt-log.db')
  const contacts = getDb().prepare('SELECT COUNT(*) AS c FROM contacts').get().c
  return { path: dbPath, contacts }
}
