import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { patientDisplayName } from "@/lib/format"
import { CRITICAL_LIMITS, MICROBIOLOGY_ALERTS } from "@/lib/lab/critical"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { CallButton } from "@/components/lab/critical/call-button"
import { td, th } from "@/components/lab/operations/styles"

const TABS = [["pending", "To inform"], ["log", "Critical value log"], ["month", "Monthly report"], ["limits", "Critical limits"]] as const
const IST = "Asia/Kolkata"
const dateOf = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: IST, day: "2-digit", month: "short", year: "numeric" })
const timeOf = (d: Date) => d.toLocaleTimeString("en-IN", { timeZone: IST, hour: "2-digit", minute: "2-digit", hour12: true })
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "-")
const mins = (a: Date, b: Date) => Math.max(0, Math.round((b.getTime() - a.getTime()) / 60_000))
const avg = (v: number[]) => (v.length ? `${Math.round(v.reduce((s, x) => s + x, 0) / v.length)} min` : "-")

function Table({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm">
        <thead className="bg-muted/50"><tr>{head.map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={head.length} className="p-6 text-center text-muted-foreground">{empty}</td></tr>}
          {rows.map((r, i) => <tr key={i} className="border-t">{r.map((c, j) => <td key={j} className={td}>{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  )
}

export default async function CriticalPage({ searchParams }: { searchParams: Promise<{ tab?: string; month?: string }> }) {
  const user = await getLabUser()
  const sp = await searchParams
  const tab = TABS.find(([k]) => k === sp.tab)?.[0] ?? "pending"
  const thisMonth = new Date().toLocaleDateString("sv-SE", { timeZone: IST }).slice(0, 7)
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month ?? "") ? sp.month! : thisMonth
  const start = new Date(`${month}-01T00:00:00+05:30`)
  const next = new Date(start.getTime() + 32 * 86_400_000)
  const end = new Date(`${next.toLocaleDateString("sv-SE", { timeZone: IST }).slice(0, 7)}-01T00:00:00+05:30`)

  const include = { test: { include: { order: { include: { patient: true } } } } }
  const [pendingAlerts, loggedAlerts, monthAlerts, heads] = await Promise.all([
    tab === "pending" ? prisma.criticalAlert.findMany({ where: { calledAt: null, test: { stage: { notIn: ["CANCELLED", "REJECTED"] } } }, include, orderBy: { detectedAt: "asc" }, take: 300 }) : [],
    tab === "log" ? prisma.criticalAlert.findMany({ where: { calledAt: { not: null } }, include, orderBy: { calledAt: "desc" }, take: 300 }) : [],
    tab === "month" ? prisma.criticalAlert.findMany({ where: { detectedAt: { gte: start, lt: end } }, include, orderBy: { detectedAt: "asc" } }) : [],
    prisma.user.findMany({ where: { role: "LAB_HEAD", active: true }, select: { name: true } }),
  ])
  const headNames = heads.map((h) => h.name)
  const me = headNames.includes(user.name) ? user.name : (headNames[0] ?? user.name)
  const who = (a: (typeof pendingAlerts)[number]) => patientDisplayName(a.test.order.patient)
  const patientCell = (a: (typeof pendingAlerts)[number]) => (
    <span><Link className="font-medium underline" href={`/lab/patient/${a.test.order.patientId}`}>{who(a)}</Link><span className="block text-xs text-muted-foreground">{a.test.order.patient.uhid}</span></span>
  )

  // monthly figures
  const called = monthAlerts.filter((a) => a.calledAt)
  const within15 = called.filter((a) => mins(a.detectedAt, a.calledAt!) <= 15)
  const spread = <K extends string>(key: (a: (typeof monthAlerts)[number]) => K | null) => {
    const m = new Map<K, typeof monthAlerts>()
    for (const a of monthAlerts) { const k = key(a); if (k) m.set(k, [...(m.get(k) ?? []), a]) }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length)
  }
  const byAnalyte = spread((a) => a.analyte)
  const byDept = spread((a) => a.department)
  const byTo = spread((a) => a.informedTo)

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Critical Value Data</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          A result beyond the hospital&apos;s critical limits is flagged automatically when it is saved. The doctor must be informed immediately (within 15 minutes): log who informed whom, when, and the read-back here.
        </p>
      </div>
      <nav className="flex flex-wrap gap-1 border-b">
        {TABS.map(([k, label]) => (
          <Link key={k} href={`/lab/critical?tab=${k}`} className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            {label}{k === "pending" && pendingAlerts.length > 0 && <Badge variant="destructive">{pendingAlerts.length}</Badge>}
          </Link>
        ))}
      </nav>

      {tab === "pending" && (
        <Table
          head={["Patient", "Test", "Value", "Critical limit", "Found at", ""]}
          empty="No critical value is waiting to be informed."
          rows={pendingAlerts.map((a) => [
            patientCell(a),
            <span key="t"><Link className="hover:underline" href={`/lab/test/${a.testId}`}>{a.analyte}</Link><span className="block text-xs text-muted-foreground">{a.test.name}</span></span>,
            <b key="v" className="text-destructive">{a.value} {a.unit ?? ""}</b>,
            a.limitText,
            <span key="d">{dateOf(a.detectedAt)}<span className="block text-xs text-muted-foreground">{timeOf(a.detectedAt)}</span></span>,
            <CallButton key="c" alert={{ id: a.id, patient: who(a), analyte: a.analyte, value: a.value }} heads={headNames} me={me} />,
          ])}
        />
      )}

      {tab === "log" && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <ExportCsvButton name="critical-value-log.csv" rows={[
              ["Patient", "UHID", "Test", "Value", "Informed by", "Informed to", "Date", "Time", "Read back"],
              ...loggedAlerts.map((a) => [who(a), a.test.order.patient.uhid, a.analyte, `${a.value} ${a.unit ?? ""}`.trim(), a.informedBy ?? "", a.informedTo ?? "", dateOf(a.calledAt!), timeOf(a.calledAt!), a.readBack ? "Yes" : "No"]),
            ]} />
          </div>
          <Table
            head={["Test", "Value", "Informed by", "Informed to", "Date", "Time", "Read back", "Patient", ""]}
            empty="No critical value has been informed yet."
            rows={loggedAlerts.map((a) => [
              a.analyte,
              <b key="v" className="text-destructive">{a.value} {a.unit ?? ""}</b>,
              a.informedBy,
              <span key="to">{a.informedTo}{a.informedRole && <span className="block text-xs text-muted-foreground">{a.informedRole}</span>}</span>,
              dateOf(a.calledAt!),
              timeOf(a.calledAt!),
              <Badge key="r" variant={a.readBack ? "default" : "outline"}>{a.readBack ? "Yes" : "No"}</Badge>,
              patientCell(a),
              <CallButton key="c" done alert={{ id: a.id, patient: who(a), analyte: a.analyte, value: a.value }} heads={headNames} me={me} />,
            ])}
          />
        </div>
      )}

      {tab === "month" && (
        <div className="space-y-4 print:space-y-3">
          <form className="flex flex-wrap items-end gap-2 text-xs print:hidden">
            <input type="hidden" name="tab" value="month" />
            <label className="space-y-1 font-medium">Month<Input type="month" name="month" defaultValue={month} className="w-44" /></label>
            <Button type="submit">Show</Button>
            <ExportCsvButton name={`critical-values-${month}.csv`} rows={[
              ["Date", "Time found", "Patient", "UHID", "Test", "Value", "Limit", "Informed by", "Informed to", "Call date", "Call time", "Minutes to inform", "Read back"],
              ...monthAlerts.map((a) => [dateOf(a.detectedAt), timeOf(a.detectedAt), who(a), a.test.order.patient.uhid, a.analyte, `${a.value} ${a.unit ?? ""}`.trim(), a.limitText, a.informedBy ?? "", a.informedTo ?? "", a.calledAt ? dateOf(a.calledAt) : "", a.calledAt ? timeOf(a.calledAt) : "", a.calledAt ? String(mins(a.detectedAt, a.calledAt)) : "", a.calledAt ? (a.readBack ? "Yes" : "No") : ""]),
            ]} />
          </form>
          <h2 className="text-lg font-semibold">Critical values, {start.toLocaleDateString("en-IN", { timeZone: IST, month: "long", year: "numeric" })}</h2>
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {([
              ["Critical values", String(monthAlerts.length)],
              ["Informed", `${called.length} (${pct(called.length, monthAlerts.length)})`],
              ["Not informed", String(monthAlerts.length - called.length)],
              ["Within 15 minutes", pct(within15.length, called.length)],
              ["Read back", pct(called.filter((a) => a.readBack).length, called.length)],
              ["Average time to inform", avg(called.map((a) => mins(a.detectedAt, a.calledAt!)))],
            ] as const).map(([l, v]) => <Card key={l}><CardContent><p className="text-xs text-muted-foreground">{l}</p><p className="text-lg font-semibold">{v}</p></CardContent></Card>)}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="space-y-1">
              <h3 className="font-semibold">By test</h3>
              <Table head={["Test", "Count", "Informed", "Average time"]} empty="No critical values this month." rows={byAnalyte.map(([k, v]) => [k, v.length, v.filter((a) => a.calledAt).length, avg(v.filter((a) => a.calledAt).map((a) => mins(a.detectedAt, a.calledAt!)))])} />
            </section>
            <section className="space-y-1">
              <h3 className="font-semibold">By department</h3>
              <Table head={["Department", "Count", "Informed"]} empty="-" rows={byDept.map(([k, v]) => [k, v.length, v.filter((a) => a.calledAt).length])} />
              <h3 className="pt-2 font-semibold">Informed to</h3>
              <Table head={["Doctor", "Count"]} empty="-" rows={byTo.map(([k, v]) => [k, v.length])} />
            </section>
          </div>
          <section className="space-y-1">
            <h3 className="font-semibold">All critical values</h3>
            <Table
              head={["Date", "Patient", "Test", "Value", "Informed by", "Informed to", "Call time", "Minutes", "Read back"]}
              empty="No critical values this month."
              rows={monthAlerts.map((a) => [dateOf(a.detectedAt), patientCell(a), a.analyte, `${a.value} ${a.unit ?? ""}`, a.informedBy ?? <Badge key="n" variant="destructive">Not informed</Badge>, a.informedTo ?? "-", a.calledAt ? `${dateOf(a.calledAt)} ${timeOf(a.calledAt)}` : "-", a.calledAt ? mins(a.detectedAt, a.calledAt) : "-", a.calledAt ? (a.readBack ? "Yes" : "No") : "-"])}
            />
          </section>
          <p className="text-xs text-muted-foreground print:hidden">Use your browser&apos;s Print (Ctrl+P) to print or save this report as PDF.</p>
        </div>
      )}

      {tab === "limits" && (
        <div className="space-y-5">
          <p className="text-sm text-muted-foreground">Only these results are ever critical. They are checked automatically for every patient, on the day of the test.</p>
          <Table
            head={["Analyte", "Applies to", "Critical value", "Unit", "Policy"]}
            empty="-"
            rows={CRITICAL_LIMITS.map((l) => [l.analyte, l.age ? "By age" : "Any age", <b key="t">{l.text}</b>, l.unit || "-", "Inform immediately (within 15 minutes)"])}
          />
          <section className="space-y-1">
            <h2 className="font-semibold">Microbiology alert values</h2>
            <p className="text-sm text-muted-foreground">These are findings, so the lab marks them with <b>Critical</b> on the test (Worklist). They then appear under &quot;To inform&quot; like the others.</p>
            <Table head={["Test name", "Critical / alert value"]} empty="-" rows={MICROBIOLOGY_ALERTS.map(([a, b]) => [a, b])} />
          </section>
        </div>
      )}
    </div>
  )
}
