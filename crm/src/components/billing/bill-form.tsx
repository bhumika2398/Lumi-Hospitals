"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Plus, Trash2 } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { PatientPicker } from "@/components/appointments/patient-picker"
import { formatCurrency } from "@/lib/format"
import { createBill } from "@/actions/billing"
import { getPatientInsurances } from "@/actions/patients"

type Service = { id: string; name: string; price: unknown }
type Insurance = { id: string; provider: string; policyNumber: string }
type LineItem = { description: string; quantity: string; unitPrice: string; taxRatePercent: string }

const emptyItem: LineItem = { description: "", quantity: "1", unitPrice: "", taxRatePercent: "0" }

export function BillForm({
  services,
  initialPatient,
  defaultAppointmentId,
  catalog = [],
}: {
  services: Service[]
  initialPatient: { id: string; name: string; uhid: string; phone: string; insurances: Insurance[] } | null
  defaultAppointmentId?: string
  /** rate card and pharmacy items that can be added as lines */
  catalog?: { label: string; name: string; price: number }[]
}) {
  const router = useRouter()
  const [patientId, setPatientId] = useState(initialPatient?.id ?? "")
  const [patientInsurances, setPatientInsurances] = useState<Insurance[]>(initialPatient?.insurances ?? [])
  const [usesInsurance, setUsesInsurance] = useState(false)
  const [insuranceId, setInsuranceId] = useState("")
  const [serviceId, setServiceId] = useState("")
  const [discountAmount, setDiscountAmount] = useState("0")
  const [items, setItems] = useState<LineItem[]>([{ ...emptyItem }])
  const [pending, startTransition] = useTransition()

  useEffect(() => {
    if (!patientId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset stale insurance list when the patient selection is cleared
      setPatientInsurances([])
      return
    }
    getPatientInsurances(patientId).then((list) =>
      setPatientInsurances(list.map((i) => ({ id: i.id, provider: i.provider, policyNumber: i.policyNumber })))
    )
  }, [patientId])

  function updateItem(index: number, field: keyof LineItem, value: string) {
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, [field]: value } : it)))
  }

  function addItem() {
    setItems((prev) => [...prev, { ...emptyItem }])
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index))
  }

  function addFromCatalog(label: string) {
    const entry = catalog.find((c) => c.label === label)
    if (!entry) return false
    const line = { description: entry.name, quantity: "1", unitPrice: String(entry.price), taxRatePercent: "0" }
    setItems((prev) => [...prev.filter((i) => i.description.trim() || i.unitPrice), line])
    return true
  }

  function applyService(id: string) {
    setServiceId(id)
    const service = services.find((s) => s.id === id)
    if (!service) return
    if (service.price == null) toast.info("This service has no set price - enter the amount")
    setItems([{ description: service.name, quantity: "1", unitPrice: service.price == null ? "" : String(Number(service.price)), taxRatePercent: "0" }])
  }

  const totals = useMemo(() => {
    let totalAmount = 0
    let totalTax = 0
    for (const item of items) {
      const qty = Number(item.quantity) || 0
      const price = Number(item.unitPrice) || 0
      const taxRate = Number(item.taxRatePercent) || 0
      const amount = qty * price
      totalAmount += amount
      totalTax += amount * (taxRate / 100)
    }
    const discount = Number(discountAmount) || 0
    const netAmount = totalAmount + totalTax - discount
    return { totalAmount, totalTax, discount, netAmount: Math.max(netAmount, 0) }
  }, [items, discountAmount])

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!patientId) {
      toast.error("Select a patient")
      return
    }
    if (items.some((it) => it.description.trim() && !(Number(it.unitPrice) > 0))) {
      toast.error("Enter a unit price greater than 0 for every line item")
      return
    }
    const validItems = items.filter((it) => it.description.trim() && Number(it.unitPrice) > 0)
    if (validItems.length === 0) {
      toast.error("Add at least one valid line item")
      return
    }
    if (usesInsurance && !insuranceId) {
      toast.error("Select an insurance policy")
      return
    }

    startTransition(async () => {
      try {
        const bill = await createBill({
          patientId,
          insuranceId: usesInsurance ? insuranceId : undefined,
          appointmentId: defaultAppointmentId,
          serviceId: serviceId || undefined,
          discountAmount: Number(discountAmount) || 0,
          items: validItems.map((it) => ({
            description: it.description,
            quantity: Number(it.quantity) || 1,
            unitPrice: Number(it.unitPrice) || 0,
            taxRatePercent: Number(it.taxRatePercent) || 0,
          })),
        })
        toast.success(`Bill ${bill.billNumber} created`)
        router.push(`/billing/${bill.id}`)
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not create bill")
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <Card>
        <CardHeader><CardTitle className="text-base">Patient</CardTitle></CardHeader>
        <CardContent>
          <PatientPicker value={patientId} onChange={setPatientId} initial={initialPatient} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Service & Payer</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {services.length > 0 && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Service (optional)</Label>
              <Select
                items={{ NONE: "No service", ...Object.fromEntries(services.map((s) => [s.id, `${s.name} — ${(s.price == null ? "price on entry" : formatCurrency(Number(s.price)))}`])) }}
                value={serviceId || "NONE"}
                onValueChange={(v) => (v && v !== "NONE" ? applyService(v) : setServiceId(""))}
              >
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">No service</SelectItem>
                  {services.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.name} — {(s.price == null ? "price on entry" : formatCurrency(Number(s.price)))}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Payer</Label>
            <Select
              items={{ SELF: "Self-pay", INSURANCE: "Insurance" }}
              value={usesInsurance ? "INSURANCE" : "SELF"}
              onValueChange={(v) => setUsesInsurance(v === "INSURANCE")}
            >
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="SELF">Self-pay</SelectItem>
                <SelectItem value="INSURANCE">Insurance</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {usesInsurance && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Insurance policy</Label>
              {patientInsurances.length === 0 ? (
                <p className="text-sm text-muted-foreground">No insurance on file for this patient.</p>
              ) : (
                <Select
                  items={Object.fromEntries(patientInsurances.map((i) => [i.id, `${i.provider} — ${i.policyNumber}`]))}
                  value={insuranceId}
                  onValueChange={(v) => setInsuranceId(v ?? "")}
                >
                  <SelectTrigger className="w-full"><SelectValue placeholder="Select policy" /></SelectTrigger>
                  <SelectContent>
                    {patientInsurances.map((i) => (
                      <SelectItem key={i.id} value={i.id}>{i.provider} — {i.policyNumber}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Line Items</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {catalog.length > 0 && (
            <>
              <Input
                list="bill-catalog"
                aria-label="Add from rate card or pharmacy"
                placeholder="Add from rate card / pharmacy: start typing…"
                onChange={(e) => {
                  if (addFromCatalog(e.target.value)) e.target.value = ""
                }}
              />
              <datalist id="bill-catalog">
                {catalog.map((c) => (
                  <option key={c.label} value={c.label} />
                ))}
              </datalist>
            </>
          )}
          {items.map((item, index) => (
            <div key={index} className="grid grid-cols-[1fr_auto] gap-2 rounded-lg border p-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Input
                  placeholder="Description"
                  value={item.description}
                  onChange={(e) => updateItem(index, "description", e.target.value)}
                  className="col-span-2 sm:col-span-2"
                />
                <Input
                  type="number"
                  placeholder="Qty"
                  value={item.quantity}
                  onChange={(e) => updateItem(index, "quantity", e.target.value)}
                />
                <Input
                  type="number"
                  placeholder="Unit price"
                  value={item.unitPrice}
                  onChange={(e) => updateItem(index, "unitPrice", e.target.value)}
                />
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="text-muted-foreground hover:text-destructive"
                onClick={() => removeItem(index)}
                disabled={items.length === 1}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={addItem}>
            <Plus className="h-3.5 w-3.5" />
            Add Line Item
          </Button>

          <Separator />

          <div className="flex items-center justify-between">
            <Label htmlFor="discountAmount">Discount</Label>
            <Input
              id="discountAmount"
              type="number"
              value={discountAmount}
              onChange={(e) => setDiscountAmount(e.target.value)}
              className="w-32"
            />
          </div>

          <div className="space-y-1.5 rounded-lg bg-muted p-3 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>{formatCurrency(totals.totalAmount)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Tax</span><span>{formatCurrency(totals.totalTax)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span>-{formatCurrency(totals.discount)}</span></div>
            <Separator />
            <div className="flex justify-between font-semibold text-base"><span>Net Amount</span><span>{formatCurrency(totals.netAmount)}</span></div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
        <Button type="submit" disabled={pending}>{pending ? "Creating…" : "Create Bill"}</Button>
      </div>
    </form>
  )
}
