import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/auth"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { AddEntry } from "@/components/shared/save-form"
import { DeleteButton } from "@/components/shared/delete-button"
import { deleteRate } from "@/actions/catalog"
import { formatCurrency } from "@/lib/format"

const TITLES: Record<string, string> = { LAB: "Laboratory tests", CONSULTATION: "Consultation", PROCEDURE: "Procedures and services", WARD: "Ward and theatre" }

export default async function RateCardPage() {
  const [user, rates] = await Promise.all([
    getCurrentUser(),
    prisma.rateItem.findMany({ where: { active: true }, orderBy: [{ group: "asc" }, { name: "asc" }] }),
  ])
  const canEdit = user.role === "ADMIN" || user.role === "BILLING"

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Rate Card</h1>
          <p className="text-sm text-muted-foreground">{rates.length} items. These can be added to any bill.</p>
        </div>
        {canEdit && <AddEntry kind="rate" />}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {Object.entries(TITLES).map(([category, title]) => {
          const rows = rates.filter((r) => r.category === category)
          return (
            <Card key={category}>
              <CardHeader>
                <CardTitle className="text-base">{title}</CardTitle>
              </CardHeader>
              <CardContent>
                {rows.length === 0 && <p className="text-sm text-muted-foreground">None added.</p>}
                <ul className="divide-y">
                  {rows.map((r) => (
                    <li key={r.id} className="flex items-center gap-3 py-2 text-sm">
                      <span className="mr-auto">
                        {r.name}
                        {r.note && <span className="block text-xs text-muted-foreground">{r.note}</span>}
                      </span>
                      <span className="tabular-nums">{formatCurrency(Number(r.price))}</span>
                      {canEdit && <DeleteButton onDelete={deleteRate.bind(null, r.id)} />}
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
