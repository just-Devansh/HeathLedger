import { useMemo, useEffect, useState } from 'react'
import { ArrowLeft, TrendingUp, TrendingDown } from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import { monthYearLabel, dayMonthLabel, monthNameShort } from '../utils/dateFormat'
import { expensesForMonth } from '../utils/summary'

const MAX_BAR_H = 96

// ── Category exclusion (rename-safe) ────────────────────────────────────────
// We never match on hardcoded display names inside the expense records. Instead
// we resolve the *current* category list to stable UUIDs by keyword, then filter
// expenses by `categoryId`. Because historical expenses keep their id, renaming
// a category (e.g. "Rent/Fixed" → "Rent / ⚡") never breaks these calculations.
// Legacy entries that only carry a `category` string (no resolvable id) fall back
// to name matching — the only case where a string is consulted.
const RENT_KEYWORDS    = ['rent', 'fixed', '⚡', 'electric', 'utilit']
const MEDICAL_KEYWORDS  = ['medical', 'medicine', 'pharmacy', 'health', 'doctor', 'hospital', 'clinic']
const SUBS_KEYWORDS     = ['subscription']
const TRAVEL_KEYWORDS   = ['travel']
const EVERYDAY_EXCLUDE_KEYWORDS = [
  ...RENT_KEYWORDS, ...MEDICAL_KEYWORDS, ...SUBS_KEYWORDS, ...TRAVEL_KEYWORDS,
]

function idsMatching(categories, keywords) {
  const set = new Set()
  for (const c of categories ?? []) {
    const name = (c.name ?? '').toLowerCase()
    if (keywords.some(k => name.includes(k))) set.add(c.id)
  }
  return set
}

// Returns a predicate: true if the expense belongs to one of the excluded
// categories. Uses the resolved id-set first; only orphaned/legacy entries
// (no categoryId, or an id pointing at a deleted category) consult the name.
function makeExcluder(excludeIds, keywords, catById) {
  return (e) => {
    if (e.categoryId && catById[e.categoryId]) return excludeIds.has(e.categoryId)
    const name = (e.category ?? '').toLowerCase()
    return keywords.some(k => name.includes(k))
  }
}

function formatAmount(n) {
  return Math.round(n).toLocaleString('en-IN')
}

function barLabel(n) {
  if (n >= 100000) return `${(n / 100000).toFixed(1)}L`
  if (n >= 1000) return `${Math.round(n / 1000)}k`
  return n > 0 ? `${Math.round(n)}` : ''
}

function getWeeklyData(monthExpenses, year, month) {
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const weeks = []
  for (let start = 1; start <= daysInMonth; start += 7) {
    const end = Math.min(start + 6, daysInMonth)
    const total = monthExpenses
      .filter(e => { const d = new Date(e.date).getDate(); return d >= start && d <= end })
      .reduce((s, e) => s + e.amount, 0)
    weeks.push({ label: `W${weeks.length + 1}`, total })
  }
  return weeks
}

function getWeekendData(monthExpenses, year, month) {
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const weekends = []
  let sat = null

  for (let d = 1; d <= daysInMonth; d++) {
    const dayOfWeek = new Date(year, month, d).getDay()
    if (dayOfWeek === 6) {
      sat = d
    } else if (dayOfWeek === 0) {
      if (sat !== null) { weekends.push([sat, d]); sat = null }
      else weekends.push([d])
    }
  }
  if (sat !== null) weekends.push([sat])

  return weekends.map((days, i) => {
    const total = monthExpenses
      .filter(e => days.includes(new Date(e.date).getDate()))
      .reduce((s, e) => s + e.amount, 0)
    return { label: `WE${i + 1}`, days, total }
  })
}

