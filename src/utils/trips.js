// Active-trip detection. Trip start/end dates are stored as local 'YYYY-MM-DD'
// strings (see CreateTripModal). Old data may hold a full ISO string, so we
// normalise to a local calendar-date string before comparing. All comparisons
// are plain lexical string compares on 'YYYY-MM-DD', which is correct and
// timezone-safe for calendar dates.

import { localDateString } from './recurringExpenses'

export function tripDayString(str) {
  if (!str) return null
  if (str.length === 10) return str           // already YYYY-MM-DD
  return localDateString(new Date(str))       // legacy full-ISO → local date
}

// Is `dayStr` ('YYYY-MM-DD') within the trip's inclusive date range?
export function isTripActiveOn(trip, dayStr) {
  const s = tripDayString(trip.startDate)
  const e = tripDayString(trip.endDate)
  if (!s || !e) return false
  return dayStr >= s && dayStr <= e
}

export function getActiveTrips(trips, date = new Date()) {
  const dayStr = localDateString(date)
  return (trips ?? []).filter(t => isTripActiveOn(t, dayStr))
}

// Returns the single trip that should "own" a new expense on `date`, or null.
// Overlap rule (deterministic, never silently arbitrary): the most recently
// *started* trip wins; ties break on createdAt then id. The UI always surfaces
// the chosen trip so the association is visible and the user can change it.
export function getActiveTrip(trips, date = new Date()) {
  const active = getActiveTrips(trips, date)
  if (active.length <= 1) return active[0] ?? null
  return [...active].sort((a, b) => {
    const sa = tripDayString(a.startDate) ?? ''
    const sb = tripDayString(b.startDate) ?? ''
    if (sa !== sb) return sb < sa ? -1 : 1            // later start first
    const ca = a.createdAt ?? ''
    const cb = b.createdAt ?? ''
    if (ca !== cb) return cb < ca ? -1 : 1            // later createdAt first
    return a.id < b.id ? -1 : 1
  })[0]
}
