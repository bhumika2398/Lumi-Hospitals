import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { DEPARTMENT_TAT, TAT_HOURS } from "@/lib/lab/workflow"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { PrintButton } from "@/components/lab/tat/print-button"
import { C, ChartCard, DailyColumns, Donut, Histogram, StageDelay, TargetBars, WeekBars } from "@/components/lab/tat-charts"

const IST = 330 * 60_000
const H = 3_600_000
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

interface T {
  id: string; stage: string; department: string; name: string; receivedAt: Date | null; completedAt: Date | null; signedAt: Date | null
  critical: boolean; emergency: boolean; patient: string; createdAt: Date
}
const target = (t: T) => DEPARTMENT_TAT[t.department] ?? (t.emergency ? TAT_HOURS.emergency : TAT_HOURS.routine)
const isSigned = (t: T) => !!t.signedAt && !!t.receivedAt
const tat = (t: T) => (isSigned(t) ? Math.max(0, (t.signedAt!.getTime() - t.receivedAt!.getTime()) / H) : null)
const isDead = (t: T) => t.stage === "REJECTED" || t.stage === "CANCELLED"
const isOpen = (t: T) => !!t.receivedAt && !t.signedAt && !isDead(t)

function range(month: string) {
  const [y, m] = month.split("-").map(Number)
  return { y, m, start: new Date(Date.UTC(y, m - 1, 1) - IST), end: new Date(Date.UTC(y, m, 1) - IST) }
}
const shift = (month: string, d: number) => {
  const { y, m } = range(month)
  return new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7)
}
const pctile = (sorted: number[], p: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] : null)
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)

async function load(month: string): Promise<T[]> {
  const { start, end } = range(month)
  const rows = await prisma.labTest.findMany({
    where: { OR: [{ receivedAt: { gte: start, lt: end } }, { receivedAt: null, createdAt: { gte: start, lt: end } }] },
    select: { id: true, stage: true, department: true, name: true, receivedAt: true, completedAt: true, signedAt: true, critical: true, createdAt: true, order: { select: { emergency: true, patient: { select: { firstName: true, lastName: true } } } } },
  })
  return rows.map((r) => ({ ...r, emergency: r.order.emergency, patient: `${r.order.patient.firstName} ${r.order.patient.lastName ?? ""}`.trim() }))
}

function kpis(rows: T[], now: number) {
  const recv = rows.filter((t) => t.receivedAt)
  const signed = recv.filter(isSigned)
  const times = signed.map((t) => tat(t)!).sort((a, b) => a - b)
  const within = signed.filter((t) => tat(t)! <= target(t)).length
  const lateSigned = signed.length - within
  const lateOpen = recv.filter((t) => isOpen(t) && now > t.receivedAt!.getTime() + target(t) * H).length
  const judged = within + lateSigned + lateOpen
  return {
    received: recv.length, reported: signed.length, within, lateSigned, lateOpen, judged,
    pct: judged ? Math.round((within / judged) * 100) : null,
    avg: avg(times), median: pctile(times, 0.5), p90: pctile(times, 0.9),
    critical: rows.filter((t) => t.critical).length,
    rejectRate: rows.length ? (rows.filter((t) => t.stage === "REJECTED").length / rows.length) * 100 : null,
  }
}

const f1 = (v: number | null, u = "h") => (v === null ? "–" : `${v.toFixed(1)}${u}`)
function Delta({ cur, prev, unit = "", lowerBetter = false, pts = false }: { cur: number | null; prev: number | null; unit?: string; lowerBetter?: boolean; pts?: boolean }) {
  if (cur === null || prev === null) return <p className="mt-1 text-xs text-gray-400">no prior-month data</p>
  const d = cur - prev
  if (Math.abs(d) < 0.05) return <p className="mt-1 text-xs text-gray-500">same as last month</p>
  const good = lowerBetter ? d < 0 : d > 0
  return <p className="mt-1 text-xs font-medium" style={{ color: good ? C.green : C.red }}>{d > 0 ? "▲" : "▼"} {Math.abs(d).toFixed(pts || unit ? 1 : 0)}{pts ? " pts" : unit} vs last month</p>
}

function Kpi({ label, value, sub, color, big }: { label: string; value: string; sub?: React.ReactNode; color?: string; big?: boolean }) {
  return (
    <div className={`rounded-xl border bg-white p-4 shadow-sm ${big ? "sm:col-span-2" : ""}`}>
      <p className="text-sm font-medium text-gray-600">{label}</p>
      <p className={`${big ? "text-5xl" : "text-3xl"} mt-1 font-bold tabular-nums`} style={{ color: color ?? "#111827" }}>{value}</p>
      {sub}
    </div>
  )
}

