import { useState, useMemo, useEffect, useRef } from 'react'
import { MapPin, X } from 'lucide-react'
import { inferCategory } from '../utils/categoryMapper'
import { useTheme } from '../context/ThemeContext'
import { getIcon } from '../utils/icons'
import { toDateInputValue } from '../utils/dateFormat'
import { getActiveTrip } from '../utils/trips'

function todayString() {
  return toDateInputValue(new Date())
}

// 'YYYY-MM-DD' (date-input value) → a local Date at midnight (never UTC-parsed).
function parseInputDate(dateStr) {
  return new Date(dateStr + 'T00:00:00')
}

// Local calendar-date string for an expense's stored ISO timestamp. This is the
// value the date picker must show when editing — using the stored UTC date here
// is what caused expenses to refuse to move across midnight.
function expenseLocalDate(expense) {
  return toDateInputValue(new Date(expense.date))
}

function fmtDateDisplay(isoDate) {
  if (!isoDate) return ''
  const [yyyy, mm, dd] = isoDate.split('-')
  return `${dd}/${mm}/${yyyy}`
}

function normName(n) {
  return (n || '').toLowerCase().replace(/\s*\/\s*/g, '/').trim()
}

// Resolve a category name string or ID to a stable category ID.
// Accepts both old name strings (from quick actions / localStorage) and new IDs.
function resolveCatId(nameOrId, categories) {
  if (!nameOrId) return null
  const byId = categories.find(c => c.id === nameOrId)
  if (byId) return byId.id
  const byName = categories.find(c => normName(c.name) === normName(nameOrId))
  return byName?.id ?? null
}

