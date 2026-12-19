import Link from "next/link"
import { getLabUser } from "@/lib/lab/session"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { loadRows } from "@/components/lab/operations/data"
import { dateTime, groupBy, matches } from "@/components/lab/operations/shared"
import { td, th } from "@/components/lab/operations/styles"

const RESULTED = ["PARTIAL", "COMPLETED", "SIGNED", "DISPATCHED"]
const TYPES = [["v2", "Trend Report V2"], ["compact", "Compact V2"], ["report", "Trends Report"]]

export default async function PatientTrendsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await getLabUser()
  const q = (await searchParams).q?.trim() ?? ""
  const rows = (await loadRows(user.name)).filter((r) => RESULTED.includes(r.stage) && matches(r, q))
  const patients = groupBy(rows, (r) => r.patientId).map(([id, tests]) => ({ id, tests, latest: [...tests].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] }))
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Patient Trends</h1>
        <p className="text-sm text-muted-foreground">Pick a patient to see how their results change across visits.</p>
      </div>
      <form className="lab-toolbar flex gap-2">
        <Input name="q" defaultValue={q} placeholder="Patient name, ID, phone or sample ID" aria-label="Search patient" />
        <Button type="submit">Search</Button>
      </form>
      <Card>
        <CardContent>
          <table className="w-full text-sm">
            <thead><tr>{["Patient", "Tests with results", "Last visit", "Open trends"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {patients.map(({ id, tests, latest }) => (
                <tr key={id}>
                  <td className={td}><Link href={`/lab/patient/${id}?tab=trends`} className="font-semibold hover:underline">{latest.name}</Link><span className="block text-xs text-muted-foreground">{latest.uhid} · {latest.age} {latest.gender}</span></td>
                  <td className={td}>{[...new Set(tests.map((t) => t.test))].join(", ")}</td>
                  <td className={td}>{dateTime(latest.createdAt)}</td>
                  <td className={td}>
                    <span className="flex flex-wrap gap-1">
                      {TYPES.map(([type, label]) => <Button key={type} size="sm" variant={type === "v2" ? "default" : "outline"} nativeButton={false} render={<Link href={`/lab/report/${latest.id}?doc=${type}`}>{label}</Link>} />)}
                    </span>
                  </td>
                </tr>
              ))}
              {patients.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-muted-foreground">No patient with results matches.</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
