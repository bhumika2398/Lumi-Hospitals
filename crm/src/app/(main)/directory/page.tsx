import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/auth"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { AddEntry } from "@/components/shared/save-form"
import { DeleteButton } from "@/components/shared/delete-button"
import { deleteStaffMember } from "@/actions/catalog"

const DEPARTMENTS = ["Doctors", "Nursing", "Reception", "Housekeeping", "Pharmacy"]

export default async function DirectoryPage() {
  const [user, staff] = await Promise.all([getCurrentUser(), prisma.staffMember.findMany({ orderBy: { createdAt: "asc" } })])
  const admin = user.role === "ADMIN"

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Staff Directory</h1>
          <p className="text-sm text-muted-foreground">{staff.length} people. Login accounts are managed under Staff &amp; Access.</p>
        </div>
        {admin && <AddEntry kind="staff" />}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {DEPARTMENTS.map((dep) => {
          const rows = staff.filter((s) => s.department === dep)
          return (
            <Card key={dep}>
              <CardHeader>
                <CardTitle className="text-base">
                  {dep} ({rows.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {rows.length === 0 && <p className="text-sm text-muted-foreground">None added.</p>}
                <ul className="divide-y">
                  {rows.map((s) => (
                    <li key={s.id} className="flex items-center gap-3 py-2 text-sm">
                      <span className="mr-auto">
                        {s.name}
                        {s.designation && <span className="block text-xs text-muted-foreground">{s.designation}</span>}
                      </span>
                      <span className="text-right tabular-nums">
                        <a href={`tel:${s.phone}`} className="hover:underline">
                          {s.phone}
                        </a>
                        {s.altPhone && <span className="block text-xs text-muted-foreground">{s.altPhone}</span>}
                      </span>
                      {admin && <DeleteButton onDelete={deleteStaffMember.bind(null, s.id)} />}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
