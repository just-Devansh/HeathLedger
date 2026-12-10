import { useMemo, useState } from 'react'
import { Wallet, ImageDown } from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import { getIcon } from '../utils/icons'
import { computeBreakdown, pickSecondaryHighlight } from '../utils/summary'

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function formatAmount(n) {
  return n.toLocaleString('en-IN')
}

// The default screen when a month is opened in History. Mirrors the Summary
// page's visual language (hero total card + category breakdown) but for one
// specific historical month. All numbers come from the real stored expenses of
// that month — passed in already filtered — so they reconcile with the total.
export default function MonthlySnapshot({ monthExpenses, categories, year, month, onCategoryClick }) {
  const { theme, isDark, paletteId } = useTheme()
  const [generating, setGenerating] = useState(false)

  const { total, breakdown, secondary } = useMemo(() => {
    const { total, breakdown } = computeBreakdown(monthExpenses, categories)
    const secondary = pickSecondaryHighlight(monthExpenses, categories)
    return { total, breakdown, secondary }
  }, [monthExpenses, categories])

  async function handleDownload() {
    setGenerating(true)
    try {
      const { generateMonthlyImage } = await import('../utils/generateImage')
      await generateMonthlyImage({
        expenses: monthExpenses,
        categories,
        theme,
        isDark,
        paletteActive: !!paletteId,
        monthDate: new Date(year, month, 1),
      })
    } finally {
      setGenerating(false)
    }
  }

  const twoCol = breakdown.length > 5
  const barBg  = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)'

  return (
    <div>
      {/* Hero total card — same treatment as the live Summary card */}
      <div
        className="rounded-2xl p-6 mb-4 text-center"
        style={{ background: theme.gradientBg, boxShadow: theme.heroShadow }}
      >
        <p
          className="text-xs font-semibold uppercase mb-2"
          style={{ color: theme.mutedText, letterSpacing: '0.12em' }}
        >
          {MONTHS[month]} {year} total
        </p>
        <p className="font-numeric" style={{ color: '#ffffff', fontSize: '2.75rem', fontWeight: 700, lineHeight: 1 }}>
          ₹{formatAmount(total)}
        </p>
        {secondary ? (
          <p className="text-xs mt-2.5 font-medium" style={{ color: theme.mutedText, letterSpacing: '0.01em' }}>
            Top spend: {secondary.name} — ₹{formatAmount(secondary.amount)}
          </p>
        ) : (
          <p className="text-xs mt-2.5" style={{ color: theme.mutedText }}>
            {breakdown.length} {breakdown.length === 1 ? 'category' : 'categories'}
          </p>
        )}
      </div>

      {/* Download as image — the historical month, not the current one */}
      <button
        onClick={handleDownload}
        disabled={generating || total === 0}
        className="w-full flex items-center justify-center gap-2 py-3.5 mb-5 text-sm font-semibold active:scale-[0.98] transition-transform disabled:opacity-40"
        style={{
          borderRadius: 'var(--r-card)',
          background: theme.surface,
          color: theme.primary,
          border: `1px solid ${theme.border}`,
        }}
      >
        {generating ? (
          <svg className="icon-spin" width="15" height="15" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <circle cx="7" cy="7" r="5" stroke="currentColor" strokeOpacity={0.35} strokeWidth="2" />
            <path d="M7 2a5 5 0 0 1 5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        ) : (
          <ImageDown size={15} strokeWidth={2.5} />
        )}
        <span>{generating ? 'Generating…' : 'Download as image'}</span>
      </button>

      {/* Category breakdown */}
      {breakdown.length === 0 ? (
        <div className="text-center py-16" style={{ color: theme.textFaint }}>
          <div className="flex justify-center mb-3">
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center"
              style={{ background: theme.inputBg }}
            >
              <Wallet size={28} color={theme.textFaint} />
            </div>
          </div>
          <p className="text-sm">Nothing logged this month.</p>
        </div>
      ) : (
        <>
          <p className="text-sm font-semibold mb-3 tracking-tight" style={{ color: theme.heading }}>
            Where it all went
          </p>
          <div className={twoCol
            ? 'flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-2.5'
            : 'flex flex-col gap-3'
          }>
            {breakdown.map(({ key, name, icon, amount, percentage }) => (
              <div
                key={key}
                className={`${twoCol ? 'p-4 rounded-2xl md:p-3' : 'p-4 rounded-2xl'}${onCategoryClick ? ' active:scale-[0.97] transition-transform' : ''}`}
                style={{
                  background: theme.cardBg,
                  border: `1px solid rgba(${theme.shadowRgb}, 0.18)`,
                  boxShadow: `0 2px 14px rgba(${theme.shadowRgb}, 0.09)`,
                  cursor: onCategoryClick ? 'pointer' : 'default',
                }}
                onClick={onCategoryClick ? () => onCategoryClick({ key, name, icon, amount, percentage }) : undefined}
              >
                <div className={`flex items-start justify-between mb-2.5 ${twoCol ? 'gap-3 md:gap-1.5' : 'gap-3'}`}>
                  <div className={`flex items-center min-w-0 ${twoCol ? 'gap-2.5 md:gap-2' : 'gap-2.5'}`}>
                    <span
                      className={`flex items-center justify-center rounded-xl flex-shrink-0 ${twoCol ? 'w-9 h-9 md:w-8 md:h-8' : 'w-9 h-9'}`}
                      style={{ background: theme.surface }}
                    >
                      {getIcon(icon, { size: twoCol ? 15 : 18, color: theme.primary })}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`font-bold tracking-tight leading-tight truncate ${twoCol ? 'text-sm md:text-xs' : 'text-sm'}`}
                        style={{ color: theme.heading }}
                      >
                        {name}
                      </p>
                      <p className="text-xs mt-0.5" style={{ color: theme.textFaint }}>
                        {percentage.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                  <p
                    className={`font-bold leading-tight tracking-tight flex-shrink-0 ${twoCol ? 'text-base md:text-sm' : 'text-base'}`}
                    style={{ color: theme.primary }}
                  >
                    ₹{formatAmount(amount)}
                  </p>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: barBg }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${percentage}%`,
                      background: `linear-gradient(90deg, ${theme.primary}, ${theme.gradEnd})`,
                      transition: 'width 0.5s ease',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
