import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { ReportViewer, type Scope } from "@/components/lab/report/report-viewer"
import { SidePanel } from "@/components/lab/report/side-panel"
import { OrderQueue } from "@/components/lab/report/order-queue"
import { TrendSummary } from "@/components/lab/trends"
import { loadTrends } from "@/components/lab/report/data"
import { trendData } from "@/components/lab/report/trend-data"

export default async function LabReportViewerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ view?: string; doc?: string }> }) {
  await getLabUser()
  const { id } = await params
  // picked from the Order Queue: show that order
  const { view, doc } = await searchParams
  const picked = view === "order"
  const test = await prisma.labTest.findUnique({ where: { id }, include: { order: true } })
  if (!test) notFound()
  const orders = await prisma.labOrder.findMany({
    where: { patientId: test.order.patientId },
    orderBy: { createdAt: "desc" },
    include: { tests: { orderBy: { createdAt: "asc" }, include: { events: { orderBy: { at: "desc" }, take: 1 } } } },
  })
  const all = orders.flatMap((o) => o.tests)
  const trends = await loadTrends(test.order.patientId)
  const scope = (key: string, label: string, tests: typeof all): Scope => {
    const saved = tests.filter((t) => t.reportId).slice(0, 40)
    return {
      key,
      label,
      ids: saved.map((t) => t.id),
      printed: saved.length > 0 && saved.every((t) => t.printedAt),
      canSubmit: saved.some((t) => t.stage === "SIGNED" || ((t.stage === "PARTIAL" || t.stage === "COMPLETED") && !t.submittedAt)),
    }
  }
  const scopes = [
    scope("latest", "Latest Order", orders[0].tests),
    scope("current", "This Order", orders.find((o) => o.id === test.orderId)!.tests),
    scope("test", "This Test", all.filter((t) => t.id === id)),
  ]
  const icu = orders.some((o) => o.patientType === "ICU") && all.length > 1
  const version = Math.max(0, ...all.flatMap((t) => t.events.map((e) => e.at.getTime())))

  return (
    <ReportViewer
      key={`${id}-${picked}-${doc}`}
      initialDoc={["v2", "compact", "report", "smart"].includes(doc ?? "") ? doc : undefined}
      patientId={test.order.patientId}
      testId={id}
      scopes={scopes}
      initialScope={picked ? "current" : orders[0].id === test.orderId ? "latest" : "test"}
      queue={<OrderQueue orders={orders} activeId={test.orderId} />}
      summary={trends && <TrendSummary about={trends.about} rows={trendData(trends.draws).rows} />}
      icu={icu}
      version={version}
      side={<SidePanel testId={id} />}
    />
  )
}
