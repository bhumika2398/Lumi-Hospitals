import { getFollowUps } from "@/actions/crm"
import { getAllStaff } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { AddFollowUp } from "@/components/crm/add-follow-up"
import { Card, CardContent } from "@/components/ui/card"
import { FollowUpsFilters } from "@/components/crm/follow-ups-filters"
import { FollowUpsList } from "@/components/crm/follow-ups-list"

export default async function FollowUpsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; assignedToId?: string }>
}) {
  const sp = await searchParams
  const [patients, followUps, staff] = await Promise.all([
    prisma.patient.findMany({ select: { id: true, firstName: true, lastName: true, uhid: true }, orderBy: { createdAt: "desc" }, take: 500 }),
    getFollowUps({ status: sp.status, assignedToId: sp.assignedToId }),
    getAllStaff(),
  ])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Follow-ups</h1>
          <p className="text-sm text-muted-foreground">{followUps.length} follow-up{followUps.length === 1 ? "" : "s"}</p>
        </div>
        <AddFollowUp
          patients={patients.map((p) => ({ id: p.id, label: `${[p.firstName, p.lastName].filter(Boolean).join(" ")} (${p.uhid})` }))}
          staff={staff.filter((s) => s.active).map((s) => ({ id: s.id, label: s.name }))}
        />
      </div>

      <FollowUpsFilters staff={staff} />

      <Card>
        <CardContent className="p-0">
          <FollowUpsList followUps={followUps} />
        </CardContent>
      </Card>
    </div>
  )
}
