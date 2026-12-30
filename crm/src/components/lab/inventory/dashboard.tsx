import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { CENTRAL } from "@/lib/lab/inventory"
import { inventoryAlerts, stockRows, usableByItem } from "@/lib/lab/inv-queries"
import { COLORS, Columns, Donut, HBars, Kpi, Line, Panel } from "@/components/lab/inv-qc/charts"
import { ItemDialog, NewPurchase, ReceiveForm, SupplierDialog, TempDialog } from "@/components/lab/inventory/actions"

const DAY = 864e5
const clock = () => Date.now()
const LEVEL = { critical: "border-red-300 bg-red-50 text-red-800", warning: "border-amber-300 bg-amber-50 text-amber-800", info: "border-blue-300 bg-blue-50 text-blue-800" }
const NEXT: Record<string, string> = {
  "Low stock": "Raise a purchase request now.", "Reorder due": "Raise a purchase request.", Expired: "Discard / block the lot and record wastage.",
  "Near expiry": "Use this lot first (FEFO) or transfer it.", Quarantined: "Re-inspect or return to the supplier.", "QC hold": "Fix the QC failure, then release the hold.",
  "QC verification": "Open Quality Control and verify the lot.", Temperature: "Check the fridge and assess affected reagents.",
}
const dayKey = (d: Date) => d.toISOString().slice(0, 10)

