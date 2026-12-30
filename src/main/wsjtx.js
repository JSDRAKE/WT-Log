import dgram from 'node:dgram'

// WSJT-X / JTDX UDP protocol — binary QDataStream datagrams, big-endian.
// Spec: NetworkMessage.hpp in the WSJT-X repository.
// Magic 0xADBCCBDA, schema quint32, type quint32, then utf8 Id and
// type-specific fields. We consume "QSO Logged" (type 5), emitted when
// the operator accepts the Log QSO dialog.

const MAGIC = 0xadbccbda
const MSG_QSO_LOGGED = 5
const MULTICAST_GROUP = '239.255.0.0'

let socket = null
let onQsoLogged = null
let retryTimer = null

class Reader {
  constructor(buf, offset) {
    this.b = buf
    this.o = offset
  }

  u8() {
    return this.b.readUInt8(this.o++)
  }

  u32() {
    const v = this.b.readUInt32BE(this.o)
    this.o += 4
    return v
  }

  i32() {
    const v = this.b.readInt32BE(this.o)
    this.o += 4
    return v
  }

  u64() {
    const v = this.b.readBigUInt64BE(this.o)
    this.o += 8
    return Number(v)
  }

  // QByteArray utf8: quint32 length + bytes; 0xFFFFFFFF = null
  utf8() {
    const len = this.u32()
    if (len === 0xffffffff) return null
    const s = this.b.toString('utf8', this.o, this.o + len)
    this.o += len
    return s
  }

  // QDateTime (Qt_5_4): QDate qint64 Julian day, QTime quint32 ms since
  // midnight, timespec quint8 (0 local, 1 UTC, 2 offset, 3 timezone).
  qDateTime() {
    const jd = Number(this.b.readBigInt64BE(this.o))
    this.o += 8
    const ms = this.u32()
    const spec = this.u8()
    if (spec === 2) {
      this.i32() // UTC offset seconds
    } else if (spec === 3) {
      return null // QTimeZone variant — not produced by WSJT-X logging
    }
    return new Date((jd - 2440588) * 86400000 + ms)
  }
}

// Parses a type-5 "QSO Logged" datagram into a contact-shaped object.
// Returns null for other message types or malformed packets.
export function parseQsoLogged(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null
  if (buf.readUInt32BE(0) !== MAGIC) return null
  const type = buf.readUInt32BE(8)
  if (type !== MSG_QSO_LOGGED) return null

  const r = new Reader(buf, 12)
  const id = r.utf8()

  r.qDateTime() // Date & Time Off
  const callsign = (r.utf8() || '').toUpperCase()
  const locator = (r.utf8() || '').toUpperCase()
  const frequencyKhz = r.u64() / 1000
  const mode = r.utf8() || ''
  const rstSent = r.utf8() || ''
  const rstRcvd = r.utf8() || ''
  r.utf8() // Tx power
  const notes = r.utf8() || ''
  const name = r.utf8() || ''
  const on = r.qDateTime() // Date & Time On — actual QSO start
  const operatorCall = (r.utf8() || '').toUpperCase()
  const myCall = (r.utf8() || '').toUpperCase()
  r.utf8() // My grid

  if (!callsign || !on) return null
  return {
    id,
    datetime: on.toISOString(),
    frequency_khz: frequencyKhz,
    mode,
    callsign,
    name,
    rst_sent: rstSent,
    rst_rcvd: rstRcvd,
    locator,
    station: myCall || operatorCall,
    myCall,
    notes
  }
}

export function startWsJtx({ port, onQso }) {
  stopWsJtx()
  onQsoLogged = onQso
  let attempts = 0

  const bind = () => {
    socket = dgram.createSocket({ type: 'udp4', reuseAddr: true })
    socket.on('message', (msg) => {
      try {
        const qso = parseQsoLogged(msg)
        if (qso) onQsoLogged?.(qso)
      } catch (err) {
        console.error('[wsjtx] failed to parse datagram:', err.message)
      }
    })
    socket.on('error', (err) => {
      console.error('[wsjtx] UDP socket error:', err.message)
      // Transient bind failures (port still held by a previous instance
      // shutting down, etc.) — retry instead of leaving the listener dead.
      const code = err.code || ''
      if ((code === 'EACCES' || code === 'EADDRINUSE') && attempts < 15) {
        attempts++
        try {
          socket.close()
        } catch {
          // already closed
        }
        socket = null
        retryTimer = setTimeout(bind, 1000)
      }
    })
    socket.bind(port, '0.0.0.0', () => {
      attempts = 0
      console.log(`[wsjtx] escuchando UDP en 0.0.0.0:${port}`)
      try {
        socket.addMembership(MULTICAST_GROUP)
      } catch {
        // not multicast — unicast/broadcast still works
      }
    })
  }
  bind()
}

export function stopWsJtx() {
  if (retryTimer) {
    clearTimeout(retryTimer)
    retryTimer = null
  }
  if (socket) {
    try {
      socket.close()
    } catch {
      // already closed
    }
    socket = null
  }
  onQsoLogged = null
}
