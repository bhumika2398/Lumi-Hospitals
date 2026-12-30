import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { patientDisplayName } from "@/lib/format"
import { isLabHead } from "@/lib/lab/workflow"
import { Badge } from "@/components/ui/badge"
import { td, th } from "@/components/lab/operations/styles"
import { OutsideReportForm, OutsourcedPriceList, ReceiveButton, SendOutForm } from "@/components/lab/referral/referral-forms"

const OPEN = ["BOOKED", "COLLECTED", "ACCESSIONED"]
const include = { order: { include: { patient: true } }, events: { orderBy: { at: "desc" as const } } }
const fmt = (d: Date | null | undefined) => (d ? d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "-")
const STATUS: Record<string, [string, "secondary" | "outline" | "default"]> = {
  ACCESSIONED: ["Enter values", "secondary"], PARTIAL: ["Being entered", "secondary"], COMPLETED: ["Needs signature", "outline"], SIGNED: ["Signed: release", "default"], DISPATCHED: ["Released", "outline"],
}
const TABS = [["sent", "1. Send to outsourced lab"], ["received", "2. Reports received"], ["new", "Walk-in outside report"], ["prices", "Outsourced tests & prices"]] as const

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

export default async function ReferralPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await getLabUser()
  const outsourced = (await prisma.rateItem.findMany({ where: { category: "OUTSOURCED", active: true }, orderBy: { name: "asc" } })).map((r) => ({ id: r.id, name: r.name, price: Number(r.price) }))
  const sp = await searchParams
  const tab = TABS.find(([k]) => k === sp.tab)?.[0] ?? "sent"
  const [ready, outstanding, back, labs] = await Promise.all([
    tab === "sent" ? prisma.labTest.findMany({ where: { outsourcedTo: null, stage: { in: OPEN } }, include, orderBy: { createdAt: "desc" }, take: 150 }) : [],
    prisma.labTest.findMany({ where: { outsourced: true, stage: { in: OPEN }, events: { some: { action: "Sent to referral lab" } } }, include, orderBy: { createdAt: "desc" }, take: 150 }),
    prisma.labTest.findMany({ where: { outsourced: true, OR: [{ stage: { notIn: [...OPEN, "CANCELLED", "REJECTED"] } }, { events: { some: { action: { in: ["Report received from outside lab", "Report received from referral lab"] } } } }] }, include, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.labTest.findMany({ where: { outsourcedTo: { not: null } }, select: { outsourcedTo: true }, distinct: ["outsourcedTo"], take: 50 }),
  ])
  const who = (t: { order: { patient: Parameters<typeof patientDisplayName>[0] } }) => patientDisplayName(t.order.patient)
  const counts: Record<string, number> = { new: 0, received: back.filter((t) => t.stage !== "DISPATCHED").length, sent: outstanding.length }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Outsourced Lab Reports</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Tests Lumi does not run itself. Bill the patient here at Lumi (organisation: Outsourced Labs), take the sample, send it to the other lab, and when their report comes back enter it under the patient, then the doctor reviews, signs and releases it. These reports print without the Lumi letterhead.
        </p>
      </div>

      <nav className="flex flex-wrap gap-1 border-b">
        {TABS.map(([k, label]) => (
          <Link key={k} href={`/lab/referral?tab=${k}`} className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            {label}{counts[k] > 0 && <Badge variant="secondary">{counts[k]}</Badge>}
          </Link>
        ))}
      </nav>

      {tab === "new" && <OutsideReportForm tests={outsourced.map((t) => ({ key: t.id, title: t.name, price: t.price }))} />}
      {tab === "prices" && <OutsourcedPriceList items={outsourced} canEdit={isLabHead(user.role)} />}

      {tab === "received" && (
        <Table
          head={["Patient", "Test", "Outside lab", "Status", ""]}
          empty="No outside reports yet."
          rows={back.map((t) => [
            <span key="p">{who(t)} <span className="text-muted-foreground">({t.order.patient.uhid})</span></span>,
            t.name,
            t.outsourcedTo,
            <Badge key="s" variant={STATUS[t.stage]?.[1] ?? "outline"}>{STATUS[t.stage]?.[0] ?? t.stage}</Badge>,
            <Link key="o" className="font-semibold text-primary underline" href={`/lab/test/${t.id}`}>Open</Link>,
          ])}
        />
      )}

      {tab === "sent" && (
        <div className="space-y-6">
          <section className="space-y-2">
            <h2 className="font-semibold">Send samples to the outsourced lab</h2>
            <p className="text-sm text-muted-foreground">Billed outsourced tests whose sample is going to another lab. Tick the tests, name the lab and send.</p>
            <SendOutForm
              tests={ready.map((t) => ({ id: t.id, patient: who(t), uhid: t.order.patient.uhid, test: t.name, sampleId: t.sampleId, stage: t.stage }))}
              labs={labs.map((l) => l.outsourcedTo!).filter(Boolean)}
            />
          </section>
          <section className="space-y-2">
            <h2 className="font-semibold">Waiting for the outsourced lab&apos;s report ({outstanding.length})</h2>
            <p className="text-sm text-muted-foreground">When their report reaches Lumi, click <b>Report received</b>. The test moves to Pending Reports for the values to be entered, reviewed, signed and released.</p>
            <Table
              head={["Patient", "Test", "Sample", "Referral lab", "Sent on", ""]}
              empty="Nothing is waiting at a referral lab."
              rows={outstanding.map((t) => [
                <span key="p">{who(t)} <span className="text-muted-foreground">({t.order.patient.uhid})</span></span>,
                t.name,
                <span key="s" className="font-mono text-xs">{t.sampleId}</span>,
                t.outsourcedTo,
                fmt(t.events.find((e) => e.action === "Sent to referral lab")?.at),
                <ReceiveButton key="r" id={t.id} />,
              ])}
            />
          </section>
        </div>
      )}
    </div>
  )
}
