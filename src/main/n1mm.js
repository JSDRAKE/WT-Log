import dgram from 'node:dgram'

// N1MM Logger+ / DXLog UDP broadcast — XML contactinfo packets.
// DXLog emits the same format when "Use N1MM QSO Format" is enabled.
// Docs: n1mmwp.hamdocs.com/appendices/external-udp-broadcasts/
// Default port 12060. Frequencies arrive in 10 Hz units.

let socket = null
let onMessage = null

function decodeEntities(s) {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&amp;/g, '&')
}

function xmlFields(xml) {
  const fields = {}
  const re = /<([A-Za-z0-9_]+)>([^<]*)<\/\1>/g
  let m
  while ((m = re.exec(xml))) {
    fields[m[1].toLowerCase()] = decodeEntities(m[2].trim())
  }
  return fields
}

// N1MM timestamps are local PC time: "YYYY-MM-DD HH:MM:SS".
function parseTimestamp(value) {
  if (!value) return null
  const d = new Date(value.replace(' ', 'T'))
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

function bandToKhz(band) {
  // band is MHz with a localized delimiter, e.g. "3.5" or "3,5"
  const mhz = parseFloat(String(band || '').replace(',', '.'))
  return Number.isFinite(mhz) && mhz > 0 ? mhz * 1000 : 0
}

// Parses one UDP datagram. Returns { action, ...contact } or null.
export function parseN1mmMessage(buf) {
  const xml = buf.toString('utf8')
  const action = /<contactinfo[\s>]/.test(xml)
    ? 'info'
    : /<contactreplace[\s>]/.test(xml)
      ? 'replace'
      : /<contactdelete[\s>]/.test(xml)
        ? 'delete'
        : null
  if (!action) return null

  const f = xmlFields(xml)
  const callsign = (f.call || '').toUpperCase()
  if (!callsign) return null

  const freqKhz =
    (parseFloat(f.txfreq) || 0) / 100 || (parseFloat(f.rxfreq) || 0) / 100 || bandToKhz(f.band)

  const notes = [f.comment, f.misctext].filter(Boolean).join(' — ')

  return {
    action,
    id: f.id || '',
    datetime: parseTimestamp(f.timestamp) || parseTimestamp(f.oldtimestamp),
    oldDateTime: parseTimestamp(f.oldtimestamp),
    oldCallsign: (f.oldcall || '').toUpperCase(),
    frequency_khz: freqKhz,
    mode: f.mode || '',
    callsign,
    name: f.name || '',
    rst_sent: f.snt || '',
    rst_rcvd: f.rcv || '',
    locator: (f.gridsquare || '').toUpperCase(),
    station: f.stationprefix || f.mycall || '',
    myCall: (f.mycall || '').toUpperCase(),
    notes
  }
}

export function startN1mm({ port, onMessage: cb }) {
  stopN1mm()
  onMessage = cb
  socket = dgram.createSocket({ type: 'udp4', reuseAddr: true })
  socket.on('message', (msg) => {
    try {
      const parsed = parseN1mmMessage(msg)
      if (parsed) onMessage?.(parsed)
    } catch (err) {
      console.error('[n1mm] failed to parse datagram:', err.message)
    }
  })
  socket.on('error', (err) => console.error('[n1mm] UDP socket error:', err.message))
  socket.bind(port, '0.0.0.0')
}

export function stopN1mm() {
  if (socket) {
    try {
      socket.close()
    } catch {
      // already closed
    }
    socket = null
  }
  onMessage = null
}
