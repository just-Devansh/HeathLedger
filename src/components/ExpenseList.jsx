import { useMemo, useState } from 'react'
import { MoreVertical, Pencil, Trash2, Check, X, Repeat } from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import { getIcon } from '../utils/icons'
import { dayMonthLabel } from '../utils/dateFormat'
import { useLongPress } from '../hooks/useLongPress'

function getDayLabel(isoDate) {
  const d = new Date(isoDate)
  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterdayStart = new Date(todayStart)
  yesterdayStart.setDate(todayStart.getDate() - 1)
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate())

  if (dayStart.getTime() === todayStart.getTime()) return 'Today'
  if (dayStart.getTime() === yesterdayStart.getTime()) return 'Yesterday'
  return dayMonthLabel(d)
}

function formatAmount(n) {
  return n.toLocaleString('en-IN')
}

function groupByDate(expenses) {
  const sorted = [...expenses].sort((a, b) => new Date(b.date) - new Date(a.date))
  const groups = []
  let lastKey = null
  for (const exp of sorted) {
    const d = new Date(exp.date)
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
    if (key !== lastKey) {
      groups.push({ key, label: getDayLabel(exp.date), items: [exp], total: exp.amount })
      lastKey = key
    } else {
      const g = groups[groups.length - 1]
      g.items.push(exp)
      g.total += exp.amount
    }
  }
  return groups
}

