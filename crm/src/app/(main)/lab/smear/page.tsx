import Link from "next/link"
import { getLabUser } from "@/lib/lab/session"
import { STAGE_LABEL, type Stage } from "@/lib/lab/workflow"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { loadRows } from "@/components/lab/operations/data"
import { dateTime } from "@/components/lab/operations/shared"
import { td, th } from "@/components/lab/operations/styles"

export default async function SmearStudiesPage() {
  const user = await getLabUser()
  const rows = (await loadRows(user.name)).filter((r) => /smear/i.test(r.test))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Peripheral Smear Study</h1>
          <p className="text-sm text-muted-foreground">Open a study to type or dictate the description, then review and sign.</p>
        </div>
        <Button nativeButton={false} render={<Link href="/lab/bill-patient">New smear study (bill patient)</Link>} />
      </div>
      <Card>
        <CardContent>
          <table className="w-full text-sm">
            <thead><tr>{["Sample ID", "Patient", "Billed", "Status", "Action"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className={`${td} font-mono text-xs`}>{r.sampleId}</td>
                  <td className={td}><span className="font-semibold">{r.name}</span><span className="block text-xs text-muted-foreground">{r.uhid} · {r.age} {r.gender}</span></td>
                  <td className={td}>{dateTime(r.createdAt)}</td>
                  <td className={td}><Badge variant="secondary">{STAGE_LABEL[r.stage as Stage] ?? r.stage}</Badge></td>
                  <td className={td}>
                    <span className="flex flex-wrap gap-1">
                      <Button size="sm" nativeButton={false} render={<Link href={`/lab/test/${r.id}`}>Open study</Link>} />
                      <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/lab/report/${r.id}`}>Report</Link>} />
                    </span>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">No smear studies yet. Bill a patient for Peripheral Smear Study.</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
