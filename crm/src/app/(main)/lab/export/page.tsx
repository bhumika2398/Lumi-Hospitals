import { getLabUser } from "@/lib/lab/session"
import { loadRows } from "@/components/lab/operations/data"
import { ExportView } from "@/components/lab/operations/export-view"

export default async function ExportPage() {
  const user = await getLabUser()
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold tracking-tight">Operational Export</h1>
      <ExportView rows={await loadRows(user.name)} />
    </div>
  )
}