export default function AddExpenseModal({ categories, trips, onSave, onClose, editExpense, initialCategory, initialNote, initialTripId }) {
  const { theme, isDark } = useTheme()
  const isEditing = !!editExpense

  // An "explicit" trip is one the user chose by opening Add-Expense from inside a
  // trip. It should stick regardless of date, unlike the auto-detected active trip.
  const isExplicitTrip = !isEditing && !!initialTripId

  const [amount, setAmount] = useState(() =>
    isEditing ? String(editExpense.amount) : ''
  )
  const [categoryId, setCategoryId] = useState(() => {
    if (isEditing) {
      return editExpense.categoryId ?? resolveCatId(editExpense.category ?? '', categories)
    }
    // initialCategory != null covers both null and undefined (loose inequality)
    // Quick actions pass a name string; Custom passes ''; no prefill passes undefined → use localStorage
    if (initialCategory != null) return resolveCatId(initialCategory, categories)
    return resolveCatId(localStorage.getItem('heath_ledger_last_category') || '', categories)
  })
  const [note, setNote] = useState(() => isEditing ? editExpense.note : (initialNote || ''))
  const [date, setDate] = useState(() =>
    isEditing ? expenseLocalDate(editExpense) : todayString()
  )

  // Trip association. Defaults to the active trip for the selected date on a
  // normal add, the explicit trip when adding from inside a trip, or the stored
  // trip when editing. `tripTouched` stops the date-follow effect once the user
  // deliberately attaches/detaches so their choice is never overridden.
  const [tripId, setTripId] = useState(() => {
    if (isEditing) return editExpense.tripId ?? null
    if (isExplicitTrip) return initialTripId
    return getActiveTrip(trips, parseInputDate(todayString()))?.id ?? null
  })
  const [tripTouched, setTripTouched] = useState(false)

  // Active trip for whatever date is currently selected.
  const dateActiveTrip = useMemo(
    () => getActiveTrip(trips, parseInputDate(date)),
    [trips, date]
  )

  // On a normal add, keep the association in sync with the selected date until
  // the user takes manual control. Editing and explicit-trip adds opt out.
  const firstRun = useRef(true)
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return }
    if (isEditing || isExplicitTrip || tripTouched) return
    setTripId(dateActiveTrip?.id ?? null)
  }, [dateActiveTrip, isEditing, isExplicitTrip, tripTouched])

  const attachedTrip = (trips ?? []).find(t => t.id === tripId) ?? null

  function handleNoteChange(e) {
    const val = e.target.value
    setNote(val)
    const inferred = inferCategory(val)
    if (inferred && !categoryId) setCategoryId(resolveCatId(inferred, categories))
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (!amount || !categoryId) return
    if (!isEditing) localStorage.setItem('heath_ledger_last_category', categoryId)

    let isoDate
    if (isEditing && date === expenseLocalDate(editExpense)) {
      // Date unchanged — preserve the original timestamp so the card doesn't shift position.
      isoDate = editExpense.date
    } else if (date === todayString()) {
      // Today — use real wall-clock time so multiple same-day expenses sort naturally.
      isoDate = new Date().toISOString()
    } else {
      // Past date → end of day (appears at top of that day, as the last expense).
      // Future date → start of day (appears at top of that day, as the first expense).
      // Build both ends from the same local-midnight date so no UTC shift occurs.
      const expDay   = parseInputDate(date).getTime()
      const todayDay = parseInputDate(todayString()).getTime()
      isoDate = expDay < todayDay
        ? new Date(date + 'T23:59:59').toISOString()
        : new Date(date + 'T00:00:00').toISOString()
    }

    const expense = {
      id: isEditing ? editExpense.id : crypto.randomUUID(),
      amount: parseFloat(amount),
      categoryId,
      note: note.trim(),
      date: isoDate,
    }
    // Preserve any fields the modal doesn't manage (e.g. recurringRuleId) on edit.
    if (isEditing && editExpense.recurringRuleId) expense.recurringRuleId = editExpense.recurringRuleId
    if (isEditing && editExpense.generatedAt) expense.generatedAt = editExpense.generatedAt
    if (tripId) expense.tripId = tripId
    onSave(expense)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 flex items-end z-[60]"
      style={{ background: theme.modalBg }}
      onClick={onClose}
    >
      {/* max-height uses dvh so it shrinks correctly when the mobile keyboard opens */}
      <div
        className="w-full rounded-t-2xl max-w-[480px] mx-auto flex flex-col"
        style={{ background: theme.cardBg, maxHeight: 'min(92dvh, 92vh)' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header is flex-shrink-0 so it always stays visible above the scrollable form */}
        <div className="flex-shrink-0 flex items-center justify-between px-6 pt-5 pb-2">
          <div>
            <h2 className="text-lg font-semibold" style={{ color: theme.text }}>
              {isEditing ? 'Edit Expense' : 'Add Expense'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 flex items-center justify-center rounded-full text-xl leading-none active:scale-90 transition-transform"
            style={{ background: theme.inputBg, color: theme.textMuted }}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {/* Scrollable content so form never clips the close button off-screen */}
        <div className="flex-1 overflow-y-auto px-6 pb-5">
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">

            {/* Amount + Date on same row — date floats to the right of the ₹ input */}
            <div className="flex items-end gap-3 py-1">
              <div className="flex items-center gap-1 flex-1 min-w-0">
                <span className="text-4xl font-bold flex-shrink-0" style={{ color: theme.gradEnd }}>₹</span>
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="0"
                  value={amount}
                  onChange={e => setAmount(e.target.value)}
                  className="text-4xl font-bold outline-none w-full bg-transparent min-w-0"
                  style={{ color: theme.text }}
                  autoFocus
                  required
                  min="0"
                  step="any"
                />
              </div>
              <div className="flex flex-col items-end flex-shrink-0 pb-0.5">
                <p className="text-[10px] uppercase tracking-wide mb-1" style={{ color: theme.textFaint }}>Date</p>
                <div className="relative">
                  <div className="flex items-center gap-1 text-sm select-none" style={{ color: theme.textMuted }}>
                    <span>{fmtDateDisplay(date)}</span>
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                      <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </div>
                  <input
                    type="date"
                    value={date}
                    onChange={e => setDate(e.target.value)}
                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                    style={{ colorScheme: isDark ? 'dark' : 'light' }}
                  />
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs uppercase tracking-wide mb-2" style={{ color: theme.textFaint }}>
                Category
              </p>
              <div className="flex flex-wrap gap-2">
                {categories.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className="px-3 py-2 rounded-full text-sm font-medium border transition-colors active:scale-95 flex items-center gap-1.5"
                    style={
                      categoryId === cat.id
                        ? { background: theme.primary, color: theme.primaryText, borderColor: theme.primary }
                        : { background: theme.surface, color: theme.primary, borderColor: theme.border }
                    }
                  >
                    {getIcon(cat.icon, { size: 14, color: categoryId === cat.id ? theme.primaryText : theme.primary })}
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Trip association — appears when attached to a trip, or when a trip
                is active for the selected date and could be attached. */}
            {attachedTrip ? (
              <div className="flex items-center justify-between gap-2">
                <div
                  className="flex items-center gap-1.5 px-3 py-2 rounded-full min-w-0"
                  style={{ background: theme.primary, color: theme.primaryText }}
                >
                  <MapPin size={13} style={{ flexShrink: 0 }} />
                  <span className="text-sm font-medium truncate" style={{ maxWidth: 200 }}>
                    {attachedTrip.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => { setTripId(null); setTripTouched(true) }}
                    className="flex items-center justify-center active:scale-75 transition-transform flex-shrink-0"
                    style={{ color: theme.primaryText, opacity: 0.8, marginLeft: 2 }}
                    aria-label={`Remove from ${attachedTrip.title}`}
                  >
                    <X size={14} />
                  </button>
                </div>
                <span className="text-xs" style={{ color: theme.textFaint }}>Added to trip</span>
              </div>
            ) : dateActiveTrip ? (
              <button
                type="button"
                onClick={() => { setTripId(dateActiveTrip.id); setTripTouched(true) }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-full text-sm font-medium self-start active:scale-95 transition-transform"
                style={{ border: `1.5px dashed ${theme.border}`, color: theme.textMuted, background: 'transparent' }}
              >
                <MapPin size={13} style={{ flexShrink: 0 }} />
                Add to {dateActiveTrip.title}
              </button>
            ) : null}

            <input
              type="text"
              placeholder="Note (optional)"
              value={note}
              onChange={handleNoteChange}
              className="border-b outline-none py-2 text-base bg-transparent"
              style={{ borderColor: theme.border, color: theme.text }}
            />

            <button
              type="submit"
              disabled={!amount || !categoryId}
              className="py-3.5 rounded-xl text-base font-semibold disabled:opacity-30 active:scale-95 transition-transform"
              style={{ background: `linear-gradient(135deg, ${theme.primary}, ${theme.secondary})`, color: theme.primaryText }}
            >
              {isEditing ? 'Update Expense' : 'Save Expense'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
