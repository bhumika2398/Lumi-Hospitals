// Building blocks for the laboratory dashboards. Plain server components: charts are SVG with native tooltips.
import Link from "next/link"
import type { LucideIcon } from "lucide-react"

/** Categorical colours in fixed order (checked for colour-blind separation); one entity keeps one colour. */
export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"]
export type Tone = "blue" | "green" | "amber" | "violet" | "red" | "teal" | "slate"
const TONE: Record<Tone, string> = { blue: "#2a78d6", green: "#0f8a5f", amber: "#b77900", violet: "#4a3aa7", red: "#c93535", teal: "#0e7c86", slate: "#475569" }

export function Kpi({ icon: Icon, label, value, sub, tone = "blue", href }: { icon: LucideIcon; label: string; value: string | number; sub?: string; tone?: Tone; href?: string }) {
  const color = TONE[tone]
  const body = (
    <div className="lab-kpi" style={{ borderTopColor: color }}>
      <span className="lab-kpi-icon" style={{ color, background: `${color}1a` }}><Icon className="h-5 w-5" /></span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-muted-foreground">{label}</p>
        <p className="text-xl font-bold whitespace-nowrap tabular-nums">{value}</p>
        {sub && <p className="text-xs font-medium text-muted-foreground">{sub}</p>}
      </div>
    </div>
  )
  return href ? <Link href={href} className="block h-full hover:opacity-90">{body}</Link> : body
}

export function Section({ icon: Icon, title, note, action, children, className = "" }: { icon: LucideIcon; title: string; note?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`lab-section ${className}`}>
      <header className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
        <Icon className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-bold">{title}</h2>
        {note && <span className="text-xs font-medium text-muted-foreground">{note}</span>}
        {action && <span className="ml-auto text-xs font-semibold">{action}</span>}
      </header>
      <div className="p-4">{children}</div>
    </section>
  )
}

export const Empty = ({ text = "Nothing in this period." }: { text?: string }) => <p className="py-6 text-center text-sm text-muted-foreground">{text}</p>

type Datum = { label: string; amount: number }

/** Magnitude by name: one hue, longest first, value written beside each bar. */
export function RankBars({ data, format, limit = 8, color = SERIES[0] }: { data: Datum[]; format: (n: number) => string; limit?: number; color?: string }) {
  const rows = data.map((d): [string, number] => [d.label, d.amount]).sort((a, b) => b[1] - a[1])
  if (!rows.length) return <Empty />
  const top = rows.slice(0, limit)
  const rest = rows.slice(limit)
  if (rest.length) top.push([`Other (${rest.length})`, rest.reduce((s, [, v]) => s + v, 0)])
  const max = Math.max(1, ...top.map(([, v]) => v))
  return (
    <ul className="space-y-2.5">
      {top.map(([name, value], i) => (
        <li key={name} title={`${name}: ${format(value)}`}>
          <div className="flex items-baseline gap-2 text-sm">
            <span className="w-5 shrink-0 text-xs font-bold text-muted-foreground">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
            <span className="font-bold tabular-nums">{format(value)}</span>
          </div>
          <div className="mt-1 ml-7 h-2 rounded bg-muted">
            <div className="h-2 rounded" style={{ width: `${(value / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Share of a whole. Every slice is named with its value and percentage beside the ring. */
export function Donut({ data, format, center }: { data: Datum[]; format: (n: number) => string; center: string }) {
  const rows = data.filter((d) => d.amount > 0).map((d): [string, number] => [d.label, d.amount]).sort((a, b) => b[1] - a[1])
  if (rows.length > SERIES.length) rows.splice(SERIES.length - 1, rows.length, ["Other", rows.slice(SERIES.length - 1).reduce((s, [, v]) => s + v, 0)])
  const total = rows.reduce((s, [, v]) => s + v, 0)
  if (!total) return <Empty />
  const R = 52
  const C = 2 * Math.PI * R
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg viewBox="0 0 140 140" className="h-40 w-40 shrink-0" role="img" aria-label={rows.map(([k, v]) => `${k} ${format(v)}`).join(", ")}>
        {rows.map(([name, value], i) => {
          const before = rows.slice(0, i).reduce((s, [, v]) => s + v, 0)
          const len = (value / total) * C
          return (
            <circle key={name} cx="70" cy="70" r={R} fill="none" stroke={SERIES[i % SERIES.length]} strokeWidth="20" strokeDasharray={`${Math.max(0, len - (rows.length > 1 ? 2 : 0))} ${C}`} strokeDashoffset={-(before / total) * C} transform="rotate(-90 70 70)">
              <title>{`${name}: ${format(value)}`}</title>
            </circle>
          )
        })}
        <text x="70" y="67" textAnchor="middle" className="fill-foreground text-[13px] font-bold">{format(total)}</text>
        <text x="70" y="83" textAnchor="middle" className="fill-muted-foreground text-[9px] font-semibold">{center}</text>
      </svg>
      <ul className="min-w-40 flex-1 space-y-2 text-sm">
        {rows.map(([name, value], i) => (
          <li key={name} className="flex items-center gap-2">
            <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: SERIES[i % SERIES.length] }} />
            <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
            <span className="font-bold tabular-nums">{format(value)}</span>
            <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">{Math.round((value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** One series over time: line with a light area, a gridline scale and a tooltip on every point. */
export function AreaTrend({ data, format }: { data: { label: string; amount: number }[]; format: (n: number) => string }) {
  if (!data.some((d) => d.amount > 0)) return <Empty />
  const W = 720
  const H = 200
  const PAD = { l: 76, r: 30, t: 14, b: 26 }
  const max = Math.max(...data.map((d) => d.amount))
  const x = (i: number) => PAD.l + (data.length > 1 ? (i / (data.length - 1)) * (W - PAD.l - PAD.r) : (W - PAD.l - PAD.r) / 2)
  const y = (v: number) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b)
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d.amount).toFixed(1)}`).join(" ")
  const every = Math.ceil(data.length / 7)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Revenue over time">
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(max * f)} y2={y(max * f)} className="stroke-border" strokeWidth="1" />
          <text x={PAD.l - 8} y={y(max * f) + 4} textAnchor="end" className="fill-muted-foreground text-[12px]">{format(Math.round(max * f))}</text>
        </g>
      ))}
      <path d={`${line} L${x(data.length - 1)} ${y(0)} L${x(0)} ${y(0)} Z`} fill={SERIES[0]} opacity="0.14" />
      <path d={line} fill="none" stroke={SERIES[0]} strokeWidth="2.5" strokeLinejoin="round" />
      {data.map((d, i) => (
        <g key={d.label}>
          <circle cx={x(i)} cy={y(d.amount)} r="4" fill={SERIES[0]} stroke="#fff" strokeWidth="2" />
          <circle cx={x(i)} cy={y(d.amount)} r="14" fill="transparent"><title>{`${d.label}: ${format(d.amount)}`}</title></circle>
          {i % every === 0 && <text x={x(i)} y={H - 6} textAnchor="middle" className="fill-muted-foreground text-[12px]">{d.label}</text>}
        </g>
      ))}
    </svg>
  )
}
