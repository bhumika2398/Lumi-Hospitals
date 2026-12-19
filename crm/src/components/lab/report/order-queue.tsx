import Link from "next/link"
import { ordinalStamp } from "./trend-data"

type Order = { id: string; orderNo: string; createdAt: Date; tests: { id: string; name: string; reportId: string | null }[] }

/** The patient's order IDs; picking one opens its report. */
export function OrderQueue({ orders, activeId }: { orders: Order[]; activeId?: string }) {
  return (
    <nav aria-label="Order Queue" className="space-y-1 rounded-lg border bg-card p-2 text-foreground">
      <p className="font-bold">Order Queue ({orders.length})</p>
      {orders.map((o) => {
        const test = o.tests.find((t) => t.reportId) ?? o.tests[0]
        if (!test) return null
        return (
          <Link key={o.id} href={`/lab/report/${test.id}?view=order`} aria-current={o.id === activeId ? "true" : undefined} className={`block rounded-md border p-2 text-xs font-medium ${o.id === activeId ? "border-primary bg-primary/10" : "hover:bg-muted"}`}>
            <span className="block text-sm font-bold">{o.orderNo}</span>
            <span className="block">{ordinalStamp(o.createdAt)}</span>
            <span className="block">{o.tests.map((t) => t.name).join(", ")}</span>
          </Link>
        )
      })}
      {!orders.length && <p className="text-xs font-medium">No orders yet.</p>}
    </nav>
  )
}
