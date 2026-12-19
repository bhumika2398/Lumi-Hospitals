import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { STAGE_LABEL, type Stage } from "@/lib/lab/workflow"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { patientDisplayName } from "@/lib/format"
import { td, th } from "@/components/lab/operations/styles"
import { dateTime, groupBy } from "@/components/lab/operations/shared"

const include = { order: { include: { patient: true } }, events: { orderBy: { at: "asc" as const } } }

export default async function SampleTrackingPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  await getLabUser()
  const id = ((await searchParams).id ?? "").trim()
  const tests = id ? await prisma.labTest.findMany({ where: { OR: [{ sampleId: id }, { order: { orderNo: { equals: id, mode: "insensitive" } } }] }, include, take: 100 }) : []
  const recent = id ? [] : await prisma.labTest.findMany({ include, orderBy: { createdAt: "desc" }, take: 60 })

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold tracking-tight">Sample Tracking</h1>
      <form className="flex gap-2">
        <Input key={id} name="id" defaultValue={id} autoFocus placeholder="Scan sample ID (or type an order number)" aria-label="Sample ID" />
        <Button type="submit">Track</Button>
        {id && <Button variant="outline" nativeButton={false} render={<Link href="/lab/sample-tracking">Clear</Link>} />}
      </form>
      {id && tests.length === 0 && <p className="text-sm font-medium text-foreground/80">No sample or order found for {id}.</p>}
      {groupBy(tests, (t) => t.sampleId).map(([sampleId, group]) => {
        const o = group[0].order
        const events = group.flatMap((t) => t.events.map((e) => ({ ...e, test: t.name }))).sort((a, b) => a.at.getTime() - b.at.getTime())
        return (
          <Card key={sampleId}>
            <CardContent className="space-y-3 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium">
                    <span className="font-mono">{sampleId}</span> · <Link href={`/lab/patient/${o.patientId}`} className="hover:underline">{patientDisplayName(o.patient)}</Link>{" "}
                    <span className="font-mono text-xs font-medium text-foreground/80">{o.patient.uhid}</span>
                    {o.emergency && <Badge variant="destructive" className="ml-2">Emergency</Badge>}
                  </p>
                  <p className="text-xs font-medium text-foreground/80">{group[0].sampleType} · {o.orderNo} · {o.branch} · billed {dateTime(o.createdAt)}</p>
                </div>
                <Button size="sm" variant="outline" nativeButton={false} render={<a href={`/api/sample-label?ids=${group.map((t) => t.id).join(",")}`} target="_blank" rel="noopener noreferrer">Print label</a>} />
              </div>
              <ul className="flex flex-wrap gap-2">
                {group.map((t) => (
                  <li key={t.id}>
                    <Link href={`/lab/test/${t.id}`} className="hover:underline">{t.name}</Link> <Badge variant="secondary">{STAGE_LABEL[t.stage as Stage] ?? t.stage}</Badge>
                  </li>
                ))}
              </ul>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b"><tr>{["Date and time", "Step", "Test", "Done by", "Details"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                  <tbody className="divide-y">
                    {events.map((e) => (
                      <tr key={e.id}>
                        <td className={`${td} whitespace-nowrap`}>{dateTime(e.at)}</td>
                        <td className={`${td} capitalize`}>{e.action}</td>
                        <td className={td}>{e.test}</td>
                        <td className={td}>{e.byName}</td>
                        <td className={td}>{e.detail || "—"}</td>
                      </tr>
                    ))}
                    {events.length === 0 && <tr><td colSpan={5} className={td}>No events recorded.</td></tr>}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )
      })}
      {!id && (
        <Card>
          <CardContent className="space-y-2 text-sm">
            <p className="font-semibold">Recent samples</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b"><tr>{["Sample ID", "Patient", "Patient ID", "Tests", "Sample type", "Billed", "Status"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                <tbody className="divide-y">
                  {groupBy(recent, (t) => t.sampleId).map(([sampleId, group]) => {
                    const o = group[0].order
                    return (
                      <tr key={sampleId}>
                        <td className={`${td} font-mono`}><Link href={`/lab/sample-tracking?id=${sampleId}`} className="font-semibold text-primary underline">{sampleId}</Link></td>
                        <td className={td}><Link href={`/lab/patient/${o.patientId}`} className="hover:underline">{patientDisplayName(o.patient)}</Link></td>
                        <td className={`${td} font-mono whitespace-nowrap`}>{o.patient.uhid}</td>
                        <td className={td}>
                          <ul className="space-y-0.5">{group.map((t) => <li key={t.id}>{t.name}</li>)}</ul>
                        </td>
                        <td className={td}>{[...new Set(group.map((t) => t.sampleType))].join(", ")}</td>
                        <td className={`${td} whitespace-nowrap`}>{dateTime(o.createdAt)}</td>
                        <td className={td}>
                          <ul className="space-y-0.5">{group.map((t) => <li key={t.id} className="whitespace-nowrap">{STAGE_LABEL[t.stage as Stage] ?? t.stage}</li>)}</ul>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {recent.length === 0 && <p className="py-2 text-muted-foreground">No samples yet.</p>}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
