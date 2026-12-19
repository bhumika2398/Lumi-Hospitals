import { prisma } from "@/lib/prisma"
import type { Prisma } from "@/generated/prisma/client"
import { getLabUser } from "@/lib/lab/session"
import { loadRows } from "@/components/lab/operations/data"
import { CalloutsView } from "@/components/lab/operations/callouts-view"

export default async function CalloutsPage() {
  const user = await getLabUser()
  const where: Prisma.LabTestWhereInput = { stage: { notIn: ["CANCELLED", "REJECTED"] }, OR: [{ critical: true }, { report: { labResults: { some: { flag: "CRITICAL" } } } }] }
  const [rows, tests] = await Promise.all([
    loadRows(user.name, where),
    prisma.labTest.findMany({
      where,
      select: { id: true, report: { select: { labResults: true } }, events: { where: { action: "Critical callout" }, orderBy: { at: "desc" } } },
    }),
  ])
  const byId = new Map(tests.map((t) => [t.id, t]))
  const items = rows
    .map((row) => {
      const t = byId.get(row.id)
      return {
        row,
        values: (t?.report?.labResults ?? []).filter((r) => r.flag !== "NORMAL").map((r) => `${r.testName}: ${r.value} ${r.unit ?? ""}${r.referenceRange ? ` (ref ${r.referenceRange})` : ""}`),
        calls: (t?.events ?? []).map((e) => ({ id: e.id, at: e.at.toISOString(), detail: e.detail ?? "", by: e.byName })),
      }
    })
    // calls still to be made come first
    .sort((a, b) => Number(a.calls.length > 0) - Number(b.calls.length > 0))

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold tracking-tight">Critical Callout Worklist</h1>
      <CalloutsView items={items} />
    </div>
  )
}
