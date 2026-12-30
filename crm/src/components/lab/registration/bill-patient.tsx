"use client"

import Link from "next/link"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import { ChevronLeft, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { printLabel } from "@/components/patients/uhid-barcode"
import { createLabOrder, type OrderInput } from "@/actions/lab-flow"
import { code128Svg } from "@/lib/barcode"
import { COLLECTION_TYPES, MISC_ORG, OUTSOURCED_ORG, istInput, rupees, selectCls, type CatalogTest, type Lists, type PatientInfo } from "./shared"
import { TestPicker } from "./test-picker"

type Line = { test: CatalogTest; price: string; concession: string }
type Mode = { key: string; label: string; method: OrderInput["method"]; ref?: string }
const MODES: Mode[] = [
  { key: "cash", label: "Cash", method: "CASH" },
  { key: "credit", label: "Credit Card", method: "CARD", ref: "CREDIT CARD" },
  { key: "debit", label: "Debit Card", method: "CARD", ref: "DEBIT CARD" },
  { key: "upi", label: "UPI", method: "UPI" },
]
const MORE: Mode[] = [
  { key: "net", label: "Net Banking", method: "NET_BANKING" },
  { key: "cheque", label: "Cheque", method: "NET_BANKING", ref: "CHEQUE" },
  { key: "insurance", label: "Insurance", method: "INSURANCE" },
]
const num = (s: string) => Math.max(0, Number(s) || 0)
const round = (n: number) => Math.round(n * 100) / 100
const ROW = "grid grid-cols-[1.5rem_1fr_6.5rem_6.5rem_2rem] items-center gap-2"

const Info = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div>
    <p className="text-xs font-medium text-foreground/80">{label}</p>
    <p className="break-words">{value || "-"}</p>
  </div>
)