// ── Vertical bar chart ──────────────────────────────────────────────────────
// Default: every bar is the same solid primary accent — no fading of lower bars.
// `selectable`  → tapping a bar switches it to a contrasting accent shade (+ ring
//                 + lift + haptic). Purely visual feedback; navigates nowhere.
// `borderHighest` → the highest bar gets a subtle inset accent border (no colour
//                 change), used for the weekend chart.
function BarChart({
  items, maxVal, theme, animated, delayBase,
  selectable = false, selectedIndex = null, onSelect, borderHighest = false,
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: `${MAX_BAR_H + 44}px` }}>
      {items.map((item, i) => {
        const pct = maxVal > 0 ? item.total / maxVal : 0
        const barH = animated ? Math.max(pct * MAX_BAR_H, item.total > 0 ? 6 : 0) : 0
        const isSelected = selectable && selectedIndex === i
        const isHighest = borderHighest && item.total > 0 && item.total === maxVal
        return (
          <div
            key={i}
            onClick={selectable && item.total > 0 ? () => onSelect?.(i) : undefined}
            role={selectable && item.total > 0 ? 'button' : undefined}
            aria-pressed={selectable ? isSelected : undefined}
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '5px',
              height: '100%',
              justifyContent: 'flex-end',
              cursor: selectable && item.total > 0 ? 'pointer' : 'default',
              WebkitTapHighlightColor: 'transparent',
            }}
          >
            <p
              style={{
                fontSize: '10px',
                fontWeight: 700,
                color: isSelected ? theme.primary : theme.textMuted,
                height: '14px',
                lineHeight: '14px',
                opacity: animated ? 1 : 0,
                transition: `opacity 0.3s ease ${delayBase + i * 80 + 200}ms`,
                textAlign: 'center',
                whiteSpace: 'nowrap',
                letterSpacing: '-0.01em',
              }}
            >
              {item.total > 0 ? `₹${barLabel(item.total)}` : ''}
            </p>
            <div
              style={{
                width: '100%',
                height: `${barH}px`,
                background: isSelected
                  ? `linear-gradient(0deg, ${theme.accent}, ${theme.gradEnd})`
                  : theme.primary,
                borderRadius: '6px 6px 3px 3px',
                boxShadow: isSelected
                  ? `0 0 0 2.5px ${theme.secondary}, 0 8px 18px rgba(${theme.shadowRgb}, 0.4)`
                  : isHighest
                    ? `inset 0 0 0 1.5px ${theme.accent}`
                    : 'none',
                transform: isSelected ? 'scaleY(1.04)' : 'scaleY(1)',
                transformOrigin: 'bottom',
                transition: `height 0.55s cubic-bezier(0.34, 1.15, 0.64, 1) ${delayBase + i * 80}ms, transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease`,
                flexShrink: 0,
              }}
            />
            <p
              style={{
                fontSize: '11px',
                fontWeight: 600,
                color: isSelected ? theme.primary : theme.textMuted,
                lineHeight: '16px',
                flexShrink: 0,
              }}
            >
              {item.label}
            </p>
          </div>
        )
      })}
    </div>
  )
}

