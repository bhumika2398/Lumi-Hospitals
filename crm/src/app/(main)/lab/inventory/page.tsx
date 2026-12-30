import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { isLabHead } from "@/lib/lab/workflow"
import { BATCH_STATUS_LABEL, CENTRAL, daysLeft } from "@/lib/lab/inventory"
import { inventoryAlerts, stockRows, usableByItem, type StockRow } from "@/lib/lab/inv-queries"
import { InventoryDashboard } from "@/components/lab/inventory/dashboard"
import { Badge } from "@/components/ui/badge"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { td, th } from "@/components/lab/operations/styles"
import {
  AdjustmentDecision, BatchActions, DeptUseButtons, ItemDialog, NewPurchase, PurchaseActions, ReceiveForm, StockRowActions, SupplierDialog, TempDialog,
} from "@/components/lab/inventory/actions"

const TABS = [
  ["dashboard", "Dashboard"], ["stock", "Stock"], ["purchase", "Purchase"], ["receipt", "Goods receipt"], ["dept", "Department stock"],
  ["expiry", "Expiry"], ["consumption", "Consumption"], ["alerts", "Alerts"], ["reports", "Reports"], ["setup", "Setup"],
] as const
const daysAgo = (n: number) => new Date(Date.now() - n * 864e5)
const fmt = (d: Date) => d.toLocaleDateString("en-IN")
const fmtT = (d: Date) => d.toLocaleString("en-IN")
const LEVEL = { critical: "border-red-300 bg-red-50 text-red-800", warning: "border-amber-300 bg-amber-50 text-amber-800", info: "border-blue-300 bg-blue-50 text-blue-800" }
const dayCls = (r: StockRow) => (r.daysLeft < 0 ? "text-red-700 font-semibold" : r.daysLeft <= r.item.nearExpiryDays ? "text-amber-700 font-semibold" : "")

