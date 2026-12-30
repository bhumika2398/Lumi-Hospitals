"use client"

import { ActionButton, FormDialog, type Field } from "@/components/lab/inv-qc/form-dialog"
import {
  blockBatch, consumeStock, decideAdjustment, decideBatch, decidePurchase, inspectBatch, issueStock, logTemperature,
  placeOrder, receiveGoods, requestAdjustment, requestPurchase, returnStock, saveItem, saveSupplier, wasteStock,
} from "@/actions/lab-inventory"

type Opt = { value: string; label: string }
const batchField = (id: string, lot: string): Field => ({ name: "batchId", label: "Batch", type: "select", options: [{ value: id, label: lot }], value: id, required: true })
const locField = (locs: string[], value?: string): Field => ({ name: "location", label: "Location", type: "select", options: locs.map((l) => ({ value: l, label: l })), value: value ?? locs[0], required: true })
const qty: Field = { name: "quantity", label: "Quantity", type: "number", required: true }

export function StockRowActions({ batchId, lot, locs, isHead }: { batchId: string; lot: string; locs: string[]; isHead: boolean }) {
  const b = batchField(batchId, lot)
  return (
    <div className="flex flex-wrap gap-1">
      <FormDialog size="xs" variant="outline" label="Issue" title={`Issue lot ${lot} to department`} fields={[b, { name: "department", label: "Department", required: true }, qty]} action={issueStock} submitLabel="Issue" />
      <FormDialog size="xs" variant="outline" label="Use" title={`Consume lot ${lot}`} fields={[b, locField(locs), qty, { name: "reference", label: "Reference" }]} action={consumeStock} />
      <FormDialog size="xs" variant="outline" label="Waste" title={`Record wastage of lot ${lot}`} fields={[b, locField(locs), qty, { name: "reason", label: "Reason", required: true }]} action={wasteStock} />
      <FormDialog size="xs" variant="outline" label="Return" title={`Return lot ${lot}`} fields={[b, locField(locs), qty, { name: "reason", label: "Reason" }]} action={returnStock} />
      <FormDialog size="xs" variant="outline" label="Adjust" title={`Request adjustment for lot ${lot}`} note="Needs approval from the lab head (not the requester)." fields={[b, locField(locs), { name: "delta", label: "Change (+/-)", type: "number", required: true }, { name: "reason", label: "Reason", type: "textarea", required: true }]} action={requestAdjustment} submitLabel="Request" />
      {isHead && <ActionButton label="Block" ask="Reason for blocking this batch?" variant="destructive" action={(r) => blockBatch(batchId, r)} />}
    </div>
  )
}

export function DeptUseButtons({ batchId, lot, location }: { batchId: string; lot: string; location: string }) {
  const f = [batchField(batchId, lot), locField([location]), qty]
  return (
    <div className="flex gap-1">
      <FormDialog size="xs" variant="outline" label="Use" title={`Consume lot ${lot} (${location})`} fields={[...f, { name: "reference", label: "Reference" }]} action={consumeStock} />
      <FormDialog size="xs" variant="outline" label="Waste" title={`Wastage lot ${lot} (${location})`} fields={[...f, { name: "reason", label: "Reason", required: true }]} action={wasteStock} />
    </div>
  )
}

export function NewPurchase({ items }: { items: Opt[] }) {
  return (
    <FormDialog label="New purchase request" title="New purchase request" submitLabel="Submit request" action={requestPurchase} fields={[
      { name: "itemId", label: "Item", type: "select", options: items, required: true }, { name: "quantity", label: "Quantity", type: "number", required: true },
      { name: "department", label: "Department" }, { name: "requiredBy", label: "Required by", type: "date" }, { name: "justification", label: "Justification", type: "textarea" },
    ]} />
  )
}

export function PurchaseActions({ id, status, isHead, suppliers, price }: { id: string; status: string; isHead: boolean; suppliers: Opt[]; price: number }) {
  if (!isHead) return null
  if (status === "REQUESTED") return (
    <div className="flex gap-1">
      <ActionButton label="Approve" action={() => decidePurchase(id, true)} />
      <ActionButton label="Reject" variant="destructive" action={() => decidePurchase(id, false)} />
    </div>
  )
  if (status === "APPROVED") return (
    <FormDialog size="xs" variant="outline" label="Place order" title="Place purchase order" submitLabel="Place order" action={(v) => placeOrder(id, v)} fields={[
      { name: "supplierId", label: "Supplier", type: "select", options: suppliers, required: true }, { name: "unitPrice", label: "Unit price", type: "number", value: price },
    ]} />
  )
  return null
}

