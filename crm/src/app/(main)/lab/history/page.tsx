import Link from "next/link"
import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { patientDisplayName } from "@/lib/format"

export default async function LabHistorySearch({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await getLabUser()
  const q = ((await searchParams).q ?? "").trim()
  if (q) {
    // a scanned UHID or sample ID goes straight to the patient
    const exact = await prisma.patient.findFirst({
      where: { OR: [{ uhid: q.toUpperCase() }, { labOrders: { some: { tests: { some: { sampleId: q } } } } }] },
      select: { id: true },
    })
    if (exact) redirect(`/lab/patient/${exact.id}`)
  }
  const patients = await prisma.patient.findMany({
    where: q ? { OR: [{ uhid: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }, { firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }] } : { labOrders: { some: {} } },
    orderBy: { updatedAt: "desc" },
    take: 20,
  })
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Patient History</h1>
      <form className="flex gap-2">
        <Input name="q" defaultValue={q} autoFocus placeholder="Scan barcode (UHID or sample ID), or name / phone" aria-label="Find patient" />
        <Button type="submit">Find</Button>
      </form>
      <Card>
        <CardContent className="divide-y">
          {patients.length === 0 && <p className="text-sm text-muted-foreground">No patient found.</p>}
          {patients.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span>{patientDisplayName(p)} <span className="font-mono text-xs text-muted-foreground">{p.uhid}</span></span>
              <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/lab/patient/${p.id}`}>History</Link>} />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
