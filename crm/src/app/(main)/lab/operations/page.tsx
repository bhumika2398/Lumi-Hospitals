import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { STAGE_LABEL, type Stage } from "@/lib/lab/workflow"
import { Badge } from "@/components/ui/badge"
import { Empty, Kpi, Section, type Tone } from "@/components/lab/dash"
import { Activity, AlarmClock, Ban, Building2, CalendarCheck, CheckCircle2, ClipboardList, History, Hourglass, Inbox, PenLine, PieChart, Send, Siren, TestTube, Workflow, XCircle, type LucideIcon } from "lucide-react"
import { LiveRefresh } from "@/components/dashboard/live-refresh"
import { patientDisplayName } from "@/lib/format"
import { loadRows } from "@/components/lab/operations/data"
import { dateTime, dayLabel, groupBy, istDay, type OpRow } from "@/components/lab/operations/shared"
import { TatBadge } from "@/components/lab/operations/ui"
import { td, th } from "@/components/lab/operations/styles"

const OPEN = ["BOOKED", "COLLECTED", "ACCESSIONED", "PARTIAL", "COMPLETED", "SIGNED"]
const STAGE_LINK: Record<Stage, string> = {
  BOOKED: "/lab/accession?tab=collection",
  COLLECTED: "/lab/accession?tab=pending",
  ACCESSIONED: "/lab/worklist?status=incomplete",
  PARTIAL: "/lab/worklist?status=partial",
  COMPLETED: "/lab/worklist?status=completed",
  SIGNED: "/lab/worklist?status=signed",
  DISPATCHED: "/lab/archives",
  REJECTED: "/lab/accession?tab=rejected",
  CANCELLED: "/lab/worklist?status=cancelled",
}

const STAGE_ICON: Record<Stage, [LucideIcon, Tone]> = {
  BOOKED: [ClipboardList, "amber"],
  COLLECTED: [TestTube, "amber"],
  ACCESSIONED: [Hourglass, "blue"],
  PARTIAL: [PieChart, "blue"],
  COMPLETED: [CheckCircle2, "teal"],
  SIGNED: [PenLine, "violet"],
  DISPATCHED: [Send, "green"],
  REJECTED: [XCircle, "red"],
  CANCELLED: [Ban, "slate"],
}
/** The journey of a sample, in order; rejected and cancelled sit apart. */
const FLOW: Stage[] = ["BOOKED", "COLLECTED", "ACCESSIONED", "PARTIAL", "COMPLETED", "SIGNED", "DISPATCHED"]

