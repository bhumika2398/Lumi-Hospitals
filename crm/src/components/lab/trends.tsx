"use client"

import Link from "next/link"
import { Fragment, useState } from "react"
import { ChevronDown, ChevronRight, Filter } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { flaggedRows, flagLabel, isTrending, ordinalDate, toNumber, trendData, type Draw, type TrendPoint, type TrendRow } from "@/components/lab/report/trend-data"

export type { Draw }
export type TrendAbout = [string, string][]

/** Patient header, the Flagged / Trending tiles and the flagged list, as on the smart report. */
export function TrendSummary({ about, rows }: { about: TrendAbout; rows: TrendRow[] }) {
  const flagged = flaggedRows(rows)
  const trending = rows.filter(isTrending)
  return (
    <div className="space-y-2 rounded-lg border bg-card p-3 text-foreground">
      <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {about.map(([k, v]) => (
          <div key={k} className="flex gap-1"><dt className="font-medium">{k}:</dt><dd className="font-bold">{v}</dd></div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2 text-sm font-bold">
        <span className="rounded-md bg-red-100 px-3 py-1 text-red-800">{flagged.length} Flagged</span>
        <span className="rounded-md bg-amber-100 px-3 py-1 text-amber-900" title={trending.map((r) => r.name).join(", ")}>{trending.length} Trending</span>
      </div>
      <ul className="flex flex-wrap gap-1 text-xs font-semibold">
        {flagged.map((r) => (
          <li key={r.id} className="rounded border border-red-300 bg-red-50 px-2 py-0.5 text-red-800">{r.name}: {r.points.at(-1)?.value} {r.unit} ({flagLabel(r.points.at(-1)!.flag)})</li>
        ))}
      </ul>
    </div>
  )
}

const selectCls = "h-8 rounded-md border bg-background px-2 text-sm"

function Sparkline({ points }: { points: TrendPoint[] }) {
  const values = points.map((p) => toNumber(p.value))
  const numbers = values.filter(Number.isFinite)
  if (!numbers.length) return <span className="text-muted-foreground">-</span>
  const min = Math.min(...numbers)
  const span = Math.max(...numbers) - min
  const xy = values
    .map((v, i) => ({ v, x: values.length > 1 ? 4 + (i * 92) / (values.length - 1) : 50, y: span ? 20 - ((v - min) / span) * 16 : 12, bad: points[i].flag !== "NORMAL" }))
    .filter((p) => Number.isFinite(p.v))
  return (
    <svg viewBox="0 0 100 24" className="h-6 w-24" role="img" aria-label={points.map((p) => p.value).join(", ")}>
      <line x1="0" x2="100" y1="22" y2="22" className="stroke-border" />
      <polyline points={xy.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" className="stroke-blue-600" strokeWidth="1.5" />
      {xy.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="2" className={p.bad ? "fill-destructive" : "fill-blue-600"} />)}
    </svg>
  )
}

/** The Trends tab: test by parameter, with a sparkline and one column per collection date. */
export function TrendsGrid({ patientId, draws, windows, about }: { patientId: string; draws: Draw[]; windows: boolean; about: TrendAbout }) {
  const [hours, setHours] = useState(0)
  const [panel, setPanel] = useState("")
  const [upto, setUpto] = useState(0)
  const [testQ, setTestQ] = useState("")
  const [paramQ, setParamQ] = useState("")
  const [flaggedOnly, setFlaggedOnly] = useState(false)
  const [closed, setClosed] = useState<string[]>([])

  const data = trendData(draws, hours)
  const times = [...data.times].reverse().slice(0, upto || undefined)
  const rows = data.rows.filter(
    (r) =>
      (!panel || r.panel === panel) &&
      r.panel.toLowerCase().includes(testQ.toLowerCase()) &&
      r.name.toLowerCase().includes(paramQ.toLowerCase()) &&
      (!flaggedOnly || r.points.some((p) => p.flag !== "NORMAL")) &&
      r.points.some((p) => times.includes(p.at)),
  )
  const groups = [...new Set(rows.map((r) => r.panel))]
  const reportAt = (name: string, at: string) => draws.find((d) => d.panel === name && d.at.slice(0, 16) === at && d.testId)?.testId
  const report = `/api/lab-trends?patientId=${patientId}&type=report&hours=${hours}${panel ? `&test=${encodeURIComponent(panel)}` : ""}${upto ? `&upto=${upto}` : ""}`

  return (
    <div className="space-y-2 text-foreground">
      <TrendSummary about={about} rows={data.rows} />
      <div className="flex flex-wrap items-center gap-2">
        {windows &&
          [0, 24, 48, 72].map((h) => (
            <Button key={h} size="sm" variant={hours === h ? "default" : "outline"} onClick={() => setHours(h)}>{h ? `${h} hours` : "All history"}</Button>
          ))}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button size="sm" nativeButton={false} render={<a href={report} target="_blank" rel="noopener noreferrer">Generate Report</a>} />
          <select className={`${selectCls} w-56`} aria-label="Test" value={panel} onChange={(e) => setPanel(e.target.value)}>
            <option value="">All Tests</option>
            {[...new Set(data.rows.map((r) => r.panel))].map((p) => <option key={p}>{p}</option>)}
          </select>
          <select className={selectCls} aria-label="Show up to" value={upto} onChange={(e) => setUpto(Number(e.target.value))}>
            <option value={0}>Show Upto: All</option>
            {[1, 3, 5, 10].map((n) => <option key={n} value={n}>Show Upto: {n}</option>)}
          </select>
        </div>
      </div>
      <p className="text-xs font-semibold">Rows: {rows.length}</p>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm font-medium">
          <thead className="bg-muted text-left text-sm font-semibold">
            <tr className="align-top">
              <th className="p-2">Test Name<Input value={testQ} onChange={(e) => setTestQ(e.target.value)} aria-label="Filter test name" placeholder="Filter" className="mt-1 h-6 w-28 text-xs" /></th>
              <th className="p-2">Parameter<Input value={paramQ} onChange={(e) => setParamQ(e.target.value)} aria-label="Filter parameter" placeholder="Filter" className="mt-1 h-6 w-32 text-xs" /></th>
              <th className="p-2">
                <button type="button" className={`flex items-center gap-1 ${flaggedOnly ? "text-destructive" : ""}`} onClick={() => setFlaggedOnly(!flaggedOnly)} title="Show only abnormal parameters">
                  Trends Change<Filter className="h-3 w-3" />
                </button>
              </th>
              {times.map((t) => <th key={t} className="p-2 whitespace-nowrap">{ordinalDate(`${t}:00Z`)}<span className="block font-normal">{new Date(`${t}:00Z`).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })}</span></th>)}
            </tr>
          </thead>
          <tbody className="divide-y">
            {groups.map((g) => {
              const own = rows.filter((r) => r.panel === g)
              const open = !closed.includes(g)
              return (
                <Fragment key={g}>
                  <tr className="bg-muted/30">
                    <td className="p-2 font-medium" colSpan={3}>
                      <button type="button" className="flex items-center gap-1" onClick={() => setClosed(open ? [...closed, g] : closed.filter((x) => x !== g))}>
                        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}{g} ({own.length})
                      </button>
                    </td>
                    {times.map((t) => {
                      const id = reportAt(g, t)
                      return <td key={t} className="p-2 text-xs">{id ? <Link className="text-primary hover:underline" href={`/lab/report/${id}`}>View Report</Link> : ""}</td>
                    })}
                  </tr>
                  {open && own.map((r) => (
                    <tr key={r.id}>
                      <td />
                      <td className="p-2">{r.name}</td>
                      <td className="p-2"><Sparkline points={r.points.filter((p) => times.includes(p.at))} /></td>
                      {times.map((t) => {
                        const p = r.points.find((x) => x.at === t)
                        return <td key={t} className={`p-2 whitespace-nowrap tabular-nums ${p && p.flag !== "NORMAL" ? "bg-destructive/10 font-semibold text-destructive" : ""}`}>{p ? `${p.value} ${r.unit}` : "-"}</td>
                      })}
                    </tr>
                  ))}
                </Fragment>
              )
            })}
          </tbody>
        </table>
        {!rows.length && <p className="p-3 text-sm font-medium">No results yet.</p>}
      </div>
    </div>
  )
}