const th = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600"
const td = "px-3 py-2 text-sm text-gray-800"

export default async function TatPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await getLabUser()
  const { month: q } = await searchParams
  const nowDate = new Date()
  const nowMs = nowDate.getTime()
  const current = new Date(nowMs + IST).toISOString().slice(0, 7)
  const month = q && /^\d{4}-(0[1-9]|1[0-2])$/.test(q) ? q : current
  const [rows, prevRows] = await Promise.all([load(month), load(shift(month, -1))])
  const k = kpis(rows, nowMs)
  const p = kpis(prevRows, nowMs)
  const { y, m } = range(month)
  const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const recv = rows.filter((t) => t.receivedAt)
  const signed = recv.filter(isSigned)
  const dayOf = (d: Date) => new Date(d.getTime() + IST).getUTCDate()
  const isLate = (t: T) => (isSigned(t) ? tat(t)! > target(t) : isOpen(t) && nowMs > t.receivedAt!.getTime() + target(t) * H)

  const pctColor = k.pct === null ? "#6b7280" : k.pct >= 90 ? C.green : k.pct >= 75 ? C.amber : C.red
  const stillOpen = recv.filter((t) => isOpen(t) && nowMs <= t.receivedAt!.getTime() + target(t) * H).length

  const stageMix = [
    { label: "Pending collection", value: rows.filter((t) => t.stage === "BOOKED").length, color: C.slate },
    { label: "Pending accession", value: rows.filter((t) => t.stage === "COLLECTED").length, color: C.cyan },
    { label: "In progress", value: rows.filter((t) => t.stage === "ACCESSIONED" || t.stage === "PARTIAL").length, color: C.amber },
    { label: "Awaiting approval", value: rows.filter((t) => t.stage === "COMPLETED").length, color: C.violet },
    { label: "Signed", value: rows.filter((t) => t.stage === "SIGNED").length, color: C.green },
    { label: "Dispatched", value: rows.filter((t) => t.stage === "DISPATCHED").length, color: C.blue },
    { label: "Rejected", value: rows.filter((t) => t.stage === "REJECTED").length, color: C.red },
    { label: "Cancelled", value: rows.filter((t) => t.stage === "CANCELLED").length, color: "#475569" },
  ]

  const edges = [0, 1, 2, 4, 6, 12, 24]
  const labels = ["0–1h", "1–2h", "2–4h", "4–6h", "6–12h", "12–24h", ">24h"]
  const buckets = labels.map((label, i) => ({ label, value: signed.filter((t) => { const h = tat(t)!; return h >= edges[i] && (i === edges.length - 1 || h < edges[i + 1]) }).length }))
  const tIdx = edges.findIndex((e) => e >= TAT_HOURS.routine)

  const depts = [...new Set(recv.map((t) => t.department))].sort()
  const deptStats = depts.map((d) => {
    const g = recv.filter((t) => t.department === d)
    const s = g.filter(isSigned)
    const tg = DEPARTMENT_TAT[d] ?? TAT_HOURS.routine
    const within = s.filter((t) => tat(t)! <= target(t)).length
    const late = g.filter(isLate).length
    const judged = within + late
    return { d, received: g.length, reported: s.length, avg: avg(s.map((t) => tat(t)!)), tg, pct: judged ? Math.round((within / judged) * 100) : null, late }
  })

  const daily = Array.from({ length: daysIn }, (_, i) => {
    const g = recv.filter((t) => dayOf(t.receivedAt!) === i + 1)
    return { label: String(i + 1), value: g.length, over: g.filter(isLate).length }
  })
  const weeks = [1, 2, 3, 4, 5].filter((w) => (w - 1) * 7 < daysIn).map((w) => {
    const g = recv.filter((t) => Math.ceil(dayOf(t.receivedAt!) / 7) === w)
    const late = g.filter(isLate).length
    const judged = g.filter((t) => isSigned(t) || isLate(t)).length
    return { label: `Week ${w}`, received: g.length, pct: judged ? Math.round(((judged - late) / judged) * 100) : null }
  })

  const withDone = signed.filter((t) => t.completedAt)
  const toResult = avg(withDone.map((t) => Math.max(0, (t.completedAt!.getTime() - t.receivedAt!.getTime()) / H)))
  const toSign = avg(withDone.map((t) => Math.max(0, (t.signedAt!.getTime() - t.completedAt!.getTime()) / H)))

  const slowest = signed.map((t) => ({ t, h: tat(t)! })).sort((a, b) => b.h - a.h).slice(0, 10)

  const csv: string[][] = [
    ["Month", `${MONTHS[m - 1]} ${y}`], [],
    ["Department", "Received", "Reported", "Avg TAT (h)", "Target (h)", "% within target", "Exceeded"],
    ...deptStats.map((s) => [s.d, String(s.received), String(s.reported), s.avg === null ? "" : s.avg.toFixed(2), String(s.tg), s.pct === null ? "" : String(s.pct), String(s.late)]), [],
    ["Day", "Received", "Exceeded"], ...daily.map((d) => [d.label, String(d.value), String(d.over)]), [],
    ["Slowest tests", "Patient", "Department", "Hours", "Over by (h)"],
    ...slowest.map(({ t, h }) => [t.name, t.patient, t.department, h.toFixed(2), Math.max(0, h - target(t)).toFixed(2)]),
  ]

  const nav = "rounded-md border bg-white px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50"
  return (
    <div className="space-y-6 text-gray-900">
      <style>{`@media print { .lab-toolbar, aside, nav, header { display: none !important } }`}</style>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">TAT Analytics</h1>
          <p className="text-sm text-gray-600">Turnaround = sample receipt to signed report. Targets: routine {TAT_HOURS.routine}h, emergency {TAT_HOURS.emergency}h, {Object.entries(DEPARTMENT_TAT).map(([d, h]) => `${d.toLowerCase()} ${h}h`).join(", ")}.</p>
        </div>
        <div className="lab-toolbar flex flex-wrap items-center gap-2">
          <Link href={`/lab/tat?month=${shift(month, -1)}`} className={nav}>← Prev</Link>
          <span className="min-w-36 text-center text-base font-semibold">{MONTHS[m - 1]} {y}</span>
          <Link href={`/lab/tat?month=${shift(month, 1)}`} className={nav}>Next →</Link>
          {month !== current && <Link href="/lab/tat" className={nav}>This month</Link>}
          <PrintButton />
          <ExportCsvButton name={`tat-${month}.csv`} rows={csv} />
        </div>
      </div>

      {recv.length === 0 && rows.length === 0 ? (
        <div className="rounded-xl border bg-white p-12 text-center shadow-sm">
          <p className="text-lg font-semibold">No tests in {MONTHS[m - 1]} {y}</p>
          <p className="mt-1 text-sm text-gray-600">Once samples are received this month, turnaround statistics will appear here. Use Prev / Next to look at another month.</p>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi big label="Within target TAT" value={k.pct === null ? "–" : `${k.pct}%`} color={pctColor} sub={<><p className="mt-1 text-xs text-gray-500">{k.within} of {k.judged} tests (reported on time, or exceeded)</p><Delta cur={k.pct} prev={p.pct} pts /></>} />
            <Kpi label="Tests received" value={String(k.received)} sub={<Delta cur={k.received} prev={p.received || null} />} />
            <Kpi label="Reported (signed)" value={String(k.reported)} sub={<Delta cur={k.reported} prev={p.reported || null} />} />
            <Kpi label="Average TAT" value={f1(k.avg)} sub={<Delta cur={k.avg} prev={p.avg} unit="h" lowerBetter />} />
            <Kpi label="Median TAT" value={f1(k.median)} sub={<Delta cur={k.median} prev={p.median} unit="h" lowerBetter />} />
            <Kpi label="90th percentile TAT" value={f1(k.p90)} sub={<Delta cur={k.p90} prev={p.p90} unit="h" lowerBetter />} />
            <Kpi label="Open past target now" value={String(k.lateOpen)} color={k.lateOpen ? C.red : C.green} sub={<p className="mt-1 text-xs text-gray-500">{k.lateOpen ? "needs attention today" : "nothing overdue"}</p>} />
            <Kpi label="Critical results" value={String(k.critical)} color={k.critical ? C.amber : undefined} sub={<Delta cur={k.critical} prev={p.critical || null} lowerBetter />} />
            <Kpi label="Rejected-sample rate" value={f1(k.rejectRate, "%")} color={k.rejectRate && k.rejectRate > 2 ? C.red : undefined} sub={<Delta cur={k.rejectRate} prev={p.rejectRate} unit=" pts" lowerBetter />} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="On time vs exceeded" caption="Share of this month's tests that met their turnaround target, missed it, or are still within their window.">
              <Donut title="Target performance" centre={k.pct === null ? "–" : `${k.pct}%`} slices={[
                { label: "Within target", value: k.within, color: C.green },
                { label: "Exceeded target", value: k.lateSigned + k.lateOpen, color: C.red },
                { label: "Still open (on time)", value: stillOpen, color: C.slate },
              ]} />
            </ChartCard>
            <ChartCard title="Test status mix" caption="Where every test of the month currently sits in the workflow, from collection to dispatch.">
              <Donut title="Status mix" slices={stageMix} />
            </ChartCard>
            <ChartCard title="TAT distribution" caption="How long reported tests took; bars to the right of the dashed line missed the routine target." className="lg:col-span-2">
              <Histogram buckets={buckets} targetIdx={tIdx} targetLabel={`Routine target ${TAT_HOURS.routine}h`} />
            </ChartCard>
            <ChartCard title="Average TAT by department" caption="Departments whose average is above their target (black tick) turn red and need a process review.">
              <TargetBars rows={deptStats.filter((s) => s.avg !== null).map((s) => ({ label: s.d, value: s.avg!, target: s.tg }))} />
            </ChartCard>
            <ChartCard title="Where the time is lost" caption="Average hours from receipt to result entered (technician) versus result to signature (lab head).">
              <StageDelay parts={[
                { label: "Receipt → result entered", hours: toResult ?? 0, color: C.blue, who: "Technician stage" },
                { label: "Result → signature", hours: toSign ?? 0, color: C.violet, who: "Lab head review" },
              ]} />
            </ChartCard>
            <ChartCard title="Daily volume, with exceeded tests" caption="Tests received each day; red part = tests that missed target. Use it to spot bad days at month-end." className="lg:col-span-2">
              <DailyColumns data={daily} />
            </ChartCard>
            <ChartCard title="Weekly summary" caption="Volume and % within target per week of the month." className="lg:col-span-2">
              <WeekBars weeks={weeks} />
            </ChartCard>
          </div>

          <section className="break-inside-avoid overflow-x-auto rounded-xl border bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold">Month-end report by department</h2>
            <p className="mb-3 text-sm text-gray-600">Ready to hand over at month-end: use Export for CSV or Print for PDF.</p>
            <table className="w-full">
              <thead className="border-b bg-gray-50"><tr>{["Department", "Received", "Reported", "Avg TAT", "Target", "% within", "Exceeded"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody className="divide-y">
                {deptStats.map((s) => (
                  <tr key={s.d}>
                    <td className={`${td} font-medium`}>{s.d}</td><td className={td}>{s.received}</td><td className={td}>{s.reported}</td>
                    <td className={td}>{f1(s.avg)}</td><td className={td}>{s.tg}h</td>
                    <td className={`${td} font-semibold`} style={{ color: s.pct === null ? undefined : s.pct >= 90 ? C.green : s.pct >= 75 ? C.amber : C.red }}>{s.pct === null ? "–" : `${s.pct}%`}</td>
                    <td className={`${td} ${s.late ? "font-bold text-red-700" : ""}`}>{s.late}</td>
                  </tr>
                ))}
                {deptStats.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-sm text-gray-500">No received samples this month.</td></tr>}
              </tbody>
            </table>
          </section>

          <section className="break-inside-avoid overflow-x-auto rounded-xl border bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold">Top 10 slowest tests</h2>
            <p className="mb-3 text-sm text-gray-600">The reports that took longest from receipt to signature; review these for root causes.</p>
            <table className="w-full">
              <thead className="border-b bg-gray-50"><tr>{["#", "Patient", "Test", "Department", "Took", "Over by"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody className="divide-y">
                {slowest.map(({ t, h }, i) => {
                  const over = h - target(t)
                  return (
                    <tr key={t.id}>
                      <td className={td}>{i + 1}</td>
                      <td className={td}><Link href={`/lab/test/${t.id}`} className="font-medium hover:underline">{t.patient}</Link></td>
                      <td className={td}>{t.name}</td><td className={td}>{t.department}</td>
                      <td className={td}>{h.toFixed(1)}h</td>
                      <td className={`${td} font-semibold`} style={{ color: over > 0 ? C.red : C.green }}>{over > 0 ? `+${over.toFixed(1)}h` : "on time"}</td>
                    </tr>
                  )
                })}
                {slowest.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-sm text-gray-500">No signed reports yet this month.</td></tr>}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  )
}
