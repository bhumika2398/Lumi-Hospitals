import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { getDoctors } from "@/lib/auth"
import { getLabUser } from "@/lib/lab/session"
import { LabHome } from "@/components/lab/lab-home"
import { AddLabReport } from "@/components/lab/add-lab-report"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { PdfRowActions } from "@/components/shared/pdf-row-actions"
import { calculateAge, formatDate, patientDisplayName } from "@/lib/format"

export default async function LabPage({ searchParams }: { searchParams: Promise<{ q?: string; view?: string }> }) {
  const user = await getLabUser()
  const sp = await searchParams
  const q = (sp.q ?? "").trim()
  if (!q && sp.view !== "reports") return <LabHome head={user.role === "LAB_HEAD"} />
  const [everyone, doctors, patients, reports] = await Promise.all([
    prisma.patient.findMany({ orderBy: { createdAt: "desc" }, take: 500 }),
    getDoctors(),
    prisma.patient.findMany({
      where: q
        ? { OR: [{ uhid: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }, { firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }] }
        : {},
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.clinicalReport.findMany({ where: { type: "LAB" }, include: { patient: true, doctor: true }, orderBy: { createdAt: "desc" }, take: 30 }),
  ])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Laboratory</h1>
          <p className="text-sm text-muted-foreground">Add a report here, or scan the UHID barcode to open a patient. Ranges follow male, female or child.</p>
        </div>
        <AddLabReport
          patients={everyone.map((p) => ({ id: p.id, label: `${patientDisplayName(p)} (${p.uhid})`, gender: p.gender, age: calculateAge(p.dob) }))}
          doctors={doctors.map((d) => ({ id: d.id, name: d.name }))}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">New report for</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <form className="flex gap-2">
            <Input name="q" defaultValue={q} autoFocus placeholder="Scan barcode, or type name / phone / UHID" aria-label="Find patient" />
            <Button type="submit">Find</Button>
          </form>
          {patients.length === 0 && <p className="text-sm text-muted-foreground">No patient found.</p>}
          <ul className="divide-y">
            {patients.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  {patientDisplayName(p)} <span className="font-mono text-xs text-muted-foreground">{p.uhid}</span>
                </span>
                <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/lab/patient/${p.id}`}>Open reports</Link>} />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent reports</CardTitle>
        </CardHeader>
        <CardContent>
          {reports.length === 0 && <p className="text-sm text-muted-foreground">No lab reports yet.</p>}
          <ul className="divide-y">
            {reports.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  <Link href={`/lab/patient/${r.patientId}`} className="font-medium hover:underline">
                    {patientDisplayName(r.patient)}
                  </Link>
                  <span className="block text-xs text-muted-foreground">
                    {r.title} · {formatDate(r.reportDate)} · {r.doctor ? `Dr. ${r.doctor.name.replace(/^Dr\.?\s*/i, "")}` : "Self"}
                    {r.labNo ? ` · ${r.labNo}` : ""}
                  </span>
                </span>
                <PdfRowActions kind="report" id={r.id} />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
