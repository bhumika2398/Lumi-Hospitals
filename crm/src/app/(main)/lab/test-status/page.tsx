import { getLabUser } from "@/lib/lab/session"
import { loadRows } from "@/components/lab/operations/data"
import { TestTable } from "@/components/lab/operations/test-table"

export default async function TestStatusPage() {
  const user = await getLabUser()
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold tracking-tight">Operation / Test Status</h1>
      <TestTable advanced={false} rows={await loadRows(user.name)} />
    </div>
  )
}
