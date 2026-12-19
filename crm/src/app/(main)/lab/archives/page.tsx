import { getLabUser } from "@/lib/lab/session"
import { loadRows } from "@/components/lab/operations/data"
import { ArchivesView } from "@/components/lab/operations/archives-view"

export default async function ArchivesPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const user = await getLabUser()
  const sp = await searchParams
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold tracking-tight">Archives/Dispatched</h1>
      <ArchivesView rows={await loadRows(user.name)} initialOrder={sp.order ?? ""} />
    </div>
  )
}