export default function ExpenseList({ expenses, categories, onEdit, onDelete, onLongPress, showDayTotals = false }) {
  const { theme } = useTheme()
  const idToCategory = Object.fromEntries((categories ?? []).map(c => [c.id, c]))
  const groups = useMemo(() => groupByDate(expenses), [expenses])
  const tabTotal = useMemo(() => expenses.reduce((sum, e) => sum + e.amount, 0), [expenses])
  const [openMenuId, setOpenMenuId] = useState(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const lp = useLongPress()

  function handleConfirmDelete(id) {
    onDelete(id)
    setConfirmDeleteId(null)
  }

  function closeAll() {
    setOpenMenuId(null)
    setConfirmDeleteId(null)
  }

  if (expenses.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-32 empty-state-in" style={{ pointerEvents: 'none' }}>
        <p
          className="font-devanagari font-black"
          style={{
            color: theme.textFaint,
            fontSize: '4rem',
            lineHeight: 1,
            letterSpacing: '0.01em',
          }}
        >
          शून्य
        </p>
        <p
          className="mt-3 text-xs tracking-[0.22em] uppercase"
          style={{ color: theme.textFaint, opacity: 0.45 }}
        >
          zero
        </p>
      </div>
    )
  }

  const hasOverlay = openMenuId !== null || confirmDeleteId !== null

  return (
    <div className="flex flex-col">

      {hasOverlay && (
        <div className="fixed inset-0" style={{ zIndex: 10 }} onClick={closeAll} />
      )}

      {groups.map((group, groupIdx) => (
        <div key={group.key}>
          {groupIdx > 0 && (
            <div style={{ height: '1px', background: theme.border, margin: '12px 0' }} />
          )}
          <div
            className="flex items-center justify-between gap-3"
            style={{ margin: '16px 8px 8px' }}
          >
            <p className="text-xs font-medium flex-shrink-0" style={{ color: theme.textMuted }}>
              {group.label}
            </p>
            <div className="flex items-center gap-2.5 min-w-0">
              {/* Per-day total (Week/Month only) — subtle, lets you spot expensive days */}
              {showDayTotals && (
                <p
                  className="text-[13px] font-semibold tabular-nums truncate"
                  style={{ color: theme.textMuted, letterSpacing: '-0.01em', opacity: 0.85 }}
                >
                  ₹{formatAmount(group.total)}
                </p>
              )}
              {/* Aggregate for the whole tab (Today/Week/Month) — pinned to the first heading */}
              {groupIdx === 0 && (
                <p
                  className="text-[15px] font-bold tabular-nums flex-shrink-0"
                  style={{
                    color: theme.gradEnd,
                    letterSpacing: '-0.02em',
                    border: `1.5px solid ${theme.gradEnd}`,
                    borderRadius: 'var(--r-element)',
                    padding: '2px 10px',
                    marginRight: '-8px',
                  }}
                >
                  ₹{formatAmount(tabTotal)}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {group.items.map(exp => {
              const isMenuOpen = openMenuId === exp.id
              const isConfirming = confirmDeleteId === exp.id
              return (
                <div
                  key={exp.id}
                  className="flex items-center justify-between p-4 rounded-2xl no-long-press-select"
                  style={{
                    background: theme.cardBg,
                    boxShadow: `0 2px 12px rgba(${theme.shadowRgb},0.10)`,
                    position: 'relative',
                    zIndex: isMenuOpen || isConfirming ? 11 : 'auto',
                  }}
                  onPointerDown={lp.start(() => onLongPress?.(exp))}
                  onPointerUp={lp.cancel}
                  onPointerLeave={lp.cancel}
                  onPointerCancel={lp.cancel}
                  onPointerMove={lp.move}
                  onContextMenu={e => e.preventDefault()}
                >
                  {/* Left: icon + category name + note */}
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-10 h-10 flex items-center justify-center rounded-xl flex-shrink-0"
                      style={{ background: theme.surface }}
                    >
                      {getIcon(idToCategory[exp.categoryId]?.icon ?? 'box', { size: 18, color: theme.primary })}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <p className="font-semibold text-sm truncate" style={{ color: theme.heading }}>
                          {idToCategory[exp.categoryId]?.name ?? exp.category ?? 'Unknown'}
                        </p>
                        {exp.recurringRuleId && (
                          <Repeat size={11} style={{ color: theme.textFaint, flexShrink: 0, opacity: 0.7 }} />
                        )}
                      </div>
                      {exp.note && (
                        <p className="text-xs mt-0.5 truncate" style={{ color: theme.textMuted }}>{exp.note}</p>
                      )}
                    </div>
                  </div>

                  {/* Right: amount + three-dots or confirmation */}
                  <div className="flex items-center gap-2 flex-shrink-0 ml-3">
                    <p className="text-base font-bold" style={{ color: theme.primary }}>
                      ₹{formatAmount(exp.amount)}
                    </p>

                    {isConfirming ? (
                      <div className="confirm-popup flex gap-1.5">
                        <button
                          onClick={() => handleConfirmDelete(exp.id)}
                          className="action-btn w-8 h-8 flex items-center justify-center rounded-xl"
                          style={{ background: '#22c55e', color: '#ffffff' }}
                          aria-label="Confirm delete"
                        >
                          <Check size={16} />
                        </button>
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          className="action-btn w-8 h-8 flex items-center justify-center rounded-xl"
                          style={{ background: '#ef4444', color: '#ffffff' }}
                          aria-label="Cancel delete"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ) : (
                      <div style={{ position: 'relative' }}>
                        <button
                          onClick={() => setOpenMenuId(isMenuOpen ? null : exp.id)}
                          className="dots-btn w-8 h-8 flex items-center justify-center rounded-xl"
                          style={{
                            color: theme.textMuted,
                            background: isMenuOpen ? theme.inputBg : 'transparent',
                          }}
                          aria-label="More options"
                        >
                          <MoreVertical size={18} />
                        </button>

                        {isMenuOpen && (
                          <div
                            className="absolute right-0 rounded-2xl overflow-hidden"
                            style={{
                              top: 'calc(100% + 6px)',
                              background: theme.cardBg,
                              boxShadow: `0 4px 24px rgba(0,0,0,0.2), 0 0 0 1px ${theme.border}`,
                              zIndex: 20,
                              minWidth: '130px',
                            }}
                          >
                            <button
                              onClick={() => { onEdit(exp); setOpenMenuId(null) }}
                              className="expense-menu-item w-full flex items-center gap-2.5 px-4 py-3 text-sm font-medium"
                              style={{ color: theme.text }}
                            >
                              <Pencil size={15} /> Edit
                            </button>
                            <div style={{ height: '1px', background: theme.border }} />
                            <button
                              onClick={() => { setConfirmDeleteId(exp.id); setOpenMenuId(null) }}
                              className="expense-menu-item danger w-full flex items-center gap-2.5 px-4 py-3 text-sm font-medium"
                              style={{ color: theme.dangerColor }}
                            >
                              <Trash2 size={15} /> Delete
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
