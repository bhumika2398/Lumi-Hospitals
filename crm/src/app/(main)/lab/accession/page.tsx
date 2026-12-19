import Link from "next/link"
import { getLabUser } from "@/lib/lab/session"
import { isLabHead } from "@/lib/lab/workflow"
import { LiveRefresh } from "@/components/dashboard/live-refresh"
import { loadRows } from "@/components/lab/operations/data"
import { AccessionView, type AccessionTab } from "@/components/lab/operations/accession-view"

const TABS: [string, string, string, string[]][] = [
  ["pending", "Pending Accession", "/lab/accession?tab=pending", ["BOOKED", "COLLECTED"]],
  ["collection", "Pending Collection", "/lab/accession?tab=collection", ["BOOKED"]],
  ["accessed", "Accessed", "/lab/accession?tab=accessed", ["ACCESSIONED", "PARTIAL", "COMPLETED", "SIGNED", "DISPATCHED"]],
  ["rejected", "Rejected Samples", "/lab/accession?tab=rejected", ["REJECTED"]],
  ["advanced", "Advanced Search", "/lab/advanced-search", []],
]

const TITLES: Record<AccessionTab, string> = { pending: "Pending Accession", collection: "Pending Collection", accessed: "Accessed", rejected: "Rejected Samples" }

export default async function AccessionPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await getLabUser()
  const sp = await searchParams
  const tab: AccessionTab = sp.tab && Object.hasOwn(TITLES, sp.tab) ? (sp.tab as AccessionTab) : "pending"
  const head = isLabHead(user.role)
  const rows = await loadRows(user.name)
  // counted per tube, like the list below; Advanced Search covers every sample
  const count = (stages: string[]) => new Set(rows.filter((r) => !stages.length || stages.includes(r.stage)).map((r) => r.sampleId)).size

  return (
    <div className="space-y-3">
      <nav aria-label="Accession lists" className="flex flex-wrap gap-1 rounded-lg border-2 bg-muted p-1">
        {TABS.map(([key, label, href, stages]) => (
          <Link key={key} href={href} aria-current={key === tab ? "page" : undefined} className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold ${key === tab ? "bg-primary text-primary-foreground" : "bg-background text-foreground hover:bg-muted"}`}>
            {label}
            <span className={`rounded-full px-2 text-xs font-bold ${key === tab ? "bg-background text-foreground" : "bg-foreground text-background"}`}>{count(stages)}</span>
          </Link>
        ))}
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{TITLES[tab]}</h1>
        <LiveRefresh />
      </div>
      {!head && <p className="text-sm font-medium text-foreground/80">Samples are received and rejected by the lab head. You can collect samples and print labels.</p>}
      <AccessionView key={tab} tab={tab} head={head} rows={rows} />
    </div>
  )
}
