import { getDoctors } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { TemplatesManager } from "@/components/emr/templates-manager"

export default async function TemplatesPage() {
  const [doctors, patients] = await Promise.all([
    getDoctors(),
    prisma.patient.findMany({ select: { id: true, firstName: true, lastName: true, uhid: true }, orderBy: { createdAt: "desc" }, take: 500 }),
  ])

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Doctor Templates</h1>
        <p className="text-sm text-muted-foreground">
          Present complaints, history of present illness, family history and general advice, printed on the Lumi letterhead.
        </p>
      </div>
      <TemplatesManager
        doctors={doctors}
        patients={patients.map((p) => ({ id: p.id, label: `${[p.firstName, p.lastName].filter(Boolean).join(" ")} (${p.uhid})` }))}
      />
    </div>
  )
}
