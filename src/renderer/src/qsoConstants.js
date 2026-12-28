export const MODES = ['SSB', 'CW', 'FM', 'AM', 'FT8', 'FT4', 'RTTY', 'PSK31', 'JT65', 'Otro']
export const CW_MODES = ['CW', 'PSK31', 'RTTY']
export const DIGITAL_MODES = ['FT8', 'FT4', 'JT65']

export const BANDS = [
  { name: '160m', min: 1800, max: 2000 },
  { name: '80m', min: 3500, max: 4000 },
  { name: '60m', min: 5250, max: 5450 },
  { name: '40m', min: 7000, max: 7200 },
  { name: '30m', min: 10100, max: 10150 },
  { name: '20m', min: 14000, max: 14350 },
  { name: '17m', min: 18068, max: 18168 },
  { name: '15m', min: 21000, max: 21450 },
  { name: '12m', min: 24890, max: 24990 },
  { name: '10m', min: 28000, max: 29700 },
  { name: '6m', min: 50000, max: 54000 },
  { name: '2m', min: 144000, max: 148000 },
  { name: '1.25m', min: 222000, max: 225000 },
  { name: '70cm', min: 420000, max: 450000 },
  { name: '33cm', min: 902000, max: 928000 },
  { name: '23cm', min: 1240000, max: 1300000 }
]

export function rstForMode(mode) {
  if (CW_MODES.includes(mode)) return '599'
  if (DIGITAL_MODES.includes(mode)) return '+00'
  return '59'
}
