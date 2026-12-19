import Link from "next/link"
import { getLabUser } from "@/lib/lab/session"
import { DEPARTMENT_TAT, TAT_HOURS } from "@/lib/lab/workflow"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { loadRows } from "@/components/lab/operations/data"
import { dateTime, groupBy, inRange, unique, type OpRow } from "@/components/lab/operations/shared"
import { TatBadge } from "@/components/lab/operations/ui"
import { selectCls, td, th } from "@/components/lab/operations/styles"

const hours = (r: OpRow) => DEPARTMENT_TAT[r.department] ?? (r.emergency ? TAT_HOURS.emergency : TAT_HOURS.routine)
/** minutes from receipt to signature */
const took = (r: OpRow) => (r.receivedAt && r.signedAt ? (Date.parse(r.signedAt) - Date.parse(r.receivedAt)) / 60_000 : null)
const breached = (r: OpRow) => (took(r) ?? 0) > hours(r) * 60 || (r.tatLeft ?? 0) < 0
const span = (min: number) => `${Math.floor(Math.round(min) / 60)}h ${Math.round(min) % 60}m`

const HEAD = ["Received", "Signed", "Average TAT", "Longest TAT", "Breaches", "Within TAT"]
function stats(rows: OpRow[]) {
  const times = rows.map(took).filter((v): v is number => v !== null)
  const late = rows.filter(breached).length
  return [
    String(rows.length),
    String(times.length),
    times.length ? span(times.reduce((a, b) => a + b, 0) / times.length) : "-",
    times.length ? span(Math.max(...times)) : "-",
    String(late),
    rows.length ? `${Math.round(((rows.length - late) / rows.length) * 100)}%` : "-",
  ]
}

export default async function TatPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; dept?: string }> }) {
  const user = await getLabUser()
  const { from = "", to = "", dept = "" } = await searchParams
  const all = (await loadRows(user.name)).filter((r) => r.receivedAt && r.stage !== "CANCELLED" && r.stage !== "REJECTED")
  const rows = all.filter((r) => inRange(r.receivedAt!, from, to) && (!dept || r.department === dept))
  const tables: [string, [string, string[]][]][] = [
    ["Department", groupBy(rows, (r) => r.department).map(([k, g]): [string, string[]] => [k, stats(g)])],
    ["Test", groupBy(rows, (r) => r.test).map(([k, g]): [string, string[]] => [k, stats(g)])],
  ]
  const late = rows.filter(breached)

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">TAT Analytics</h1>
      <div className="lab-toolbar flex flex-wrap items-center gap-2">
        <form className="flex flex-wrap items-center gap-2">
          <Input key={`f${from}`} type="date" name="from" defaultValue={from} className="w-40" aria-label="From date" />
          <Input key={`t${to}`} type="date" name="to" defaultValue={to} className="w-40" aria-label="To date" />
          <select key={dept} name="dept" defaultValue={dept} className={selectCls} aria-label="Department">
            <option value="">All Departments</option>
            {unique(all.map((r) => r.department)).map((d) => <option key={d}>{d}</option>)}
          </select>
          <Button type="submit">Apply</Button>
          <Button variant="outline" nativeButton={false} render={<Link href="/lab/tat">Clear</Link>} />
        </form>
        <ExportCsvButton name="tat.csv" rows={[["Group", "Name", ...HEAD], ...tables.flatMap(([group, list]) => list.map(([name, cells]) => [group, name, ...cells]))]} />
      </div>
      <p className="text-xs font-medium text-foreground/80">
        TAT runs from sample receipt to signature. Targets: routine {TAT_HOURS.routine}h, emergency {TAT_HOURS.emergency}h, {Object.entries(DEPARTMENT_TAT).map(([d, h]) => `${d} ${h}h`).join(", ")}.
      </p>
      <Card>
        <CardContent className="grid grid-cols-2 gap-3 md:grid-cols-6">
          {stats(rows).map((v, i) => (
            <div key={HEAD[i]}>
              <p className="text-xs font-medium text-foreground/80">{HEAD[i]}</p>
              <p className="text-xl font-semibold">{v}</p>
            </div>
          ))}
        </CardContent>
      </Card>
      {tables.map(([group, list]) => (
        <Card key={group}>
          <CardContent className="overflow-x-auto">
            <p className="font-medium">By {group.toLowerCase()}</p>
            <table className="w-full text-sm">
              <thead className="border-b"><tr>{[group, ...HEAD].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody className="divide-y">
                {list.map(([name, cells]) => (
                  <tr key={name}>
                    <td className={td}>{name}</td>
                    {cells.map((c, i) => <td key={i} className={`${td} ${HEAD[i] === "Breaches" && c !== "0" ? "font-bold text-red-700" : ""}`}>{c}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
            {list.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">No received samples in this range.</p>}
          </CardContent>
        </Card>
      ))}
      <Card>
        <CardContent className="divide-y text-sm">
          <p className="pb-2 font-medium">Breached tests ({late.length})</p>
          {late.slice(0, 100).map((r) => (
            <Link key={r.id} href={`/lab/test/${r.id}`} className="flex flex-wrap justify-between gap-2 py-2 hover:bg-muted/40">
              <span><span className="font-mono">{r.sampleId}</span> · {r.name} · {r.test} · received {dateTime(r.receivedAt)}</span>
              <span className="flex items-center gap-2">
                {r.tatLeft === null && <span>took {span(took(r) ?? 0)} (target {hours(r)}h)</span>}
                <TatBadge min={r.tatLeft ?? Math.round(hours(r) * 60 - (took(r) ?? 0))} />
              </span>
            </Link>
          ))}
          {late.length === 0 && <p className="py-2 text-muted-foreground">No breaches.</p>}
        </CardContent>
      </Card>
    </div>
  )
}
