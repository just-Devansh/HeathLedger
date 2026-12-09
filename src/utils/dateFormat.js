const MONTHS_LONG  = ['January','February','March','April','May','June','July','August','September','October','November','December']
const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

export function monthName(date) {
  return MONTHS_LONG[date.getMonth()]
}

export function monthNameShort(date) {
  return MONTHS_SHORT[date.getMonth()]
}

export function monthYearLabel(date) {
  return `${MONTHS_LONG[date.getMonth()]} • ${date.getFullYear()}`
}

export function dayMonthLabel(date) {
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`
}

export function fullDateLabel(date) {
  return `${date.getDate()} ${MONTHS_LONG[date.getMonth()]} ${date.getFullYear()}`
}

// Local calendar date → 'YYYY-MM-DD' for <input type="date">.
// IMPORTANT: never use `isoString.split('T')[0]` for this — that extracts the UTC
// date, which is off-by-one around midnight in timezones like IST (UTC+5:30) and
// causes edited dates to silently "not move". Always derive from local getters.
export function toDateInputValue(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}