function TestList({ icon, title, items, empty, href }: { icon: LucideIcon; title: string; items: OpRow[]; empty: string; href: string }) {
  return (
    <Section icon={icon} title={`${title} (${items.length})`} action={<Link href={href} className="text-primary hover:underline">View all</Link>}>
      {items.length === 0 ? (
        <Empty text={empty} />
      ) : (
        <ul className="divide-y text-sm">
          {items.slice(0, 8).map((r) => (
            <li key={r.id}>
              <Link href={`/lab/test/${r.id}`} className="flex items-center justify-between gap-3 py-2 hover:bg-muted/40">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{r.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{r.test} · <span className="font-mono">{r.sampleId}</span> · {STAGE_LABEL[r.stage as Stage]}</span>
                </span>
                {r.tatLeft !== null && <span className="shrink-0"><TatBadge min={r.tatLeft} /></span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

export default async function OperationsPage() {
  const user = await getLabUser()
  const [rows, events] = await Promise.all([
    loadRows(user.name),
    prisma.labEvent.findMany({ orderBy: { at: "desc" }, take: 25, include: { test: { include: { order: { include: { patient: true } } } } } }),
  ])
  const today = istDay(new Date())
  const todayCount = (get: (r: OpRow) => string | null) => rows.filter((r) => {
    const d = get(r)
    return !!d && istDay(d) === today
  }).length
  const done: [string, number, string][] = [
    ["Billed", todayCount((r) => r.createdAt), "/lab/test-status"],
    ["Collected", todayCount((r) => r.collectedAt), "/lab/accession?tab=pending"],
    ["Received", todayCount((r) => r.receivedAt), "/lab/accession?tab=accessed"],
    ["Completed", todayCount((r) => r.completedAt), "/lab/worklist?status=completed"],
    ["Signed", todayCount((r) => r.signedAt), "/lab/worklist?status=signed"],
    ["Dispatched", todayCount((r) => r.dispatchedAt), "/lab/archives"],
  ]
  const open = rows.filter((r) => OPEN.includes(r.stage))
  const departments = groupBy(open, (r) => r.department).sort((a, b) => b[1].length - a[1].length)
  const max = Math.max(1, ...departments.map(([, g]) => g.length))
  const late = rows.filter((r) => (r.tatLeft ?? 0) < 0).sort((a, b) => a.tatLeft! - b.tatLeft!)
  const urgent = open.filter((r) => r.emergency)

  const count = (stage: Stage) => rows.filter((r) => r.stage === stage).length
  const doneStyle: [LucideIcon, Tone][] = [[ClipboardList, "amber"], [TestTube, "amber"], [Inbox, "blue"], [CheckCircle2, "teal"], [PenLine, "violet"], [Send, "green"]]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Operations Dashboard</h1>
          <p className="text-sm text-muted-foreground">Today, {dayLabel(new Date())}</p>
        </div>
        <LiveRefresh />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Activity} tone="blue" label="Open tests" value={open.length} href="/lab/worklist?status=all" />
        <Kpi icon={AlarmClock} tone="red" label="TAT exceeded" value={late.length} href="/lab/worklist?status=tat" />
        <Kpi icon={Siren} tone="amber" label="Emergencies" value={urgent.length} href="/lab/worklist?status=emergency" />
        <Kpi icon={PenLine} tone="violet" label="Waiting for approval" value={count("COMPLETED")} href="/lab/worklist?status=completed" />
      </div>

      <Section icon={CalendarCheck} title="Done today">
        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {done.map(([label, value, href], i) => <Kpi key={label} icon={doneStyle[i][0]} tone={doneStyle[i][1]} label={label} value={value} href={href} />)}
        </div>
      </Section>

      <Section icon={Workflow} title="Current queue by stage" note="from billing to dispatch">
        <ol className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {FLOW.map((s, i) => <li key={s}><Kpi icon={STAGE_ICON[s][0]} tone={STAGE_ICON[s][1]} label={`${i + 1}. ${STAGE_LABEL[s]}`} value={count(s)} href={STAGE_LINK[s]} /></li>)}
        </ol>
        <div className="mt-3 grid gap-3 border-t pt-3 sm:grid-cols-3 lg:grid-cols-4">
          {(["REJECTED", "CANCELLED"] as Stage[]).map((s) => <Kpi key={s} icon={STAGE_ICON[s][0]} tone={STAGE_ICON[s][1]} label={STAGE_LABEL[s]} value={count(s)} href={STAGE_LINK[s]} />)}
        </div>
      </Section>

      <Section icon={Building2} title="Department load (open tests)">
        {departments.length === 0 ? (
          <Empty text="No open tests." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {departments.map(([name, g]) => {
              const overdue = g.filter((r) => (r.tatLeft ?? 0) < 0).length
              return (
                <div key={name} className="rounded-lg border p-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-bold">{name}</p>
                    <p className="text-lg font-bold tabular-nums">{g.length} <span className="text-xs font-semibold text-muted-foreground">open</span></p>
                  </div>
                  <div className="mt-1.5 h-2 rounded bg-muted"><div className="h-2 rounded bg-primary" style={{ width: `${(g.length / max) * 100}%` }} /></div>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-semibold">
                    <span className="rounded border px-1.5 py-0.5">Pending approval {g.filter((r) => r.stage === "COMPLETED").length}</span>
                    <span className="rounded border px-1.5 py-0.5">Emergency {g.filter((r) => r.emergency).length}</span>
                    <span className={overdue ? "rounded bg-red-600 px-1.5 py-0.5 text-white" : "rounded border px-1.5 py-0.5"}>TAT exceeded {overdue}</span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Section>

      <div className="grid gap-4 xl:grid-cols-2">
        <TestList icon={AlarmClock} title="TAT Exceeded" items={late} empty="Nothing is overdue." href="/lab/worklist?status=tat" />
        <TestList icon={Siren} title="Emergencies" items={urgent} empty="No open emergencies." href="/lab/worklist?status=emergency" />
      </div>

      <Section icon={History} title="Recent activity" note={`last ${events.length}`}>
        {events.length === 0 ? (
          <Empty text="No activity yet." />
        ) : (
          <div>
            <table className="w-full text-sm">
              <thead><tr>{["When", "Step", "Patient", "Test", "By"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id}>
                    <td className={`${td} whitespace-nowrap`}>{dateTime(e.at)}</td>
                    <td className={td}><Badge variant="secondary" className="capitalize">{e.action}</Badge></td>
                    <td className={td}><Link href={`/lab/sample-tracking?id=${e.test.sampleId}`} className="font-semibold hover:underline">{patientDisplayName(e.test.order.patient)}</Link></td>
                    <td className={td}>{e.test.name}</td>
                    <td className={td}>{e.byName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  )
}
