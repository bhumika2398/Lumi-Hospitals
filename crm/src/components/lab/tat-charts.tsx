// Charts for TAT Analytics: plain SVG, drawn on the server.
import type { ReactNode } from "react"

export const C = { green: "#16a34a", amber: "#d97706", red: "#dc2626", blue: "#2563eb", slate: "#94a3b8", violet: "#7c3aed", cyan: "#0891b2", pink: "#db2777" }
const INK = "#1f2937"
const MUTED = "#6b7280"
const GRID = "#e5e7eb"

export function ChartCard({ title, caption, children, className = "" }: { title: string; caption: string; children: ReactNode; className?: string }) {
  return (
    <figure className={`break-inside-avoid rounded-xl border bg-white p-5 shadow-sm ${className}`}>
      <figcaption>
        <p className="text-base font-semibold text-gray-900">{title}</p>
        <p className="mb-4 mt-0.5 text-sm text-gray-600">{caption}</p>
      </figcaption>
      {children}
    </figure>
  )
}

const Empty = () => <p className="py-10 text-center text-sm text-gray-500">No data for this month.</p>

export function Donut({ title, slices, centre }: { title: string; slices: { label: string; value: number; color: string }[]; centre?: string }) {
  const total = slices.reduce((s, x) => s + x.value, 0)
  if (total === 0) return <Empty />
  const R = 54, r = 34
  let acc = 0
  const shown = slices.filter((s) => s.value > 0)
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg viewBox="-60 -60 120 120" className="h-44 w-44 shrink-0" role="img" aria-label={title}>
        {shown.length === 1 ? (
          <circle r={(R + r) / 2} fill="none" stroke={shown[0].color} strokeWidth={R - r} />
        ) : shown.map((s) => {
          const a0 = -Math.PI / 2 + (acc / total) * Math.PI * 2
          acc += s.value
          const a1 = -Math.PI / 2 + (acc / total) * Math.PI * 2
          const big = a1 - a0 > Math.PI ? 1 : 0
          const p = (rad: number, a: number) => `${(Math.cos(a) * rad).toFixed(2)} ${(Math.sin(a) * rad).toFixed(2)}`
          return <path key={s.label} d={`M${p(R, a0)} A${R} ${R} 0 ${big} 1 ${p(R, a1)} L${p(r, a1)} A${r} ${r} 0 ${big} 0 ${p(r, a0)} Z`} fill={s.color} stroke="#fff" strokeWidth="1"><title>{`${s.label}: ${s.value}`}</title></path>
        })}
        <text textAnchor="middle" y="4" fontSize="15" fontWeight="700" fill={INK}>{centre ?? total}</text>
        <text textAnchor="middle" y="16" fontSize="6" fill={MUTED}>{centre ? "" : "tests"}</text>
      </svg>
      <ul className="min-w-40 flex-1 space-y-1.5 text-sm text-gray-800">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: s.color }} />
            <span className="flex-1">{s.label}</span>
            <b className="tabular-nums">{s.value}</b>
            <span className="w-10 text-right tabular-nums text-gray-500">{Math.round((s.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Column chart. `over` (optional) is stacked in red on top of `value - over`. */
function Columns({ data, height = 190, markerIdx, markerLabel, colors }: { data: { label: string; value: number; over?: number }[]; height?: number; markerIdx?: number; markerLabel?: string; colors?: string[] }) {
  const max = Math.max(1, ...data.map((d) => d.value))
  const step = Math.max(26, Math.min(64, 720 / data.length))
  const w = 40 + data.length * step
  const base = height - 28
  const top = 22
  const ph = base - top
  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${w} ${height}`} style={{ width: "100%", minWidth: Math.min(w, 560), height }} role="img">
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1="34" x2={w} y1={base - t * ph} y2={base - t * ph} stroke={GRID} />
            <text x="30" y={base - t * ph + 4} fontSize="11" textAnchor="end" fill={MUTED}>{Math.round(max * t)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = 40 + i * step
          const bw = step - Math.max(6, step * 0.25)
          const h = (d.value / max) * ph
          const oh = ((d.over ?? 0) / max) * ph
          return (
            <g key={d.label + i}>
              <rect x={x} y={base - h} width={bw} height={h - oh} fill={colors?.[i] ?? C.blue} rx="2"><title>{`${d.label}: ${d.value}${d.over ? ` (${d.over} exceeded)` : ""}`}</title></rect>
              {oh > 0 && <rect x={x} y={base - oh} width={bw} height={oh} fill={C.red} rx="2" />}
              {d.value > 0 && <text x={x + bw / 2} y={base - h - 4} fontSize="11" textAnchor="middle" fill={INK}>{d.value}</text>}
              <text x={x + bw / 2} y={base + 16} fontSize="11" textAnchor="middle" fill={MUTED}>{d.label}</text>
            </g>
          )
        })}
        {markerIdx !== undefined && (
          <g>
            <line x1={36 + markerIdx * step} x2={36 + markerIdx * step} y1={top - 8} y2={base} stroke={C.red} strokeDasharray="4 3" strokeWidth="1.5" />
            <text x={40 + markerIdx * step} y={top - 10} fontSize="11" fontWeight="600" fill={C.red}>{markerLabel}</text>
          </g>
        )}
      </svg>
    </div>
  )
}

export function Histogram({ buckets, targetIdx, targetLabel }: { buckets: { label: string; value: number }[]; targetIdx: number; targetLabel: string }) {
  if (buckets.every((b) => b.value === 0)) return <Empty />
  return <Columns data={buckets} height={220} markerIdx={targetIdx} markerLabel={targetLabel} colors={buckets.map((_, i) => (i < targetIdx ? C.green : C.amber))} />
}

export function DailyColumns({ data }: { data: { label: string; value: number; over: number }[] }) {
  if (data.every((d) => d.value === 0)) return <Empty />
  return (
    <>
      <Columns data={data} height={220} />
      <p className="mt-2 flex gap-4 text-xs text-gray-600">
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: C.blue }} />Within target / open</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: C.red }} />TAT exceeded</span>
      </p>
    </>
  )
}

/** Horizontal bars of value vs target; red when above target. */
export function TargetBars({ rows, unit = "h" }: { rows: { label: string; value: number; target: number }[]; unit?: string }) {
  if (rows.length === 0) return <Empty />
  const max = Math.max(...rows.flatMap((r) => [r.value, r.target]), 0.1)
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const bad = r.value > r.target
        return (
          <li key={r.label} className="text-sm">
            <div className="mb-1 flex justify-between gap-2">
              <span className="font-medium text-gray-800">{r.label}</span>
              <span className="tabular-nums text-gray-700"><b style={{ color: bad ? C.red : C.green }}>{r.value.toFixed(1)}{unit}</b> / target {r.target}{unit}</span>
            </div>
            <div className="relative h-3.5 rounded-full bg-gray-100">
              <div className="h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: bad ? C.red : C.green }} />
              <div className="absolute -top-1 h-5.5 w-0.5 bg-gray-800" style={{ left: `${(r.target / max) * 100}%`, height: 22 }} title={`Target ${r.target}${unit}`} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/** Two-segment stacked horizontal bar, to show where the time is lost. */
export function StageDelay({ parts }: { parts: { label: string; hours: number; color: string; who: string }[] }) {
  const total = parts.reduce((s, p) => s + p.hours, 0)
  if (total <= 0) return <Empty />
  return (
    <div>
      <div className="flex h-10 overflow-hidden rounded-lg">
        {parts.map((p) => (
          <div key={p.label} className="flex items-center justify-center text-sm font-semibold text-white" style={{ width: `${(p.hours / total) * 100}%`, background: p.color, minWidth: p.hours > 0 ? 48 : 0 }}>{p.hours.toFixed(1)}h</div>
        ))}
      </div>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {parts.map((p) => (
          <li key={p.label} className="flex items-start gap-2 text-sm">
            <span className="mt-1 h-3 w-3 shrink-0 rounded-sm" style={{ background: p.color }} />
            <span><b className="text-gray-900">{p.label}</b><br /><span className="text-gray-600">{p.who} · {Math.round((p.hours / total) * 100)}% of total time</span></span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function WeekBars({ weeks }: { weeks: { label: string; received: number; pct: number | null }[] }) {
  if (weeks.every((w) => w.received === 0)) return <Empty />
  const max = Math.max(1, ...weeks.map((w) => w.received))
  return (
    <ul className="space-y-3">
      {weeks.map((w) => (
        <li key={w.label} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 text-sm">
          <span className="font-medium text-gray-800">{w.label}</span>
          <div className="h-3.5 rounded-full bg-gray-100"><div className="h-full rounded-full" style={{ width: `${(w.received / max) * 100}%`, background: C.blue }} /></div>
          <span className="w-36 text-right tabular-nums text-gray-700">{w.received} tests · <b style={{ color: w.pct === null ? MUTED : w.pct >= 90 ? C.green : w.pct >= 75 ? C.amber : C.red }}>{w.pct === null ? "–" : `${w.pct}%`}</b></span>
        </li>
      ))}
    </ul>
  )
}
