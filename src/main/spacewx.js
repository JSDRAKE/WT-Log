const HAMQSL_XML = 'https://www.hamqsl.com/solarxml.php'
const CACHE_TTL = 15 * 60 * 1000
const USER_AGENT = 'WT-Log/1.0 (+https://github.com/JSDRAKE/WT-Log)'

let cache = { data: null, time: 0 }

function tag(xml, name) {
  const match = xml.match(new RegExp(`<${name}>([^<]*)</${name}>`))
  return match ? match[1].trim() : ''
}

function num(value) {
  const n = parseFloat(value)
  return Number.isNaN(n) ? null : n
}

function parseBands(xml, container) {
  const section = xml.match(new RegExp(`<${container}>([\\s\\S]*?)</${container}>`))
  if (!section) return []
  const bands = {}
  const regex = /<band name="([^"]+)" time="([^"]+)">([^<]*)<\/band>/g
  let match
  while ((match = regex.exec(section[1])) !== null) {
    const [, name, time, level] = match
    bands[name] = bands[name] || {}
    bands[name][time] = level.trim()
  }
  return Object.entries(bands).map(([name, times]) => ({ name, ...times }))
}

const BAND_MUF_MHZ = {
  '80m-40m': 7,
  '30m-20m': 14,
  '17m-15m': 21,
  '12m-10m': 29
}

function estimateMuf(bands) {
  let estimate = null
  for (const band of bands) {
    if (band.day && band.day.toLowerCase() !== 'poor') {
      estimate = BAND_MUF_MHZ[band.name] ?? estimate
    }
  }
  return estimate
}

function parseVhf(xml) {
  const section = xml.match(/<calculatedvhfconditions>([\s\S]*?)<\/calculatedvhfconditions>/)
  if (!section) return []
  const items = []
  const regex = /<phenomenon name="([^"]+)" location="([^"]+)">([^<]*)<\/phenomenon>/g
  let match
  while ((match = regex.exec(section[1])) !== null) {
    items.push({ name: match[1], location: match[2], status: match[3].trim() })
  }
  return items
}

export async function getSpaceWeather() {
  if (cache.data && Date.now() - cache.time < CACHE_TTL) {
    return cache.data
  }

  const res = await fetch(HAMQSL_XML, { headers: { 'User-Agent': USER_AGENT } })
  if (!res.ok) throw new Error(`HamQSL responded ${res.status}`)
  const xml = await res.text()

  const solardata = xml.match(/<solardata>([\s\S]*?)<\/solardata>/)
  if (!solardata) throw new Error('Unexpected HamQSL response')
  const data = solardata[1]
  const bands = parseBands(data, 'calculatedconditions')

  cache = {
    time: Date.now(),
    data: {
      source: 'HamQSL (N0NBH)',
      updated: tag(data, 'updated'),
      sfi: num(tag(data, 'solarflux')),
      ssn: num(tag(data, 'sunspots')),
      kIndex: num(tag(data, 'kindex')),
      aIndex: num(tag(data, 'aindex')),
      xray: tag(data, 'xray'),
      solarWind: num(tag(data, 'solarwind')),
      magneticField: num(tag(data, 'magneticfield')),
      aurora: num(tag(data, 'aurora')),
      geomag: tag(data, 'geomagfield'),
      signalNoise: tag(data, 'signalnoise'),
      muf: tag(data, 'muf') === 'NoRpt' ? null : tag(data, 'muf'),
      mufEstimate: estimateMuf(bands),
      bands,
      vhf: parseVhf(data)
    }
  }
  return cache.data
}