export function BillPatient({ patient, tests, lists, collectionType, onBack, onNew }: {
  patient: PatientInfo
  tests: CatalogTest[]
  lists: Lists
  collectionType: string
  onBack: () => void
  onNew: () => void
}) {
  const percentOf = (list: Lists["organisations"], name: string) => list.find((l) => l.name === name)?.discount ?? 0
  // the best of the organisation, referrer and discount price lists applies to every line
  const percentFor = (org: string, ref: string, disc: string) => Math.max(percentOf(lists.organisations, org), percentOf(lists.referrals, ref), percentOf(lists.discounts, disc))
  const off = (price: number, pct: number) => (pct ? String(round((price * pct) / 100)) : "")

  const [pending, start] = useTransition()
  const [lines, setLines] = useState<Line[]>([])
  const [organisation, setOrganisation] = useState(patient.organisation)
  const [referrer, setReferrer] = useState(patient.referrer)
  const [discountName, setDiscountName] = useState("")
  const [doctor, setDoctor] = useState(patient.consultingDoctor)
  const [type, setType] = useState(collectionType)
  const [collectAt, setCollectAt] = useState(() => istInput())
  const [bookedAt, setBookedAt] = useState(() => istInput())
  const [bookedTouched, setBookedTouched] = useState(false)
  const [concession, setConcession] = useState("")
  const [additional, setAdditional] = useState("")
  const [comment, setComment] = useState("")
  const [sampleStatus, setSampleStatus] = useState<"WAITING" | "COLLECTED" | "RECEIVED">("WAITING")
  const [advance, setAdvance] = useState("")
  const [mode, setMode] = useState<Mode>(MODES[0])
  const [reference, setReference] = useState("")
  const [emergency, setEmergency] = useState(false)
  const [more, setMore] = useState(false)
  const [done, setDone] = useState<{ orderId: string; billId: string; testIds: string[] } | null>(null)

  const percent = percentFor(organisation, referrer, discountName)

  function pickList(org: string, ref: string, disc: string) {
    setOrganisation(org)
    setReferrer(ref)
    setDiscountName(disc)
    const pct = percentFor(org, ref, disc)
    if (pct !== percent) setLines((all) => all.map((l) => ({ ...l, concession: off(num(l.price), pct) })))
  }
  // each organisation bills its own kind of test
  const visibleFor = (org: string) => tests.filter((t) => (org === OUTSOURCED_ORG ? t.group === "Outsourced Tests" : org === MISC_ORG ? t.group === "Other Rate Card Items" : t.group !== "Outsourced Tests"))
  const visible = visibleFor(organisation)
  const [misc, setMisc] = useState({ name: "", price: "" })
  const addMisc = () => {
    const name = misc.name.trim()
    if (!name || !(Number(misc.price) >= 0) || misc.price === "") return void toast.error("Enter the test name and its price")
    add({ name, code: "MISC", panelKey: "custom", department: "OTHER", group: "Other Rate Card Items", sampleType: "Serum", price: Number(misc.price), parameters: [] })
    setMisc({ name: "", price: "" })
  }
  const patch = (i: number, p: Partial<Line>) => setLines((all) => all.map((l, j) => (j === i ? { ...l, ...p } : l)))
  const add = (test: CatalogTest) => setLines((all) => [...all, { test, price: test.price === null ? "" : String(test.price), concession: test.price === null ? "" : off(test.price, percent) }])

  const total = lines.reduce((s, l) => s + num(l.price), 0)
  const lineOff = lines.reduce((s, l) => s + Math.min(num(l.price), num(l.concession)), 0)
  const billOff = Math.min(total - lineOff, num(concession))
  const payable = round(total - lineOff - billOff + num(additional))
  const paid = num(advance)
  const due = round(payable - paid)

  function confirm() {
    if (!lines.length) return void toast.error("Add at least one test")
    if (lines.some((l) => l.price === "")) return void toast.error("Enter a price for every test")
    if (paid > payable) return void toast.error("Advance is more than the payable amount")
    start(async () => {
      const res = await createLabOrder({
        patientId: patient.id,
        designation: patient.designation,
        patientType: patient.patientType,
        organisation,
        referrer,
        consultingDoctor: doctor,
        emergency,
        sampleCollectAt: collectAt,
        billTime: bookedTouched ? bookedAt : undefined,
        comment,
        sampleStatus,
        collectionType: type,
        mrn: patient.mrn,
        nationalId: patient.nationalId,
        phoneBelongsTo: patient.phoneBelongsTo,
        whatsapp: patient.whatsapp,
        medicalHistory: patient.medicalHistory,
        items: lines.map((l) => ({ name: l.test.name, panelKey: l.test.panelKey, price: num(l.price), concession: num(l.concession) })),
        concession: billOff,
        additionalAmount: num(additional),
        paid,
        method: mode.method,
        paymentRef: [mode.ref, reference.trim()].filter(Boolean).join(" "),
      })
      if (res.error) return void toast.error(res.error)
      toast.success("Bill confirmed")
      window.dispatchEvent(new Event("lab-changed"))
      setDone({ orderId: res.id!, billId: res.billId!, testIds: res.testIds ?? [] })
    })
  }

  if (done)
    return (
      <Card>
        <CardContent className="space-y-3">
          <p className="text-lg font-semibold">Bill confirmed for {patient.name} ({patient.uhid})</p>
          <p className="rounded-md bg-emerald-50 p-2 text-sm font-medium text-emerald-800">Done. Print the labels for the tubes. The {done.testIds.length} test(s) are {sampleStatus === "RECEIVED" ? "in Pending Reports: enter the values, review and sign." : sampleStatus === "COLLECTED" ? "waiting in Accession: receive the sample there, then enter the values, review and sign." : "waiting in Accession: collect the sample and receive it there, then enter the values, review and sign."}</p>
          <p className="text-sm">{lines.map((l) => l.test.name).join(", ")} · Payable {rupees(payable)} · Paid {rupees(paid)} · Due {rupees(due)}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" nativeButton={false} render={<a href={`/api/pdf/bill/${done.billId}`} target="_blank" rel="noopener noreferrer">Print invoice</a>} />
            <Button variant="outline" nativeButton={false} render={<a href={`/api/sample-label?ids=${done.testIds.join(",")}`} target="_blank" rel="noopener noreferrer">Print tube labels</a>} />
            <Button nativeButton={false} render={<Link href="/lab/accession?tab=pending">Go to Accession</Link>} />
            <Button variant="ghost" onClick={onNew}>New registration</Button>
          </div>
        </CardContent>
      </Card>
    )

  const modes = [...MODES, ...(MORE.some((m) => m.key === mode.key) ? [mode] : [])]
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={onBack}><ChevronLeft className="h-4 w-4" /> Back</Button>
          <h2 className="text-lg font-semibold">Bill Patient · Add Tests</h2>
        </div>
        <div className="flex flex-wrap gap-3 text-xs">
          <label className="flex items-center gap-2">Collection Type
            <select className={selectCls} value={type} onChange={(e) => setType(e.target.value)}>{COLLECTION_TYPES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
          </label>
          <label className="flex items-center gap-2">Sample Collect Time:<Input type="datetime-local" className="w-48" value={collectAt} onChange={(e) => setCollectAt(e.target.value)} /></label>
          <label className="flex items-center gap-2">Bill Booking Time:<Input type="datetime-local" className="w-48" value={bookedAt} onChange={(e) => { setBookedAt(e.target.value); setBookedTouched(true) }} /></label>
        </div>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[14rem_1fr] xl:grid-cols-[14rem_1fr_15rem]">
        <Card>
          <CardContent className="space-y-2 text-sm">
            <p className="font-semibold">{patient.designation} {patient.name} ({patient.ageText})</p>
            <Info label="ID" value={patient.uhid} />
            <Info label="Name" value={patient.name} />
            <Info label="Age / Sex" value={`${patient.ageText.replace(/^.*? - /, "")} / ${patient.gender[0] + patient.gender.slice(1).toLowerCase()}`} />
            <Info label="Date & Time" value={bookedAt.replace("T", " ")} />
            <div className="rounded border bg-white p-1 [&>svg]:h-10 [&>svg]:w-full" role="img" aria-label={`Barcode for ${patient.uhid}`} dangerouslySetInnerHTML={{ __html: code128Svg(patient.uhid) }} />
            <Button variant="outline" size="sm" onClick={() => printLabel(patient.id)}>Print barcode</Button>
            <Info label="Contact No" value={`+91 ${patient.phone}`} />
            <Info label="Email" value={patient.email} />
            <Info label="Referral" value={referrer} />
            <Info label="Organisation" value={organisation} />
            <Info label="Previous Report On" value={patient.previousReportOn} />
            {patient.dueAmount > 0 && <Info label="Earlier dues" value={<Link className="text-destructive underline" href={`/lab/billing-history?q=${patient.uhid}&from=2000-01-01`}>{rupees(patient.dueAmount)}</Link>} />}
            <Link className="text-primary underline" href={`/lab/patient/${patient.id}`}>Patient history</Link>
          </CardContent>
        </Card>

        <div className="space-y-3">
          {/* overflow-visible so the test dropdown is not clipped by the card */}
          <Card className="overflow-visible">
            <CardContent className="space-y-2 text-sm">
              <div className={`${ROW} border-b pb-1 text-xs font-semibold`}>
                <span>#</span><span>Test Name</span><span>Price</span><span>Concession</span><span />
              </div>
              {lines.map((l, i) => (
                <div key={l.test.name} className={ROW}>
                  <span>{i + 1}</span>
                  <span>
                    <span className="block font-medium">{l.test.name}</span>
                    <span className="block text-xs font-medium text-foreground/80">{l.test.code}{more && ` · ${l.test.department} · ${l.test.sampleType}${l.test.parameters.length ? ` · ${l.test.parameters.join(", ")}` : ""}`}</span>
                  </span>
                  <Input type="number" min={0} step="0.01" placeholder="₹" aria-label={`Price of ${l.test.name}`} value={l.price} onChange={(e) => patch(i, { price: e.target.value, ...(percent ? { concession: off(num(e.target.value), percent) } : {}) })} />
                  <Input type="number" min={0} step="0.01" placeholder="₹0" aria-label={`Concession on ${l.test.name}`} value={l.concession} onChange={(e) => patch(i, { concession: e.target.value })} />
                  <Button variant="ghost" size="sm" aria-label={`Remove ${l.test.name}`} onClick={() => setLines((all) => all.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>
                </div>
              ))}
              <div className={ROW}>
                <span>{lines.length + 1}</span>
                <TestPicker tests={visible} exclude={lines.map((l) => l.test.name)} onPick={add} autoFocus />
                <Input disabled value="0" aria-label="Price" />
                <Input disabled value="0" aria-label="Concession" />
              </div>
              {organisation === MISC_ORG && (
                <div className="flex flex-wrap items-end gap-2 rounded-md border bg-muted/30 p-2">
                  <label className="space-y-1 text-xs font-medium">Miscellaneous test name<Input value={misc.name} onChange={(e) => setMisc((m) => ({ ...m, name: e.target.value }))} className="w-64" /></label>
                  <label className="space-y-1 text-xs font-medium">Price (₹)<Input type="number" min={0} value={misc.price} onChange={(e) => setMisc((m) => ({ ...m, price: e.target.value }))} className="w-28" /></label>
                  <Button type="button" size="sm" onClick={addMisc}>Add test</Button>
                </div>
              )}
              {organisation === OUTSOURCED_ORG && <p className="text-xs text-muted-foreground">Outsourced Labs: only the tests sent to another lab are listed, at the outsourced prices. Send the sample from Laboratory → Outsourced Lab Reports.</p>}
              <button type="button" className="ml-auto block text-xs text-primary underline" onClick={() => setMore((m) => !m)}>{more ? "Show Less" : "Show More"}</button>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 text-sm">
              <h3 className="font-semibold">Other Info</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1"><span className="text-xs">Consulting Doctor</span>
                  <Input list="lab-bill-doctors" placeholder="Consulting Doctor" value={doctor} onChange={(e) => setDoctor(e.target.value)} />
                  <datalist id="lab-bill-doctors">{lists.doctors.map((d) => <option key={d} value={d} />)}</datalist>
                </label>
                <label className="space-y-1"><span className="text-xs">Referral Doctor</span>
                  <Input list="lab-bill-referrals" value={referrer} onChange={(e) => pickList(organisation, e.target.value, discountName)} />
                  <datalist id="lab-bill-referrals">{lists.referrals.map((d) => <option key={d.name} value={d.name} />)}</datalist>
                </label>
              </div>

              <h3 className="font-semibold">Payment Info</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="space-y-1"><span className="text-xs">Concession</span><Input type="number" min={0} step="0.01" placeholder="₹0" value={concession} onChange={(e) => setConcession(e.target.value)} /></label>
                <label className="space-y-1"><span className="text-xs">Bill Additional Amount</span><Input type="number" min={0} step="0.01" placeholder="₹0" value={additional} onChange={(e) => setAdditional(e.target.value)} /></label>
                <label className="space-y-1"><span className="text-xs font-semibold">Sample status</span>
                  <select className="h-9 w-full rounded-lg border bg-background px-2 text-sm" value={sampleStatus} onChange={(e) => setSampleStatus(e.target.value as "WAITING" | "COLLECTED" | "RECEIVED")}>
                    <option value="WAITING">Not collected yet (collect it in Accession)</option>
                    <option value="COLLECTED">Sample collected (goes to Accession)</option>
                    <option value="RECEIVED">Sample collected and received (goes to Pending Reports)</option>
                  </select>
                </label>
                <label className="space-y-1"><span className="text-xs">Important Comment</span><Input maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <p><span className="block text-xs">Payable Amount</span><strong className="text-lg">{rupees(payable)}</strong>{lineOff + billOff > 0 && <span className="block text-xs font-medium text-foreground/80">Total {rupees(total)}, concession {rupees(round(lineOff + billOff))}</span>}</p>
                <p><span className="block text-xs">Advance Paid</span><strong className="text-lg">{rupees(paid)}</strong></p>
                <label className="space-y-1"><span className="text-xs">Advance</span>
                  <span className="flex gap-2">
                    <Input type="number" min={0} step="0.01" placeholder="Advance" value={advance} onChange={(e) => setAdvance(e.target.value)} />
                    <Button type="button" variant="outline" onClick={() => setAdvance(String(payable))}>Full</Button>
                  </span>
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Payment mode">
                {modes.map((m) => <Button key={m.key} type="button" size="sm" variant={mode.key === m.key ? "default" : "outline"} aria-pressed={mode.key === m.key} onClick={() => setMode(m)}>{m.label}</Button>)}
                <select aria-label="More payment modes" className={`${selectCls} !w-24`} value="" onChange={(e) => { const m = MORE.find((x) => x.key === e.target.value); if (m) setMode(m) }}>
                  <option value="">More</option>
                  {MORE.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
                </select>
                {mode.key !== "cash" && <Input className="w-48" placeholder="Transaction / reference no" aria-label="Reference number" maxLength={25} value={reference} onChange={(e) => setReference(e.target.value)} />}
              </div>
              <p>Due amount <strong className={due > 0 ? "text-destructive" : ""}>{rupees(due)}</strong></p>
              <div className="flex flex-wrap items-center justify-end gap-3 border-t pt-3">
                <label className="mr-auto flex items-center gap-2">Report Priority
                  <select className={`${selectCls} !w-36`} value={emergency ? "emergency" : "routine"} onChange={(e) => setEmergency(e.target.value === "emergency")}><option value="routine">Routine</option><option value="emergency">Emergency</option></select>
                </label>
                <Button type="button" variant="outline" onClick={() => { if (!lines.length || window.confirm("Discard this bill?")) onBack() }}>Cancel</Button>
                <Button type="button" onClick={confirm} disabled={pending}>{pending ? "Saving…" : "Confirm bill"}</Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardContent className="space-y-3 text-sm">
            <h3 className="font-semibold">Price List Details</h3>
            <label className="block space-y-1"><span className="text-xs">Organisation Price List</span>
              <select className={selectCls} value={organisation} onChange={(e) => { const v = e.target.value; const ok = new Set(visibleFor(v).map((t) => t.name)); setLines((all) => all.filter((l) => ok.has(l.test.name) || (v === MISC_ORG && l.test.code === "MISC"))); pickList(v, referrer, discountName) }}>
                {!lists.organisations.some((o) => o.name === organisation) && <option>{organisation}</option>}
                {lists.organisations.map((o) => <option key={o.name} value={o.name}>{o.name}{o.discount ? ` (${o.discount}% off)` : ""}</option>)}
              </select>
            </label>
            <label className="block space-y-1"><span className="text-xs">Referral Price List</span>
              <select className={selectCls} value={referrer} onChange={(e) => pickList(organisation, e.target.value, discountName)}>
                {!lists.referrals.some((o) => o.name === referrer) && <option>{referrer}</option>}
                {lists.referrals.map((o) => <option key={o.name} value={o.name}>{o.name}{o.discount ? ` (${o.discount}% off)` : ""}</option>)}
              </select>
            </label>
            <label className="block space-y-1"><span className="text-xs">Discount Price List</span>
              <select className={selectCls} value={discountName} onChange={(e) => pickList(organisation, referrer, e.target.value)}>
                <option value="">Search &amp; Select List</option>
                {lists.discounts.map((o) => <option key={o.name}>{o.name}</option>)}
              </select>
            </label>
            {percent > 0 && <p className="text-xs text-destructive">{percent}% price list discount applied to every test.</p>}
            {patient.recentOrders.length > 0 && (
              <div className="border-t pt-2 text-xs">
                <p className="font-medium">Recent orders</p>
                {patient.recentOrders.map((o, i) => <p key={i} className="text-muted-foreground">{o}</p>)}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