export function ReceiveForm({ items, purchases }: { items: Opt[]; purchases: Opt[] }) {
  return (
    <FormDialog label="Receive goods" title="Receive goods" submitLabel="Receive" action={receiveGoods} fields={[
      { name: "itemId", label: "Item", type: "select", options: items, required: true }, { name: "purchaseId", label: "Purchase order (optional)", type: "select", options: purchases },
      { name: "lotNo", label: "Lot no.", required: true }, { name: "quantity", label: "Quantity", type: "number", required: true }, { name: "expiry", label: "Expiry", type: "date", required: true },
    ]} />
  )
}

export function BatchActions({ id, status, isHead }: { id: string; status: string; isHead: boolean }) {
  if (status === "PENDING_INSPECTION" || status === "QUARANTINED") return (
    <FormDialog size="xs" variant="outline" label="Inspect" title="Goods inspection" submitLabel="Submit inspection" action={(v) => inspectBatch(id, v)} fields={[
      { name: "packagingOk", label: "Packaging intact", type: "checkbox" }, { name: "quantityOk", label: "Quantity correct", type: "checkbox" }, { name: "labelOk", label: "Label correct", type: "checkbox" },
      { name: "docsOk", label: "Documents present", type: "checkbox" }, { name: "tempOk", label: "Temperature OK", type: "checkbox" }, { name: "note", label: "Note", type: "textarea" },
    ]} />
  )
  if (status === "PENDING_ACCEPTANCE" && isHead) return (
    <div className="flex gap-1">
      <ActionButton label="Accept" action={() => decideBatch(id, true, "")} />
      <ActionButton label="Reject" variant="destructive" ask="Reason for rejection?" action={(r) => decideBatch(id, false, r)} />
    </div>
  )
  return null
}

export function AdjustmentDecision({ id }: { id: string }) {
  return (
    <div className="flex gap-1">
      <ActionButton label="Approve" ask="Note (optional)" action={(n) => decideAdjustment(id, true, n)} />
      <ActionButton label="Reject" variant="destructive" ask="Reason for rejection?" action={(n) => decideAdjustment(id, false, n)} />
    </div>
  )
}

export function TempDialog() {
  return (
    <FormDialog label="Log temperature" title="Log storage temperature" action={logTemperature} fields={[
      { name: "storage", label: "Storage (e.g. Fridge 1)", required: true }, { name: "temp", label: "Temp °C", type: "number", required: true },
      { name: "min", label: "Min °C", type: "number" }, { name: "max", label: "Max °C", type: "number" }, { name: "note", label: "Note", type: "textarea" },
    ]} />
  )
}

export type ItemInit = { id?: string; code: string; name: string; category: string; manufacturer: string; catalogNo: string; packSize: string; unit: string; minStock: number; reorderLevel: number; reorderQty: number; storage: string; tempMin: number | null; tempMax: number | null; department: string; mappedTests: string; requiresQc: boolean; nearExpiryDays: number }

export function ItemDialog({ item }: { item?: ItemInit }) {
  const v = (k: keyof ItemInit) => (item?.[k] ?? "") as string | number
  const t = (name: keyof ItemInit, label: string, type?: Field["type"], required?: boolean): Field => ({ name, label, type, required, value: v(name) })
  return (
    <FormDialog label={item ? "Edit" : "Add item"} size={item ? "xs" : "sm"} variant={item ? "outline" : "default"} title={item ? `Edit ${item.name}` : "Add inventory item"}
      action={(f) => saveItem(item?.id ? { ...f, id: item.id } : f)} fields={[
        t("code", "Code", "text", true), t("name", "Name", "text", true), t("category", "Category"), t("manufacturer", "Manufacturer"), t("catalogNo", "Catalogue no."), t("packSize", "Pack size"), t("unit", "Unit"),
        t("minStock", "Minimum stock", "number"), t("reorderLevel", "Reorder level", "number"), t("reorderQty", "Reorder quantity", "number"), t("storage", "Storage"),
        t("tempMin", "Temp min °C", "number"), t("tempMax", "Temp max °C", "number"), t("department", "Department"), t("mappedTests", "Mapped tests (comma separated, e.g. HbA1c)"),
        t("nearExpiryDays", "Near-expiry days", "number"), { name: "requiresQc", label: "Requires QC verification", type: "checkbox", value: item?.requiresQc ?? false },
      ]} />
  )
}

export function SupplierDialog() {
  return (
    <FormDialog label="Add supplier" title="Add supplier" action={saveSupplier} fields={[
      { name: "name", label: "Name", required: true }, { name: "contact", label: "Contact person" }, { name: "phone", label: "Phone" }, { name: "email", label: "Email" },
    ]} />
  )
}
