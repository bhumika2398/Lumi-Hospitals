import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { WORKLIST_FILTERS } from "@/lib/lab/workflow"
import { LiveRefresh } from "@/components/dashboard/live-refresh"
import { loadRows } from "@/components/lab/operations/data"
import { unique } from "@/components/lab/operations/shared"
import { WorklistView, type WorklistViewKind } from "@/components/lab/operations/worklist-view"

export default async function WorklistPage({ searchParams }: { searchParams: Promise<{ status?: string; view?: string }> }) {
  const user = await getLabUser()
  const sp = await searchParams
  const filter = WORKLIST_FILTERS.find((f) => f.key === sp.status) ?? WORKLIST_FILTERS[0]
  const view: WorklistViewKind = sp.view === "test" || sp.view === "instrument" ? sp.view : "patient"
  const [all, registered] = await Promise.all([loadRows(user.name), prisma.labRecord.findMany({ where: { kind: "instruments" } })])
  // instruments registered under Instrument Management, plus any already used on a test
  const names = registered.map((r) => {
    const d = r.data as Record<string, unknown> | null
    const n = d?.name ?? d?.instrument ?? d?.instrumentName
    return typeof n === "string" ? n : ""
  })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{filter.label}</h1>
        <LiveRefresh />
      </div>
      {filter.key === "auto" && <p className="text-sm font-medium text-foreground/80">No report is approved automatically: every report waits for the lab head in Pending Approvals.</p>}
      <WorklistView
        key={`${filter.key}-${view}`}
        rows={all.filter((r) => r.lists.includes(filter.key))}
        status={filter.key}
        view={view}
        me={user.name}
        instruments={unique([...names, ...all.map((r) => r.instrument)])}
      />
    </div>
  )
}
