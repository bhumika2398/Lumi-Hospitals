import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { dayText, PRESETS, rs, type Range } from "./data"

export function HeadOnly() {
  return <p className="rounded-lg border p-4 text-sm">Laboratory finance is only for the lab head.</p>
}

export function PageTitle({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2 print:hidden">{children}</div>
    </div>
  )
}

export const selectClass = "h-8 rounded-lg border border-input bg-background px-2 text-sm"

const link = (path: string, params: Record<string, string>) => `${path}?${new URLSearchParams(params)}`

/** Date range presets plus a custom from/to. `keep` carries other query values along; `children` are extra filters inside the form. */
export function RangeBar({ path, range, keep = {}, children }: { path: string; range: Range; keep?: Record<string, string>; children?: React.ReactNode }) {
  const kept = Object.fromEntries(Object.entries(keep).filter(([, v]) => v))
  return (
    <div className="lab-toolbar space-y-2 print:hidden">
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map(([key, label]) => (
          <Link key={key} href={link(path, { ...kept, preset: key })} className={cn("rounded-full border px-3 py-1 text-xs", range.preset === key ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>
            {label}
          </Link>
        ))}
      </div>
      <form key={`${range.from}${range.to}`} action={path} className="flex flex-wrap items-center gap-2">
        {/* with filters in the form, only the report picker needs carrying as a hidden field */}
        {Object.entries(kept).map(([k, v]) => (children && k !== "report" ? null : <input key={k} type="hidden" name={k} value={v} />))}
        <Input type="date" name="from" defaultValue={range.from} className="w-40" aria-label="From date" />
        <Input type="date" name="to" defaultValue={range.to} className="w-40" aria-label="To date" />
        {children}
        <Button type="submit">Show</Button>
      </form>
    </div>
  )
}

export const rangeText = (r: Range) => (r.from === r.to ? dayText(r.gte) : `${dayText(r.gte)} to ${dayText(r.lte)}`)

/** Report pickers inside one page. */
export function ReportPicker({ path, range, current, reports }: { path: string; range: Range; current: string; reports: readonly (readonly [string, string])[] }) {
  const period: Record<string, string> = range.preset === "custom" ? { from: range.from, to: range.to } : { preset: range.preset }
  return (
    <div className="flex flex-wrap gap-1.5 print:hidden">
      {reports.map(([key, label]) => (
        <Link key={key} href={link(path, { report: key, ...period })} className={cn("rounded-lg border px-3 py-1.5 text-sm", current === key ? "border-primary bg-primary/10 font-semibold text-primary" : "hover:bg-muted")}>
          {label}
        </Link>
      ))}
    </div>
  )
}

export function Tiles({ items }: { items: [string, string][] }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      {items.map(([k, v]) => (
        <Card key={k}>
          <CardContent>
            <p className="text-xs text-muted-foreground">{k}</p>
            <p className="text-xl font-semibold tabular-nums">{v}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

export function Panel({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">{title}</CardTitle>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

const Empty = () => <p className="py-4 text-center text-sm text-muted-foreground">Nothing in this period.</p>

/** Dense table. Columns listed in `right` are right aligned. `foot` is a totals row. */
export function DataTable({ head, rows, right = [], foot }: { head: string[]; rows: React.ReactNode[][]; right?: number[]; foot?: React.ReactNode[] }) {
  if (!rows.length) return <Empty />
  const align = (i: number) => (right.includes(i) ? "text-right tabular-nums" : "text-left")
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            {head.map((h, i) => <th key={i} className={cn("px-2 py-1.5 font-medium", align(i))}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, n) => (
            <tr key={n} className="border-b last:border-0 hover:bg-muted/50">
              {r.map((c, i) => <td key={i} className={cn("px-2 py-1.5", align(i))}>{c}</td>)}
            </tr>
          ))}
        </tbody>
        {foot && (
          <tfoot>
            <tr className="border-t-2 font-semibold">
              {foot.map((c, i) => <td key={i} className={cn("px-2 py-1.5", align(i))}>{c}</td>)}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

/** Horizontal bars, largest first. */
export function BarList({ data, limit = 10 }: { data: { label: string; amount: number; count: number }[]; limit?: number }) {
  const list = data.slice(0, limit)
  if (!list.length) return <Empty />
  const max = Math.max(...list.map((d) => d.amount), 1)
  return (
    <ul className="space-y-2">
      {list.map((d) => (
        <li key={d.label} title={`${d.label}: ${rs(d.amount)} (${d.count})`}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="truncate">{d.label} <span className="text-muted-foreground">× {d.count}</span></span>
            <span className="tabular-nums">{rs(d.amount)}</span>
          </div>
          <div className="h-2 rounded bg-muted">
            <div className="h-2 rounded bg-primary" style={{ width: `${(d.amount / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Vertical columns over time, drawn in SVG. */
export function ColumnChart({ data }: { data: { label: string; amount: number }[] }) {
  if (!data.some((d) => d.amount > 0)) return <Empty />
  const max = Math.max(...data.map((d) => d.amount))
  const w = 1000
  const h = 220
  const left = 70
  const slot = (w - left) / data.length
  const every = Math.ceil(data.length / 10)
  return (
    <svg viewBox={`0 0 ${w} ${h + 24}`} className="w-full text-primary" role="img" aria-label="Revenue trend">
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={left} x2={w} y1={h - f * (h - 12)} y2={h - f * (h - 12)} stroke="var(--border)" />
          <text x={left - 6} y={h - f * (h - 12) + 4} textAnchor="end" fontSize="12" fill="var(--muted-foreground)">{Math.round(max * f).toLocaleString("en-IN")}</text>
        </g>
      ))}
      {data.map((d, i) => {
        const bar = (d.amount / max) * (h - 12)
        const width = Math.min(slot * 0.7, 48)
        return (
          <g key={d.label}>
            <rect x={left + i * slot + (slot - width) / 2} y={h - bar} width={width} height={bar} rx="2" fill="currentColor">
              <title>{`${d.label}: ${rs(d.amount)}`}</title>
            </rect>
            {i % every === 0 && <text x={left + i * slot + slot / 2} y={h + 16} textAnchor="middle" fontSize="12" fill="var(--muted-foreground)">{d.label}</text>}
          </g>
        )
      })}
    </svg>
  )
}

/** One stacked bar with a labelled legend, for a share-of-total split. */
export function SplitBar({ data }: { data: { label: string; amount: number; count: number }[] }) {
  const total = data.reduce((s, d) => s + d.amount, 0)
  if (!total) return <Empty />
  const shade = [100, 72, 52, 36, 24, 14]
  const colour = (i: number) => `color-mix(in oklab, var(--primary) ${shade[i % shade.length]}%, var(--muted))`
  return (
    <div className="space-y-3">
      <div className="flex h-5 gap-0.5 overflow-hidden rounded">
        {data.map((d, i) => <div key={d.label} title={`${d.label}: ${rs(d.amount)}`} style={{ width: `${(d.amount / total) * 100}%`, background: colour(i) }} />)}
      </div>
      <ul className="space-y-1">
        {data.map((d, i) => (
          <li key={d.label} className="flex items-center gap-2 text-sm">
            <span className="size-3 rounded-sm" style={{ background: colour(i) }} />
            <span>{d.label} <span className="text-muted-foreground">× {d.count}</span></span>
            <span className="ml-auto tabular-nums">{rs(d.amount)} · {Math.round((d.amount / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