export async function InventoryDashboard({ isHead }: { isHead: boolean }) {
  const now = clock()
  const [rows, items, alerts, purchases, holds, qcPending, temps, txns, orders] = await Promise.all([
    stockRows(), prisma.invItem.findMany({ where: { active: true }, orderBy: { name: "asc" } }), inventoryAlerts(),
    prisma.invPurchase.findMany({ include: { item: true }, orderBy: { createdAt: "desc" }, take: 200 }),
    prisma.qcHold.findMany({ where: { releasedAt: null } }),
    prisma.qcVerification.findMany({ where: { status: { in: ["PENDING", "RECORDED"] } } }),
    prisma.invTempLog.findMany({ where: { createdAt: { gte: new Date(now - 14 * DAY) } }, orderBy: { createdAt: "asc" } }),
    prisma.invTxn.findMany({ where: { type: "CONSUMPTION", createdAt: { gte: new Date(now - 30 * DAY) } }, include: { batch: { include: { item: true } } } }),
    prisma.invPurchase.findMany({ where: { status: { in: ["ORDERED", "PARTIAL"] } }, include: { item: true } }),
  ])
  const usable = usableByItem(rows)
  const itemOpts = items.map((i) => ({ value: i.id, label: `${i.name} (${i.code})` }))
  const poOpts = orders.map((o) => ({ value: o.id, label: `${o.poNumber || o.prNumber} · ${o.item.name} (${o.quantity - o.receivedQty} pending)` }))
  const withStock = rows.filter((r) => r.total > 0)

  // stock health
  const status = (i: (typeof items)[number]) => {
    const q = usable.get(i.id) ?? 0
    if (q <= 0) return "Out"
    if (q <= i.minStock && (i.minStock > 0 || i.reorderLevel > 0)) return "Low"
    return i.reorderLevel > 0 && q <= i.reorderLevel ? "Reorder" : "OK"
  }
  const sc = { OK: 0, Reorder: 0, Low: 0, Out: 0 }
  for (const i of items) sc[status(i) as keyof typeof sc]++
  const reorderCount = sc.Reorder + sc.Low + sc.Out

  // expiry
  const exp = (r: (typeof rows)[number]) => r.daysLeft
  const buckets = [
    { label: "Expired", value: 0, color: COLORS.red }, { label: "0-30d", value: 0, color: COLORS.amber }, { label: "31-60d", value: 0, color: "#eab308" },
    { label: "61-90d", value: 0, color: COLORS.teal }, { label: "90d+", value: 0, color: COLORS.green },
  ]
  for (const r of withStock) buckets[exp(r) < 0 ? 0 : exp(r) <= 30 ? 1 : exp(r) <= 60 ? 2 : exp(r) <= 90 ? 3 : 4].value += r.total
  const nearExpiry = withStock.filter((r) => r.daysLeft >= 0 && r.daysLeft <= r.item.nearExpiryDays).length
  const expired = withStock.filter((r) => r.daysLeft < 0).length

  // consumption
  const perDay = new Map<string, number>()
  const perItem = new Map<string, { name: string; id: string; q: number }>()
  for (const x of txns) {
    perDay.set(dayKey(x.createdAt), (perDay.get(dayKey(x.createdAt)) ?? 0) - x.delta)
    const e = perItem.get(x.batch.itemId) ?? { name: x.batch.item.name, id: x.batch.itemId, q: 0 }
    e.q -= x.delta
    perItem.set(x.batch.itemId, e)
  }
  const days = Array.from({ length: 30 }, (_, i) => dayKey(new Date(now - (29 - i) * DAY)))
  const dayData = days.map((d) => ({ label: d.slice(8), value: perDay.get(d) ?? 0 }))
  const top = [...perItem.values()].sort((a, b) => b.q - a.q).slice(0, 6).map((e) => {
    const left = (usable.get(e.id) ?? 0) / (e.q / 30 || 1)
    return { label: e.name, value: e.q, color: left < 7 ? COLORS.red : COLORS.blue, note: `· ${Math.floor(left)}d left` }
  })

  // temperature
  const fridge = temps.filter((t) => t.storage === "Reagent fridge")
  const lastTemps = fridge.length ? fridge : temps
  const devs7 = temps.filter((t) => t.deviation && t.createdAt.getTime() > now - 7 * DAY).length

  // by location
  const byLoc = new Map<string, number>()
  for (const r of withStock) for (const [l, q] of Object.entries(r.locations)) if (q > 0) byLoc.set(l, (byLoc.get(l) ?? 0) + q)
  const locData = [...byLoc].sort((a, b) => (a[0] === CENTRAL ? -1 : b[0] === CENTRAL ? 1 : b[1] - a[1])).map(([label, value]) => ({ label, value, color: label === CENTRAL ? COLORS.violet : COLORS.teal }))

  // pipeline
  const pc = (s: string[]) => purchases.filter((p) => s.includes(p.status)).length
  const bc = (s: string[]) => rows.filter((r) => s.includes(r.batch.status)).length
  const openPr = pc(["REQUESTED", "APPROVED", "ORDERED", "PARTIAL"])
  const stages: [string, number, string][] = [
    ["Requested", pc(["REQUESTED", "APPROVED"]), "purchase"], ["Ordered", pc(["ORDERED", "PARTIAL"]), "purchase"],
    ["Received / inspection", bc(["PENDING_INSPECTION", "PENDING_ACCEPTANCE"]), "receipt"], ["QC verification", bc(["QC_PENDING"]), "receipt"],
    ["Available", bc(["AVAILABLE"]), "stock"], ["Blocked / quarantined / rejected", rows.filter((r) => !["AVAILABLE", "PENDING_INSPECTION", "PENDING_ACCEPTANCE", "QC_PENDING"].includes(r.batch.status)).length, "stock"],
  ]

  // QC link
  const holdAnalytes = [...new Set(holds.map((h) => h.analyte))]
  const blocked = rows.filter((r) => r.blockers.some((b) => b.startsWith("QC hold")))
  const qcLots = rows.filter((r) => r.batch.status === "QC_PENDING")
  const auto = purchases.filter((p) => p.requestedBy === "System (auto)" && ["REQUESTED", "APPROVED", "ORDERED", "PARTIAL"].includes(p.status))

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 bg-muted/30 p-3">
        <span className="mr-2 text-sm font-semibold">Quick actions</span>
        <ReceiveForm items={itemOpts} purchases={poOpts} />
        <NewPurchase items={itemOpts} />
        <TempDialog />
        <Link href="/lab/inventory?tab=stock" className="rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted">Issue / use stock</Link>
        {isHead && <><ItemDialog /><SupplierDialog /></>}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Items tracked" value={items.length} />
        <Kpi label="Usable stock lines" value={rows.filter((r) => !r.blockers.length && r.total > 0).length} tone="good" />
        <Kpi label="At / below reorder" value={reorderCount} tone={reorderCount ? "warn" : "good"} hint="Reorder, low or out" />
        <Kpi label="Expiring soon" value={nearExpiry} tone={nearExpiry ? "warn" : "good"} hint="Within warning window" />
        <Kpi label="Expired on shelf" value={expired} tone={expired ? "bad" : "good"} />
        <Kpi label="Awaiting QC verification" value={qcPending.length} tone={qcPending.length ? "warn" : "plain"} hint="See Quality Control → Verification" />
        <Kpi label="Open purchases" value={openPr} />
        <Kpi label="Temp deviations (7d)" value={devs7} tone={devs7 ? "bad" : "good"} />
      </div>

      <Panel title="Workflow pipeline" caption="Where every purchase and lot is right now. Click a stage to act on it.">
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {stages.map(([l, n, t], i) => (
            <Link key={l} href={`/lab/inventory?tab=${t}`} className="rounded-lg border bg-muted/30 p-3 hover:bg-muted">
              <p className="text-xs text-muted-foreground">{i + 1}. {l}</p><p className="text-2xl font-bold tabular-nums">{n}</p>
            </Link>
          ))}
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Stock health" caption="Order items marked Low, Reorder or Out before tests are delayed.">
          <Donut data={[{ label: "OK", value: sc.OK, color: COLORS.green }, { label: "Reorder due", value: sc.Reorder, color: COLORS.amber }, { label: "Low", value: sc.Low, color: COLORS.red }, { label: "Out", value: sc.Out, color: COLORS.grey }]} sub="items" />
        </Panel>
        <Panel title="Expiry horizon (quantity on hand)" caption="Use the amber/red bars first (FEFO) and discard anything expired.">
          <Columns data={buckets} />
        </Panel>
        <Panel title="Daily consumption, last 30 days" caption="Spikes mean higher test volume — check that reorder levels still cover it.">
          <Columns data={dayData} color={COLORS.teal} labelEvery={5} />
        </Panel>
        <Panel title="Top consumed items, last 30 days" caption="Red = under 7 days of usable stock left at the current rate; reorder these first.">
          {top.length ? <HBars data={top} /> : <p className="text-sm text-muted-foreground">No consumption recorded.</p>}
        </Panel>
        <Panel title="Reagent fridge temperature, last 14 days" caption="Readings outside 2–8 °C need investigation and a note on affected lots.">
          <Line points={lastTemps.map((t) => t.temp)} labels={lastTemps.map((t) => t.createdAt.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }))}
            limits={[{ y: 2, color: COLORS.blue, label: "2°C" }, { y: 8, color: COLORS.red, label: "8°C" }]} yMin={0} yMax={11} height={150} />
        </Panel>
        <Panel title="Stock by department" caption="Large idle department stock can be moved back or used before it expires.">
          {locData.length ? <HBars data={locData} /> : <p className="text-sm text-muted-foreground">No stock on hand.</p>}
        </Panel>
      </div>

      <Panel title="Linked with Quality Control" caption="Inventory and QC talk to each other automatically: a failed QC blocks reagent lots, and a new reagent lot waits for QC verification.">
        <div className="grid gap-4 md:grid-cols-3 text-sm">
          <div>
            <h4 className="font-semibold">QC holds blocking reagents</h4>
            {holdAnalytes.length === 0 ? <p className="text-muted-foreground">No analytes on hold.</p> : <>
              <p>Analytes on hold: <b>{holdAnalytes.join(", ")}</b></p>
              <ul className="list-disc pl-5">{blocked.map((r) => <li key={r.batch.id}>{r.item.name} · lot {r.batch.lotNo}</li>)}</ul>
            </>}
            <Link href="/lab/qc" className="text-xs underline">Open Quality Control</Link>
          </div>
          <div>
            <h4 className="font-semibold">Lots awaiting QC verification</h4>
            {qcLots.length === 0 ? <p className="text-muted-foreground">None waiting.</p> :
              <ul className="list-disc pl-5">{qcLots.map((r) => <li key={r.batch.id}>{r.item.name} · {r.batch.lotNo} · received {r.batch.receivedAt.toLocaleDateString("en-IN")}</li>)}</ul>}
            <Link href="/lab/qc?tab=verification" className="text-xs underline">Verify in Quality Control</Link>
          </div>
          <div>
            <h4 className="font-semibold">Auto-reorder requests</h4>
            <p className="text-xs text-muted-foreground">Raised automatically by the system when usable stock reaches the reorder level.</p>
            {auto.length === 0 ? <p className="text-muted-foreground">None open.</p> :
              <ul className="list-disc pl-5">{auto.map((p) => <li key={p.id}>{p.prNumber} · {p.item.name} · {p.quantity} ({p.status})</li>)}</ul>}
            <Link href="/lab/inventory?tab=purchase" className="text-xs underline">Open purchases</Link>
          </div>
        </div>
      </Panel>

      <Panel title="Alerts" caption="Critical first. Each line says what to do next.">
        {alerts.length === 0 ? <p className="text-sm text-muted-foreground">No alerts.</p> : (
          <ul className="space-y-1">
            {alerts.map((a, i) => (
              <li key={i} className={`rounded-md border px-3 py-2 text-sm ${LEVEL[a.level]}`}>
                <b>{a.kind}:</b> {a.text}{NEXT[a.kind] && <span className="font-medium"> → {NEXT[a.kind]}</span>}{a.href && <> — <Link href={a.href} className="underline">open</Link></>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}
