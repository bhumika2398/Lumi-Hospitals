// Small dependency-free SVG charts shared by the Inventory and QC dashboards. Server-render safe.
export const COLORS = { green: "#15803d", amber: "#d97706", red: "#dc2626", blue: "#2563eb", grey: "#94a3b8", teal: "#0d9488", violet: "#7c3aed" }

export type Slice = { label: string; value: number; color: string }

export function Donut({ data, center, sub, size = 150 }: { data: Slice[]; center?: string; sub?: string; size?: number }) {
  const total = data.reduce((a, d) => a + d.value, 0)
  const r = size / 2 - 14, c = 2 * Math.PI * r
  let off = 0
  return (
    <div className="flex flex-wrap items-center gap-4">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={data.map((d) => `${d.label} ${d.value}`).join(", ")}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e5e7eb" strokeWidth="18" />
        {total > 0 && data.filter((d) => d.value > 0).map((d) => {
          const len = (d.value / total) * c
          const el = <circle key={d.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={d.color} strokeWidth="18" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-off} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
          off += len
          return el
        })}
        <text x="50%" y={sub ? "48%" : "54%"} textAnchor="middle" className="fill-foreground" fontSize="24" fontWeight="700">{center ?? total}</text>
        {sub && <text x="50%" y="64%" textAnchor="middle" className="fill-muted-foreground" fontSize="11">{sub}</text>}
      </svg>
      <ul className="space-y-1 text-sm">
        {data.map((d) => <li key={d.label} className="flex items-center gap-2"><span className="size-3 rounded-sm" style={{ background: d.color }} />{d.label}<b className="ml-1">{d.value}</b></li>)}
      </ul>
    </div>
  )
}

export function HBars({ data, unit = "", max }: { data: { label: string; value: number; color?: string; note?: string }[]; unit?: string; max?: number }) {
  const m = max ?? Math.max(1, ...data.map((d) => d.value))
  return (
    <ul className="space-y-2">
      {data.map((d) => (
        <li key={d.label} className="grid grid-cols-[9rem_1fr_auto] items-center gap-2 text-sm">
          <span className="truncate" title={d.label}>{d.label}</span>
          <span className="h-3 rounded bg-muted"><span className="block h-3 rounded" style={{ width: `${Math.min(100, (d.value / m) * 100)}%`, background: d.color ?? COLORS.blue }} /></span>
          <span className="w-20 text-right font-semibold tabular-nums">{d.value}{unit}{d.note && <span className="ml-1 text-xs font-normal text-muted-foreground">{d.note}</span>}</span>
        </li>
      ))}
    </ul>
  )
}

export function Columns({ data, height = 150, color = COLORS.blue, labelEvery = 1 }: { data: { label: string; value: number; color?: string }[]; height?: number; color?: string; labelEvery?: number }) {
  const m = Math.max(1, ...data.map((d) => d.value))
  const w = 100 / Math.max(1, data.length)
  return (
    <svg viewBox={`0 0 100 ${height / 4 + 8}`} preserveAspectRatio="none" className="w-full" style={{ height: height + 22 }} role="img" aria-label="column chart">
      {[0.25, 0.5, 0.75, 1].map((g) => <line key={g} x1="0" x2="100" y1={height / 4 - (height / 4) * g} y2={height / 4 - (height / 4) * g} stroke="#e5e7eb" strokeWidth="0.2" />)}
      {data.map((d, i) => {
        const h = (d.value / m) * (height / 4)
        return (
          <g key={i}>
            <title>{`${d.label}: ${d.value}`}</title>
            <rect x={i * w + w * 0.15} y={height / 4 - h} width={w * 0.7} height={h} rx="0.6" fill={d.color ?? color} />
            {i % labelEvery === 0 && <text x={i * w + w / 2} y={height / 4 + 5} textAnchor="middle" fontSize="2.6" className="fill-muted-foreground">{d.label}</text>}
          </g>
        )
      })}
    </svg>
  )
}

/** Trend line with optional horizontal limit lines (y values) — used for temperature and SDI trends. */
export function Line({ points, labels, limits = [], height = 120, color = COLORS.blue, yMin, yMax }: { points: number[]; labels?: string[]; limits?: { y: number; color: string; label?: string }[]; height?: number; color?: string; yMin?: number; yMax?: number }) {
  if (!points.length) return <p className="text-sm text-muted-foreground">No readings yet.</p>
  const all = [...points, ...limits.map((l) => l.y)]
  const lo = yMin ?? Math.min(...all), hi = yMax ?? Math.max(...all), span = hi - lo || 1
  const W = 300, H = height
  const X = (i: number) => (points.length === 1 ? W / 2 : (i / (points.length - 1)) * (W - 24) + 12)
  const Y = (v: number) => H - 14 - ((v - lo) / span) * (H - 28)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="trend">
      {limits.map((l) => <g key={l.y}><line x1="0" x2={W} y1={Y(l.y)} y2={Y(l.y)} stroke={l.color} strokeDasharray="3 3" strokeWidth="0.8" />{l.label && <text x={W - 2} y={Y(l.y) - 2} textAnchor="end" fontSize="7" fill={l.color}>{l.label}</text>}</g>)}
      <polyline fill="none" stroke={color} strokeWidth="1.6" points={points.map((v, i) => `${X(i)},${Y(v)}`).join(" ")} />
      {points.map((v, i) => <circle key={i} cx={X(i)} cy={Y(v)} r="2.2" fill={limits.some((l) => (l.y === limits[limits.length - 1]?.y ? v > l.y : false)) ? COLORS.red : color}><title>{`${labels?.[i] ?? i + 1}: ${v}`}</title></circle>)}
      {labels && [0, Math.floor(labels.length / 2), labels.length - 1].map((i) => <text key={i} x={X(i)} y={H - 2} textAnchor="middle" fontSize="7" className="fill-muted-foreground">{labels[i]}</text>)}
    </svg>
  )
}

export function Kpi({ label, value, hint, tone = "plain" }: { label: string; value: string | number; hint?: string; tone?: "plain" | "good" | "warn" | "bad" }) {
  const ring = { plain: "border-border", good: "border-green-300 bg-green-50", warn: "border-amber-300 bg-amber-50", bad: "border-red-300 bg-red-50" }[tone]
  return (
    <div className={`rounded-xl border-2 p-3 ${ring}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-3xl font-bold tabular-nums">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function Panel({ title, caption, children, className = "" }: { title: string; caption?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border-2 bg-background p-4 ${className}`}>
      <h3 className="font-semibold">{title}</h3>
      {caption && <p className="mb-3 text-xs text-muted-foreground">{caption}</p>}
      {children}
    </section>
  )
}
