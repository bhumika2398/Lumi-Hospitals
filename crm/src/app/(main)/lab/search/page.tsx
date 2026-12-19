import Link from "next/link"
import { TestChips } from "@/components/lab/test-chips"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { patientWhere } from "@/components/lab/registration/server"
import { ageSex, fmtDate, rupees } from "@/components/lab/registration/shared"

export default async function LabPatientSearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await getLabUser()
  const q = ((await searchParams).q ?? "").trim().slice(0, 80)
  const patients = await prisma.patient.findMany({
    where: q ? patientWhere(q) : { labOrders: { some: {} } },
    orderBy: { updatedAt: "desc" },
    take: 50,
    include: {
      labOrders: { orderBy: { createdAt: "desc" }, include: { tests: { select: { name: true } } } },
      bills: { where: { status: { in: ["PENDING", "PARTIALLY_PAID"] } }, select: { balanceDue: true } },
    },
  })
  const rows = patients.map((p) => {
    const last = p.labOrders[0]
    return {
      id: p.id,
      uhid: p.uhid,
      name: [p.firstName, p.lastName].filter(Boolean).join(" "),
      ageSex: ageSex(p.dob, p.gender),
      phone: p.phone,
      mrn: p.labOrders.find((o) => o.mrn)?.mrn ?? "",
      nationalId: p.labOrders.find((o) => o.nationalId)?.nationalId ?? "",
      visits: p.labOrders.length,
      lastVisit: last ? fmtDate(last.createdAt) : "",
      lastTests: last?.tests.map((t) => t.name).join(", ") ?? "",
      due: p.bills.reduce((s, b) => s + Number(b.balanceDue), 0),
    }
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Patient Search</h1>
        <ExportCsvButton
          name="lab-patients.csv"
          rows={[["Patient ID", "Name", "Sex - Age", "Phone", "MRN", "National ID", "Lab visits", "Last visit", "Last tests", "Due"], ...rows.map((r) => [r.uhid, r.name, r.ageSex, r.phone, r.mrn, r.nationalId, String(r.visits), r.lastVisit, r.lastTests, String(r.due)])]}
        />
      </div>
      <form className="flex gap-2">
        <Input name="q" defaultValue={q} autoFocus placeholder="Search By Name, Phone, National Id, MRN, Accession No, DOB(DDMMYYYY)" aria-label="Search patients" />
        <Button type="submit">Search</Button>
        {q && <Button variant="ghost" nativeButton={false} render={<Link href="/lab/search">Clear</Link>} />}
      </form>
      <Card>
        <CardContent className="overflow-x-auto">
          <p className="pb-2 text-xs text-muted-foreground">{q ? `${rows.length} match(es)` : "Recent laboratory patients"}</p>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                {["Patient ID", "Name", "Sex - Age", "Phone", "MRN", "National ID", "Visits", "Last visit", "Due", "Actions"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b align-top">
                  <td className="p-2 font-mono text-xs">{r.uhid}</td>
                  <td className="p-2 font-medium">{r.name}</td>
                  <td className="p-2 whitespace-nowrap">{r.ageSex}</td>
                  <td className="p-2">{r.phone}</td>
                  <td className="p-2">{r.mrn || "-"}</td>
                  <td className="p-2">{r.nationalId || "-"}</td>
                  <td className="p-2">{r.visits}</td>
                  <td className="p-2">{r.lastVisit || "-"}{r.lastTests && <span className="mt-1 block text-xs"><TestChips items={r.lastTests.split(", ")} /></span>}</td>
                  <td className="p-2">{r.due ? <Link className="text-destructive underline" href={`/lab/billing-history?q=${r.uhid}&from=2000-01-01`}>{rupees(r.due)}</Link> : "-"}</td>
                  <td className="p-2 whitespace-nowrap">
                    <Link className="mr-3 text-primary underline" href={`/lab/patient/${r.id}`}>History</Link>
                    <Link className="mr-3 text-primary underline" href={`/lab/register?patientId=${r.id}`}>Bill</Link>
                    <Link className="text-primary underline" href={`/lab/register?edit=${r.id}`}>Edit</Link>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={10} className="p-6 text-center text-muted-foreground">{q ? "No patient found. Register them from Registration / Billing." : "No laboratory patients yet."}</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