function Table({ head, rows, csv, empty = "Nothing to show." }: { head: string[]; rows: (string | React.ReactNode)[][]; csv?: { name: string; rows: string[][] }; empty?: string }) {
  return (
    <div className="space-y-2">
      {csv && <div className="flex justify-end"><ExportCsvButton name={csv.name} rows={[head, ...csv.rows]} /></div>}
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50"><tr>{head.map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={head.length} className="p-4 text-center text-muted-foreground">{empty}</td></tr>}
            {rows.map((r, i) => <tr key={i} className="border-t">{r.map((c, j) => <td key={j} className={td}>{c}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
    </div>
  )
}
const H = ({ children }: { children: React.ReactNode }) => <h2 className="mt-4 text-base font-semibold">{children}</h2>

function AlertList({ alerts }: { alerts: Awaited<ReturnType<typeof inventoryAlerts>> }) {
  if (!alerts.length) return <p className="text-sm text-muted-foreground">No alerts.</p>
  return (
    <ul className="space-y-1">
      {alerts.map((a, i) => (
        <li key={i} className={`rounded-md border px-3 py-2 text-sm ${LEVEL[a.level]}`}><b>{a.kind}:</b> {a.text}{a.href && <> — <Link href={a.href} className="underline">open</Link></>}</li>
      ))}
    </ul>
  )
}

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await getLabUser()
  const head = isLabHead(user.role)
  const { tab: t = "dashboard" } = await searchParams
  const tab = TABS.some(([k]) => k === t) ? t : "dashboard"

  const [rows, items] = await Promise.all([stockRows(), prisma.invItem.findMany({ where: { active: true }, orderBy: { name: "asc" } })])
  const usable = usableByItem(rows)
  const totals = new Map<string, number>()
  for (const r of rows) totals.set(r.item.id, (totals.get(r.item.id) ?? 0) + r.total)
  const itemOpts = items.map((i) => ({ value: i.id, label: `${i.name} (${i.code})` }))
  const withStock = rows.filter((r) => r.total > 0)
  const itemStatus = (id: string, i: (typeof items)[number]) => {
    const q = usable.get(id) ?? 0
    return q <= i.minStock && (i.minStock > 0 || i.reorderLevel > 0) ? "Low" : i.reorderLevel > 0 && q <= i.reorderLevel ? "Reorder" : "OK"
  }
  const statusBadge = (s: string) => <Badge variant={s === "OK" ? "secondary" : "destructive"}>{s}</Badge>

  let body: React.ReactNode = null

  if (tab === "dashboard") {
    body = <InventoryDashboard isHead={head} />
  } else if (tab === "stock") {
    const sorted = rows // already ordered by expiry (FEFO)
    body = (
      <div className="space-y-4">
        <H>Item-wise stock</H>
        <Table head={["Item", "Usable", "Total", "Minimum", "Reorder level", "Status"]}
          csv={{ name: "stock-items.csv", rows: items.map((i) => [i.name, String(usable.get(i.id) ?? 0), String(totals.get(i.id) ?? 0), String(i.minStock), String(i.reorderLevel), itemStatus(i.id, i)]) }}
          rows={items.map((i) => [`${i.name} (${i.unit})`, usable.get(i.id) ?? 0, totals.get(i.id) ?? 0, i.minStock, i.reorderLevel, statusBadge(itemStatus(i.id, i))])} />
        <H>Batches (first expiry first out)</H>
        <Table head={["Item", "Lot", "Expiry", "Days left", "Status", "Quantity by location", "Blockers", "Actions"]}
          csv={{ name: "stock-batches.csv", rows: sorted.map((r) => [r.item.name, r.batch.lotNo, fmt(r.batch.expiry), String(r.daysLeft), BATCH_STATUS_LABEL[r.batch.status] ?? r.batch.status, Object.entries(r.locations).map(([l, q]) => `${l}: ${q}`).join("; "), r.blockers.join("; ")]) }}
          rows={sorted.map((r) => {
            const locs = Object.entries(r.locations).filter(([, q]) => q > 0).map(([l]) => l)
            return [
              r.item.name, r.batch.lotNo, fmt(r.batch.expiry), <span key="d" className={dayCls(r)}>{r.daysLeft}</span>, BATCH_STATUS_LABEL[r.batch.status] ?? r.batch.status,
              Object.entries(r.locations).map(([l, q]) => `${l}: ${q}`).join(", ") || "-", r.blockers.join("; ") || "-",
              <StockRowActions key="a" batchId={r.batch.id} lot={r.batch.lotNo} locs={locs.length ? locs : [CENTRAL]} isHead={head} />,
            ]
          })} />
        <H>Batch traceability</H>
        <Table head={["Item", "Lot", "Received by", "Inspected by", "Accepted by"]}
          rows={sorted.map((r) => [r.item.name, r.batch.lotNo,
            `${r.batch.receivedBy} · ${fmtT(r.batch.receivedAt)}`,
            r.batch.inspectedBy ? `${r.batch.inspectedBy}${r.batch.inspectedAt ? ` · ${fmtT(r.batch.inspectedAt)}` : ""}` : "-",
            r.batch.acceptedBy ? `${r.batch.acceptedBy}${r.batch.acceptedAt ? ` · ${fmtT(r.batch.acceptedAt)}` : ""}` : "-"])} />
      </div>
    )
  } else if (tab === "purchase") {
    const [purchases, suppliers] = await Promise.all([
      prisma.invPurchase.findMany({ include: { item: true, supplier: true }, orderBy: { createdAt: "desc" }, take: 200 }),
      prisma.invSupplier.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    ])
    const sup = suppliers.map((s) => ({ value: s.id, label: s.name }))
    body = (
      <div className="space-y-3">
        <div className="flex justify-end"><NewPurchase items={itemOpts} /></div>
        <Table head={["PR", "PO", "Item", "Qty", "Received", "Supplier", "Requested by", "Status", "Date", "Actions"]}
          csv={{ name: "purchases.csv", rows: purchases.map((p) => [p.prNumber, p.poNumber, p.item.name, String(p.quantity), String(p.receivedQty), p.supplier?.name ?? "", p.requestedBy, p.status, fmt(p.createdAt)]) }}
          rows={purchases.map((p) => [p.prNumber, p.poNumber || "-", p.item.name, p.quantity, p.receivedQty, p.supplier?.name ?? "-", p.requestedBy, <Badge key="s" variant="secondary">{p.status}</Badge>, fmt(p.createdAt),
            <PurchaseActions key="a" id={p.id} status={p.status} isHead={head} suppliers={sup} price={p.unitPrice} />])} />
      </div>
    )
  } else if (tab === "receipt") {
    const [orders, pending] = await Promise.all([
      prisma.invPurchase.findMany({ where: { status: { in: ["ORDERED", "PARTIAL"] } }, include: { item: true }, orderBy: { createdAt: "desc" } }),
      prisma.invBatch.findMany({ where: { status: { in: ["PENDING_INSPECTION", "QUARANTINED", "PENDING_ACCEPTANCE", "QC_PENDING"] } }, include: { item: true }, orderBy: { receivedAt: "desc" } }),
    ])
    body = (
      <div className="space-y-3">
        <div className="flex justify-end"><ReceiveForm items={itemOpts} purchases={orders.map((o) => ({ value: o.id, label: `${o.poNumber || o.prNumber} · ${o.item.name} (${o.quantity - o.receivedQty} pending)` }))} /></div>
        <H>Batches needing action</H>
        <Table head={["Item", "Lot", "Qty", "Expiry", "Received by", "Status", "Action"]}
          rows={pending.map((b) => [b.item.name, b.lotNo, b.qtyReceived, fmt(b.expiry), `${b.receivedBy} · ${fmtT(b.receivedAt)}`, BATCH_STATUS_LABEL[b.status] ?? b.status,
            b.status === "QC_PENDING" ? <span key="q">Waiting for QC verification — see <Link className="underline" href="/lab/qc?tab=verification">Quality Control</Link></span>
              : b.status === "PENDING_ACCEPTANCE" && !head ? "Waiting for lab head" : <BatchActions key="a" id={b.id} status={b.status} isHead={head} />])} />
      </div>
    )
  } else if (tab === "dept") {
    const dept = withStock.flatMap((r) => Object.entries(r.locations).filter(([l, q]) => l !== CENTRAL && q > 0).map(([l, q]) => ({ l, q, r })))
    const groups = [...new Set(dept.map((d) => d.l))].sort()
    body = (
      <div className="space-y-4">
        {groups.length === 0 && <p className="text-sm text-muted-foreground">No stock issued to departments.</p>}
        {groups.map((g) => (
          <div key={g}><H>{g}</H>
            <Table head={["Item", "Lot", "Expiry", "Quantity", "Consumption"]}
              rows={dept.filter((d) => d.l === g).map((d) => [d.r.item.name, d.r.batch.lotNo, <span key="e" className={dayCls(d.r)}>{fmt(d.r.batch.expiry)}</span>, d.q, <DeptUseButtons key="a" batchId={d.r.batch.id} lot={d.r.batch.lotNo} location={g} />])} />
          </div>
        ))}
      </div>
    )
  } else if (tab === "expiry") {
    const list = [...withStock].sort((a, b) => a.daysLeft - b.daysLeft)
    body = (
      <Table head={["Item", "Lot", "Expiry", "Days left", "Quantity", "Status"]}
        csv={{ name: "expiry.csv", rows: list.map((r) => [r.item.name, r.batch.lotNo, fmt(r.batch.expiry), String(r.daysLeft), String(r.total), r.daysLeft < 0 ? "Expired" : r.daysLeft <= r.item.nearExpiryDays ? "Near expiry" : "OK"]) }}
        rows={list.map((r) => [r.item.name, r.batch.lotNo, fmt(r.batch.expiry), <span key="d" className={dayCls(r)}>{r.daysLeft}</span>, r.total,
          r.daysLeft < 0 ? <Badge key="s" variant="destructive">Expired</Badge> : r.daysLeft <= r.item.nearExpiryDays ? <Badge key="s" className="bg-amber-100 text-amber-800">Near expiry</Badge> : "OK"])} />
    )
  } else if (tab === "consumption") {
    const since = daysAgo(30)
    const [txns, recent] = await Promise.all([
      prisma.invTxn.findMany({ where: { type: { in: ["CONSUMPTION", "WASTAGE", "RETURN", "ISSUE"] } }, include: { batch: { include: { item: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
      prisma.invTxn.findMany({ where: { type: "CONSUMPTION", createdAt: { gte: since } }, include: { batch: { include: { item: true } } } }),
    ])
    const sum = new Map<string, number>()
    for (const x of recent) sum.set(x.batch.item.name, (sum.get(x.batch.item.name) ?? 0) - x.delta)
    body = (
      <div className="space-y-4">
        <H>Consumption in last 30 days</H>
        <Table head={["Item", "Quantity used"]} rows={[...sum].sort((a, b) => b[1] - a[1]).map(([n, q]) => [n, q])} />
        <H>Last 100 movements</H>
        <Table head={["Date", "Type", "Item", "Lot", "Location", "Qty", "Reference", "By"]}
          csv={{ name: "movements.csv", rows: txns.map((x) => [fmtT(x.createdAt), x.type, x.batch.item.name, x.batch.lotNo, x.location, String(x.delta), x.reference, x.createdBy]) }}
          rows={txns.map((x) => [fmtT(x.createdAt), x.type, x.batch.item.name, x.batch.lotNo, x.location, x.delta, x.reference || "-", x.createdBy])} />
      </div>
    )
  } else if (tab === "alerts") {
    body = <AlertList alerts={await inventoryAlerts()} />
  } else if (tab === "reports") {
    const yearAgo = daysAgo(365)
    const [adjs, temps, audit, used] = await Promise.all([
      prisma.invAdjustment.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
      prisma.invTempLog.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
      prisma.labAudit.findMany({ where: { module: "INVENTORY" }, orderBy: { seq: "desc" }, take: 50 }),
      prisma.invTxn.findMany({ where: { type: "CONSUMPTION", createdAt: { gte: yearAgo } }, include: { batch: { include: { item: true } } } }),
    ])
    const batchById = new Map(rows.map((r) => [r.batch.id, r]))
    const monthly = new Map<string, number>()
    for (const x of used) { const k = `${x.batch.item.name}|${x.createdAt.toISOString().slice(0, 7)}`; monthly.set(k, (monthly.get(k) ?? 0) - x.delta) }
    const mrows = [...monthly].map(([k, q]) => { const [n, m] = k.split("|"); return [n, m, String(q)] }).sort((a, b) => (a[1] === b[1] ? a[0].localeCompare(b[0]) : b[1].localeCompare(a[1])))
    const exp = [...withStock].sort((a, b) => a.daysLeft - b.daysLeft)
    body = (
      <div className="space-y-4">
        <H>Stock on hand</H>
        <Table head={["Item", "Total", "Usable", "Unit"]} csv={{ name: "stock-on-hand.csv", rows: items.map((i) => [i.name, String(totals.get(i.id) ?? 0), String(usable.get(i.id) ?? 0), i.unit]) }}
          rows={items.map((i) => [i.name, totals.get(i.id) ?? 0, usable.get(i.id) ?? 0, i.unit])} />
        <H>Expiry report</H>
        <Table head={["Item", "Lot", "Expiry", "Days left", "Qty"]} csv={{ name: "expiry-report.csv", rows: exp.map((r) => [r.item.name, r.batch.lotNo, fmt(r.batch.expiry), String(daysLeft(r.batch.expiry)), String(r.total)]) }}
          rows={exp.map((r) => [r.item.name, r.batch.lotNo, fmt(r.batch.expiry), <span key="d" className={dayCls(r)}>{r.daysLeft}</span>, r.total])} />
        <H>Consumption per item per month</H>
        <Table head={["Item", "Month", "Quantity"]} csv={{ name: "consumption-monthly.csv", rows: mrows }} rows={mrows} />
        <H>Stock adjustments</H>
        <Table head={["Date", "Item / lot", "Location", "Change", "Reason", "Requested by", "Status", "Decision"]}
          csv={{ name: "adjustments.csv", rows: adjs.map((a) => [fmtT(a.createdAt), `${batchById.get(a.batchId)?.item.name ?? ""} ${batchById.get(a.batchId)?.batch.lotNo ?? ""}`, a.location, String(a.delta), a.reason, a.requestedBy, a.status, a.decisionNote]) }}
          rows={adjs.map((a) => [fmtT(a.createdAt), `${batchById.get(a.batchId)?.item.name ?? "-"} / ${batchById.get(a.batchId)?.batch.lotNo ?? "-"}`, a.location, a.delta, a.reason, a.requestedBy, a.status,
            a.status === "PENDING" ? (head ? <AdjustmentDecision key="d" id={a.id} /> : "Awaiting lab head") : `${a.decidedBy}${a.decisionNote ? `: ${a.decisionNote}` : ""}`])} />
        <div className="flex items-center justify-between"><H>Temperature log</H><TempDialog /></div>
        <Table head={["Time", "Storage", "Temp °C", "Range", "Deviation", "Note", "By"]}
          csv={{ name: "temperature.csv", rows: temps.map((x) => [fmtT(x.createdAt), x.storage, String(x.temp), `${x.min ?? ""}-${x.max ?? ""}`, x.deviation ? "Yes" : "No", x.note, x.createdBy]) }}
          rows={temps.map((x) => [fmtT(x.createdAt), x.storage, x.temp, `${x.min ?? "-"} to ${x.max ?? "-"}`, x.deviation ? <Badge key="d" variant="destructive">Deviation</Badge> : "No", x.note || "-", x.createdBy])} />
        <H>Audit trail (last 50)</H>
        <Table head={["Seq", "Time", "Actor", "Action", "Detail", "Hash"]}
          csv={{ name: "inventory-audit.csv", rows: audit.map((a) => [String(a.seq), fmtT(a.createdAt), a.actor, a.action, a.detail, a.hash.slice(0, 10)]) }}
          rows={audit.map((a) => [a.seq, fmtT(a.createdAt), a.actor, a.action, a.detail || "-", <code key="h" className="text-xs">{a.hash.slice(0, 10)}</code>])} />
      </div>
    )
  } else if (tab === "setup") {
    if (!head) body = <p className="text-sm text-muted-foreground">Only the lab head can manage setup.</p>
    else {
      const suppliers = await prisma.invSupplier.findMany({ orderBy: { name: "asc" } })
      body = (
        <div className="space-y-4">
          <div className="flex items-center justify-between"><H>Item master</H><ItemDialog /></div>
          <Table head={["Code", "Name", "Category", "Unit", "Min", "Reorder", "Storage", "Mapped tests", "QC", "Near expiry (d)", ""]}
            csv={{ name: "item-master.csv", rows: items.map((i) => [i.code, i.name, i.category, i.unit, String(i.minStock), String(i.reorderLevel), i.storage, i.mappedTests, i.requiresQc ? "Yes" : "No", String(i.nearExpiryDays)]) }}
            rows={items.map((i) => [i.code, i.name, i.category, i.unit, i.minStock, `${i.reorderLevel} / ${i.reorderQty}`, i.storage || "-", i.mappedTests || "-", i.requiresQc ? "Yes" : "No", i.nearExpiryDays,
              <ItemDialog key="e" item={{ ...i, id: i.id }} />])} />
          <div className="flex items-center justify-between"><H>Suppliers</H><SupplierDialog /></div>
          <Table head={["Name", "Contact", "Phone", "Email"]} rows={suppliers.map((s) => [s.name, s.contact || "-", s.phone || "-", s.email || "-"])} />
        </div>
      )
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Inventory Management</h1>
      <nav className="flex flex-wrap gap-1 border-b pb-2">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/lab/inventory?tab=${k}`} className={`rounded-md px-3 py-1.5 text-sm font-medium ${k === tab ? "bg-blue-600 text-white" : "hover:bg-muted"}`}>{l}</Link>
        ))}
      </nav>
      {body}
    </div>
  )
}
