import { getLabUser } from "@/lib/lab/session"
import { loadRows } from "@/components/lab/operations/data"
import { TestTable } from "@/components/lab/operations/test-table"

export default async function AdvancedSearchPage() {
  const user = await getLabUser()
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold tracking-tight">Advanced Search</h1>
      <TestTable advanced rows={await loadRows(user.name)} />
    </div>
  )
}