export default function InsightsScreen({ expenses, categories, onClose, year: yearProp, month: monthProp }) {
  const { theme, isDark } = useTheme()
  const [animated, setAnimated] = useState(false)
  const [selectedWeek, setSelectedWeek] = useState(null)

  useEffect(() => {
    const t = setTimeout(() => setAnimated(true), 80)
    return () => clearTimeout(t)
  }, [])

  const now = new Date()
  const year  = yearProp  ?? now.getFullYear()
  const month = monthProp ?? now.getMonth()

  const data = useMemo(() => {
    const catById = Object.fromEntries((categories ?? []).map(c => [c.id, c]))

    const rentIds = idsMatching(categories, RENT_KEYWORDS)
    const everydayExcludeIds = idsMatching(categories, EVERYDAY_EXCLUDE_KEYWORDS)
    const isRent = makeExcluder(rentIds, RENT_KEYWORDS, catById)
    const isEverydayExcluded = makeExcluder(everydayExcludeIds, EVERYDAY_EXCLUDE_KEYWORDS, catById)

    const monthExpenses = expensesForMonth(expenses, year, month)

    // Base sets per the spec:
    //   rentExcluded  → weekly chart, weekend chart, biggest days (exclude Rent/⚡)
    //   everyday      → average daily + consistency (also exclude Medical, Subs, Travel)
    const rentExcluded = monthExpenses.filter(e => !isRent(e))
    const everyday = monthExpenses.filter(e => !isEverydayExcluded(e))

    const rentExcludedTotal = rentExcluded.reduce((s, e) => s + e.amount, 0)
    const everydayTotal = everyday.reduce((s, e) => s + e.amount, 0)

    // 1 — Week by week
    const weeklyData = getWeeklyData(rentExcluded, year, month)

    // 2 — Weekends
    const weekendData = getWeekendData(rentExcluded, year, month)
    const weekendTotal = weekendData.reduce((s, w) => s + w.total, 0)
    const weekendPct = rentExcludedTotal > 0 ? (weekendTotal / rentExcludedTotal) * 100 : 0

    // 3 — Average daily (everyday eligible)
    const isCurrentRealMonth = now.getMonth() === month && now.getFullYear() === year
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const applicableDays = isCurrentRealMonth ? now.getDate() : daysInMonth
    const avgDailySpend = applicableDays > 0 ? everydayTotal / applicableDays : 0
    const hasEligible = everyday.length > 0

    // 4 — Biggest days (rent excluded only)
    const byDay = {}
    for (const e of rentExcluded) {
      const key = new Date(e.date).toDateString()
      byDay[key] = (byDay[key] || 0) + e.amount
    }
    const biggestDays = Object.entries(byDay)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([ds, total]) => ({ date: new Date(ds), total }))

    // 5 — Monthly comparison (gross totals across every month that has data)
    const monthTotals = {}
    for (const e of expenses ?? []) {
      const d = new Date(e.date)
      const idx = d.getFullYear() * 12 + d.getMonth()
      monthTotals[idx] = (monthTotals[idx] || 0) + e.amount
    }
    const monthsByIdx = Object.fromEntries(
      Object.entries(monthTotals).map(([idx, total]) => {
        const n = Number(idx)
        return [n, { idx: n, year: Math.floor(n / 12), month: n % 12, total }]
      })
    )
    const months = Object.values(monthsByIdx).sort((a, b) => a.idx - b.idx)

    const selIdx = year * 12 + month
    const sel = monthsByIdx[selIdx]
    const selPrev = monthsByIdx[selIdx - 1]  // immediately preceding CALENDAR month
    let selDelta = null
    if (sel && selPrev) {
      const diff = sel.total - selPrev.total
      selDelta = {
        diff,
        pct: selPrev.total > 0 ? (diff / selPrev.total) * 100 : null,
        up: diff >= 0,
        curLabel: monthNameShort(new Date(sel.year, sel.month, 1)),
        prevLabel: monthNameShort(new Date(selPrev.year, selPrev.month, 1)),
        soFar: isCurrentRealMonth,
      }
    }

    // 6 — Category spending shifts (current vs immediately preceding calendar month, by id)
    const prevMonthDate = new Date(year, month - 1, 1)
    const prevMonthExpenses = expensesForMonth(expenses, prevMonthDate.getFullYear(), prevMonthDate.getMonth())

    const sumByCat = (list) => {
      const m = {}
      for (const e of list) {
        const key = e.categoryId ?? e.category ?? 'unknown'
        m[key] = (m[key] || 0) + e.amount
      }
      return m
    }
    const currByCat = sumByCat(monthExpenses)
    const prevByCat = sumByCat(prevMonthExpenses)

    let categoryShifts = []
    const hasPrevMonthData = prevMonthExpenses.length > 0
    if (hasPrevMonthData) {
      const keys = new Set([...Object.keys(currByCat), ...Object.keys(prevByCat)])
      const rows = []
      for (const key of keys) {
        const curr = currByCat[key] || 0
        const prev = prevByCat[key] || 0
        const change = curr - prev
        if (Math.abs(change) < 150) continue           // drop trivial wobble
        const name = catById[key]?.name ?? (typeof key === 'string' ? key : 'Unknown')
        let pct = null
        let tag = null
        if (prev === 0 && curr > 0) tag = 'New'
        else if (curr === 0 && prev > 0) tag = 'Stopped'
        else pct = (change / prev) * 100
        rows.push({ name, curr, prev, change, up: change > 0, pct, tag })
      }
      categoryShifts = rows
        .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
        .slice(0, 4)
    }

    // 7 — Spending consistency (everyday eligible, over active days)
    const everydayByDay = {}
    for (const e of everyday) {
      const key = new Date(e.date).toDateString()
      everydayByDay[key] = (everydayByDay[key] || 0) + e.amount
    }
    const dailyValues = Object.values(everydayByDay)
    let consistency = null
    if (dailyValues.length >= 4) {
      const mean = dailyValues.reduce((s, v) => s + v, 0) / dailyValues.length
      if (mean > 0) {
        const variance = dailyValues.reduce((s, v) => s + (v - mean) ** 2, 0) / dailyValues.length
        const cv = Math.sqrt(variance) / mean
        let verdict
        if (cv < 0.45) verdict = 'Your spending has been fairly consistent.'
        else if (cv < 0.85) verdict = 'Your daily spending has varied quite a bit.'
        else verdict = 'Your spending has been particularly unpredictable this month.'
        consistency = { cv, verdict, nDays: dailyValues.length, meter: Math.min(cv / 1.3, 1) }
      }
    }

    return {
      weeklyData,
      rentExcludedTotal,
      weekendData,
      weekendTotal,
      weekendPct,
      avgDailySpend,
      hasEligible,
      biggestDays,
      months,
      monthsByIdx,
      selDelta,
      categoryShifts,
      hasPrevMonthData,
      consistency,
    }
  }, [expenses, categories, year, month]) // eslint-disable-line react-hooks/exhaustive-deps

  const maxWeekly  = Math.max(...data.weeklyData.map(w => w.total), 1)
  const maxWeekend = Math.max(...data.weekendData.map(w => w.total), 1)
  const maxDay     = data.biggestDays.length > 0 ? data.biggestDays[0].total : 1
  const maxMonth   = Math.max(...data.months.map(m => m.total), 1)
  const barBg = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)'

  function handleWeekTap(i) {
    setSelectedWeek(prev => (prev === i ? null : i))
    try { navigator.vibrate?.(10) } catch { /* no-op */ }
  }

  const card = {
    background: theme.cardBg,
    borderRadius: 'var(--r-card)',
    border: `1px solid rgba(${theme.shadowRgb}, 0.10)`,
    boxShadow: `0 2px 16px rgba(${theme.shadowRgb}, 0.07)`,
  }

  const Overline = ({ children }) => (
    <p className="text-xs font-semibold uppercase mb-1" style={{ color: theme.accent, letterSpacing: '0.11em' }}>
      {children}
    </p>
  )
  const Title = ({ children }) => (
    <p className="text-base font-bold mb-3" style={{ color: theme.heading, letterSpacing: '-0.02em' }}>
      {children}
    </p>
  )

  return (
    <div
      className="fixed inset-0 overflow-y-auto insights-enter"
      style={{ background: theme.pageBg, zIndex: 60 }}
    >
      <div className="max-w-[480px] mx-auto px-4 pb-16">

        {/* Header */}
        <div className="pt-8 pb-6 flex items-start gap-4">
          <button
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-full active:scale-90 transition-transform mt-1 flex-shrink-0"
            style={{ background: theme.surface, color: theme.heading }}
            aria-label="Back"
          >
            <ArrowLeft size={18} strokeWidth={2.5} />
          </button>
          <div>
            <p className="text-xs font-semibold uppercase" style={{ color: theme.accent, letterSpacing: '0.13em' }}>
              Heath Ledger ✦
            </p>
            <h1
              className="font-display mt-1.5"
              style={{ color: theme.heading, fontSize: '2.2rem', fontWeight: 800, lineHeight: 1.0, letterSpacing: '-0.035em' }}
            >
              Your Month
            </h1>
            <p className="text-sm font-medium mt-1" style={{ color: theme.textMuted }}>
              {monthYearLabel(new Date(year, month, 1))}
            </p>
          </div>
        </div>

        {/* ── 1 · Week by Week ──────────────────────────────────────────────── */}
        <div className="mb-5">
          <Overline>Spending Rhythm</Overline>
          <Title>Week by Week</Title>
          <div className="p-5" style={card}>
            {data.rentExcludedTotal === 0 ? (
              <p className="text-sm text-center py-6" style={{ color: theme.textFaint }}>
                No spending logged yet.
              </p>
            ) : (
              <BarChart
                items={data.weeklyData}
                maxVal={maxWeekly}
                theme={theme}
                animated={animated}
                delayBase={0}
                selectable
                selectedIndex={selectedWeek}
                onSelect={handleWeekTap}
              />
            )}
          </div>
        </div>

        {/* ── 2 · Weekends ──────────────────────────────────────────────────── */}
        <div className="mb-5">
          <Overline>Weekend Spending</Overline>
          <Title>Weekends</Title>

          <div className="p-5 mb-3" style={card}>
            {data.weekendData.length === 0 || data.weekendTotal === 0 ? (
              <p className="text-sm text-center py-6" style={{ color: theme.textFaint }}>
                No weekend spending this month.
              </p>
            ) : (
              <BarChart
                items={data.weekendData}
                maxVal={maxWeekend}
                theme={theme}
                animated={animated}
                delayBase={100}
                borderHighest
              />
            )}
          </div>

          {data.weekendTotal > 0 && (
            <>
              <div className="flex gap-3 mb-3">
                <div className="flex-1 p-4" style={card}>
                  <p className="text-xs font-medium mb-1.5" style={{ color: theme.textFaint }}>Weekend total</p>
                  <p className="font-numeric font-bold" style={{ color: theme.heading, fontSize: '1.4rem', letterSpacing: '-0.03em', lineHeight: 1 }}>
                    ₹{formatAmount(data.weekendTotal)}
                  </p>
                </div>
                <div className="flex-1 p-4" style={card}>
                  <p className="text-xs font-medium mb-1.5" style={{ color: theme.textFaint }}>Of total spend</p>
                  <p className="font-numeric font-bold" style={{ color: theme.primary, fontSize: '1.9rem', letterSpacing: '-0.04em', lineHeight: 1 }}>
                    {Math.round(data.weekendPct)}%
                  </p>
                </div>
              </div>
              <p className="text-xs font-medium text-center px-2" style={{ color: theme.textMuted }}>
                {data.weekendPct >= 40
                  ? `You spent ${Math.round(data.weekendPct)}% of your money on weekends.`
                  : data.weekendPct >= 20
                    ? `${Math.round(data.weekendPct)}% of your spending happened on weekends.`
                    : `Weekends made up ${Math.round(data.weekendPct)}% of this month's total.`}
              </p>
            </>
          )}
        </div>

        {/* ── 3 · Average Daily Spend ───────────────────────────────────────── */}
        <div className="mb-5">
          <Overline>Daily Average</Overline>
          <Title>What Each Day Cost</Title>
          <div className="p-5" style={card}>
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="font-numeric font-bold" style={{ color: theme.heading, fontSize: '2.6rem', letterSpacing: '-0.04em', lineHeight: 1 }}>
                  ₹{formatAmount(data.avgDailySpend)}
                </p>
                <p className="text-xs mt-2" style={{ color: theme.textFaint }}>
                  {data.hasEligible ? 'per day, this month' : 'no everyday spending yet'}
                </p>
              </div>
              <p className="text-xs text-right leading-relaxed flex-shrink-0" style={{ color: theme.textFaint, maxWidth: '120px' }}>
                rent, medical, subscriptions & travel excluded
              </p>
            </div>
          </div>
        </div>

        {/* ── 4 · Spending Consistency ──────────────────────────────────────── */}
        <div className="mb-5">
          <Overline>Everyday Steadiness</Overline>
          <Title>Spending Consistency</Title>
          <div className="p-5" style={card}>
            {!data.consistency ? (
              <p className="text-sm text-center py-4" style={{ color: theme.textFaint }}>
                Not enough everyday spending yet to gauge consistency.
              </p>
            ) : (
              <>
                <p className="text-sm font-semibold mb-1" style={{ color: theme.heading, lineHeight: 1.45 }}>
                  {data.consistency.verdict}
                </p>
                <p className="text-xs mb-4" style={{ color: theme.textFaint }}>
                  Based on {data.consistency.nDays} days of everyday spending.
                </p>
                <div className="rounded-full overflow-hidden" style={{ height: '8px', background: barBg }}>
                  <div
                    style={{
                      height: '100%',
                      width: animated ? `${Math.max(data.consistency.meter * 100, 4)}%` : '0%',
                      background: `linear-gradient(90deg, ${theme.primary}, ${theme.gradEnd})`,
                      borderRadius: '9999px',
                      transition: 'width 0.7s cubic-bezier(0.34, 1.15, 0.64, 1) 300ms',
                    }}
                  />
                </div>
                <div className="flex justify-between mt-1.5">
                  <span className="text-[10px] font-medium uppercase" style={{ color: theme.textFaint, letterSpacing: '0.08em' }}>Steady</span>
                  <span className="text-[10px] font-medium uppercase" style={{ color: theme.textFaint, letterSpacing: '0.08em' }}>Unpredictable</span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* ── 5 · Biggest Spending Days ─────────────────────────────────────── */}
        {data.biggestDays.length > 0 && (
          <div className="mb-5">
            <Overline>Biggest Days</Overline>
            <Title>Where the Month Peaked</Title>
            <div className="p-5" style={card}>
              {data.biggestDays.map(({ date, total }, i) => (
                <div key={i}>
                  {i > 0 && <div className="my-3.5" style={{ height: '1px', background: theme.border }} />}
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold text-center" style={{ color: theme.textFaint, width: '14px' }}>{i + 1}</span>
                      <span className="text-sm font-semibold" style={{ color: theme.heading }}>{dayMonthLabel(date)}</span>
                    </div>
                    <span className="text-sm font-bold font-numeric" style={{ color: theme.primary, letterSpacing: '-0.02em' }}>
                      ₹{formatAmount(total)}
                    </span>
                  </div>
                  <div className="h-1 rounded-full overflow-hidden" style={{ background: barBg, marginLeft: '26px' }}>
                    <div
                      style={{
                        height: '100%',
                        width: animated ? `${(total / maxDay) * 100}%` : '0%',
                        background: `linear-gradient(90deg, ${theme.primary}, ${theme.gradEnd})`,
                        borderRadius: '9999px',
                        transition: `width 0.6s cubic-bezier(0.34, 1.15, 0.64, 1) ${i * 100 + 400}ms`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── 6 · Monthly Comparison ────────────────────────────────────────── */}
        <div className="mb-5">
          <Overline>Month Over Month</Overline>
          <Title>Monthly Comparison</Title>
          <div className="p-5" style={card}>
            {data.months.length < 2 ? (
              <p className="text-sm text-center py-4" style={{ color: theme.textFaint }}>
                Keep logging across months to compare spending.
              </p>
            ) : (
              <>
                {data.selDelta && (
                  <div className="flex items-center justify-between pb-4 mb-4" style={{ borderBottom: `1px solid ${theme.border}` }}>
                    <div>
                      <p className="text-xs font-medium" style={{ color: theme.textFaint }}>
                        {data.selDelta.curLabel} vs {data.selDelta.prevLabel}
                      </p>
                      <p className="text-sm font-semibold mt-0.5" style={{ color: theme.heading }}>
                        {data.selDelta.diff === 0
                          ? 'No change'
                          : `₹${formatAmount(Math.abs(data.selDelta.diff))} ${data.selDelta.up ? 'more' : 'less'}${data.selDelta.soFar ? ' so far' : ''}`}
                      </p>
                    </div>
                    <div
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full"
                      style={{ background: theme.surface, color: theme.primary }}
                    >
                      {data.selDelta.up ? <TrendingUp size={14} strokeWidth={2.5} /> : <TrendingDown size={14} strokeWidth={2.5} />}
                      <span className="text-xs font-bold font-numeric">
                        {data.selDelta.pct === null ? '—' : `${Math.abs(Math.round(data.selDelta.pct))}%`}
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-2.5">
                  {data.months.map((m, i) => {
                    const prev = data.monthsByIdx[m.idx - 1]
                    const isSel = m.idx === year * 12 + month
                    return (
                      <div key={m.idx} className="flex items-center gap-2.5">
                        <span
                          className="text-xs font-semibold flex-shrink-0"
                          style={{ color: isSel ? theme.primary : theme.textMuted, width: '30px' }}
                        >
                          {monthNameShort(new Date(m.year, m.month, 1))}
                        </span>
                        <div className="flex-1 h-2.5 rounded-full overflow-hidden" style={{ background: barBg }}>
                          <div
                            style={{
                              height: '100%',
                              width: animated ? `${(m.total / maxMonth) * 100}%` : '0%',
                              background: isSel
                                ? `linear-gradient(90deg, ${theme.accent}, ${theme.gradEnd})`
                                : theme.primary,
                              boxShadow: isSel ? `inset 0 0 0 1px ${theme.secondary}` : 'none',
                              borderRadius: '9999px',
                              transition: `width 0.6s cubic-bezier(0.34, 1.15, 0.64, 1) ${i * 70 + 200}ms`,
                            }}
                          />
                        </div>
                        <span className="text-xs font-bold font-numeric text-right flex-shrink-0" style={{ color: theme.heading, width: '58px' }}>
                          ₹{formatAmount(m.total)}
                        </span>
                        <span className="flex items-center justify-end flex-shrink-0" style={{ width: '20px' }}>
                          {prev && prev.total !== m.total && (
                            prev.total > m.total
                              ? <TrendingDown size={13} strokeWidth={2.5} style={{ color: theme.textFaint }} />
                              : <TrendingUp size={13} strokeWidth={2.5} style={{ color: theme.primary }} />
                          )}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        {/* ── 7 · Category Spending Shifts ──────────────────────────────────── */}
        <div className="mb-2">
          <Overline>Shifting Habits</Overline>
          <Title>Category Spending Shifts</Title>
          <div className="p-5" style={card}>
            {!data.hasPrevMonthData ? (
              <p className="text-sm text-center py-4" style={{ color: theme.textFaint }}>
                No preceding month to compare against yet.
              </p>
            ) : data.categoryShifts.length === 0 ? (
              <p className="text-sm text-center py-4" style={{ color: theme.textFaint }}>
                Your category spending held steady versus last month.
              </p>
            ) : (
              data.categoryShifts.map((s, i) => (
                <div key={i}>
                  {i > 0 && <div className="my-3.5" style={{ height: '1px', background: theme.border }} />}
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-semibold" style={{ color: theme.heading }}>{s.name}</span>
                    <div
                      className="flex items-center gap-1 px-2 py-0.5 rounded-full"
                      style={{ background: theme.surface, color: s.up ? theme.primary : theme.textMuted }}
                    >
                      {s.up ? <TrendingUp size={12} strokeWidth={2.5} /> : <TrendingDown size={12} strokeWidth={2.5} />}
                      <span className="text-[11px] font-bold font-numeric">
                        {s.tag ? s.tag : `${Math.abs(Math.round(s.pct))}%`}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs font-numeric" style={{ color: theme.textFaint }}>
                    ₹{formatAmount(s.prev)} <span style={{ color: theme.textFaint }}>→</span> ₹{formatAmount(s.curr)}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

      </div>
    </div>
  )
}
