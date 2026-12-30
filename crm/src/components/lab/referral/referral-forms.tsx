"use client"

import { useState, useTransition, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import Link from "next/link"
import { PatientSearchBox } from "@/components/lab/registration/patient-search"
import type { PatientInfo } from "@/components/lab/registration/shared"
import { loadPatient } from "@/actions/lab-billing"
import { receiveOutsideReport, receiveReport, removeOutsourcedTest, saveOutsourcedTest, sendOut } from "@/actions/lab-referral"

export type Pick = { id: string; patient: string; uhid: string; test: string; sampleId: string; stage: string }

/** Tick the tests, name the referral lab, send out. */
export function SendOutForm({ tests, labs }: { tests: Pick[]; labs: string[] }) {
  const [ids, setIds] = useState<string[]>([])
  const [lab, setLab] = useState("")
  const [ref, setRef] = useState("")
  const [pending, start] = useTransition()
  const router = useRouter()
  const toggle = (id: string) => setIds((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))
  return (
    <div className="space-y-3">
      <div className="max-h-72 overflow-auto rounded-md border">
        {tests.length === 0 && <p className="p-4 text-center text-sm text-muted-foreground">No tests are waiting. Register and bill the patient first.</p>}
        {tests.map((t) => (
          <label key={t.id} className="flex cursor-pointer items-center gap-3 border-b px-3 py-2 text-sm last:border-0 hover:bg-muted/40">
            <input type="checkbox" checked={ids.includes(t.id)} onChange={() => toggle(t.id)} />
            <span className="flex-1"><b>{t.patient}</b> <span className="text-muted-foreground">({t.uhid})</span> · {t.test}</span>
            <span className="font-mono text-xs">{t.sampleId}</span>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-sm font-medium">Referral lab
          <Input list="referral-labs" value={lab} onChange={(e) => setLab(e.target.value)} placeholder="Name of the outside lab" className="w-64" />
          <datalist id="referral-labs">{labs.map((l) => <option key={l} value={l} />)}</datalist>
        </label>
        <label className="space-y-1 text-sm font-medium">Their reference no. (optional)
          <Input value={ref} onChange={(e) => setRef(e.target.value)} className="w-48" />
        </label>
        <Button disabled={pending || !ids.length} onClick={() => start(async () => {
          const r = await sendOut(ids, lab, ref)
          if (r.error) return void toast.error(r.error)
          toast.success(`${ids.length} test(s) sent to ${lab}`)
          setIds([])
          router.refresh()
        })}>Send {ids.length || ""} to referral lab</Button>
      </div>
    </div>
  )
}

export function ReceiveButton({ id }: { id: string }) {
  const [pending, start] = useTransition()
  const router = useRouter()
  return (
    <Button size="xs" disabled={pending} onClick={() => {
      const note = window.prompt("Their report / invoice number (optional)")
      if (note === null) return
      start(async () => {
        const r = await receiveReport([id], note)
        if (r.error) return void toast.error(r.error)
        toast.success("Report received. Open Pending Reports to enter the values.")
        router.refresh()
      })
    }}>Report received</Button>
  )
}

const FIELD = "space-y-1 text-sm font-medium"

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="grid gap-3 border-b py-5 last:border-0 md:grid-cols-[14rem_minmax(0,1fr)]">
      <div className="flex gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{n}</span>
        <div>
          <h3 className="font-semibold leading-7">{title}</h3>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
      </div>
      <div>{children}</div>
    </section>
  )
}

/** A patient tested at another lab: pick the patient, name the lab, tick the tests in their report. */
export function OutsideReportForm({ tests }: { tests: { key: string; title: string; price: number }[] }) {
  const [patient, setPatient] = useState<PatientInfo | null>(null)
  const [lab, setLab] = useState("")
  const [ref, setRef] = useState("")
  const [when, setWhen] = useState("")
  const [keys, setKeys] = useState<string[]>([])
  const [find, setFind] = useState("")
  const [pending, start] = useTransition()
  const router = useRouter()
  const term = find.trim().toLowerCase()
  const groups = [{ g: "Outsourced tests", items: tests.filter((t) => !term || t.title.toLowerCase().includes(term)) }].filter((x) => x.items.length)
  const toggle = (k: string) => setKeys((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]))
  const titleOf = (k: string) => tests.find((t) => t.key === k)?.title ?? k
  const ready = !!patient && !!lab.trim() && keys.length > 0

  return (
    <div className="rounded-xl border bg-card px-5">
      <Step n={1} title="Patient" hint="Who was tested at the other lab">
        {patient ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/40 p-3">
            <div>
              <p className="font-semibold">{patient.name}</p>
              <p className="text-xs text-muted-foreground">{patient.uhid} · {patient.ageText} · {patient.gender.charAt(0) + patient.gender.slice(1).toLowerCase()} · {patient.phone}</p>
            </div>
            <Button size="sm" variant="outline" className="ml-auto" onClick={() => setPatient(null)}>Change</Button>
          </div>
        ) : (
          <div className="space-y-2">
            <PatientSearchBox onPick={async (id) => setPatient(await loadPatient(id))} />
            <p className="text-xs text-muted-foreground">Not registered yet? <Link className="font-medium text-primary underline" href="/lab/register">Register the patient</Link>, then search again.</p>
          </div>
        )}
      </Step>

      <Step n={2} title="Outside lab" hint="Where the test was done">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className={`${FIELD} sm:col-span-3`}>Lab name
            <Input value={lab} onChange={(e) => setLab(e.target.value)} placeholder="e.g. Thyrocare" />
          </label>
          <label className={`${FIELD} sm:col-span-2`}>Their report or invoice number <span className="font-normal text-muted-foreground">(optional)</span>
            <Input value={ref} onChange={(e) => setRef(e.target.value)} />
          </label>
          <label className={FIELD}>Sample taken on <span className="font-normal text-muted-foreground">(optional)</span>
            <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </label>
        </div>
      </Step>

      <Step n={3} title="Tests in their report" hint="Tick every test that is in the report">
        <div className="space-y-3">
          <Input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search tests" className="max-w-xs" />
          <div className="max-h-80 space-y-3 overflow-auto rounded-lg border p-3">
            {groups.length === 0 && <p className="text-sm text-muted-foreground">No test matches.</p>}
            {groups.map(({ g, items }) => (
              <div key={g}>
                <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{g}</p>
                <div className="flex flex-wrap gap-1.5">
                  {items.map((t) => (
                    <button key={t.key} type="button" aria-pressed={keys.includes(t.key)} onClick={() => toggle(t.key)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${keys.includes(t.key) ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted"}`}>{t.title} <span className="opacity-70">· ₹{t.price}</span></button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {keys.length > 0 && <p className="text-sm"><b>{keys.length} picked:</b> <span className="text-muted-foreground">{keys.map(titleOf).join(", ")}</span></p>}
        </div>
      </Step>

      <div className="flex flex-wrap items-center justify-between gap-3 py-4">
        <p className="text-xs text-muted-foreground">Nothing is billed. The tests go to Pending Reports, where the values are entered, reviewed and signed.</p>
        <Button disabled={pending || !ready} onClick={() => start(async () => {
          const r = await receiveOutsideReport({ patientId: patient!.id, labName: lab, labRef: ref, collectedAt: when, testIds: keys })
          if (r.error) return void toast.error(r.error)
          toast.success("Received. Open Pending Reports to enter the values.")
          setKeys([]); setPatient(null); setLab(""); setRef(""); setWhen("")
          router.push("/lab/referral?tab=received")
          router.refresh()
        })}>Receive outside report</Button>
      </div>
    </div>
  )
}

/** The outsourced price list: the lab head adds a test or changes a price. */
export function OutsourcedPriceList({ items, canEdit }: { items: { id: string; name: string; price: number }[]; canEdit: boolean }) {
  const [name, setName] = useState("")
  const [price, setPrice] = useState("")
  const [pending, start] = useTransition()
  const router = useRouter()
  const save = (n: string, p: string, done?: () => void) => start(async () => {
    const r = await saveOutsourcedTest(n, Number(p))
    if (r.error) return void toast.error(r.error)
    toast.success("Saved")
    done?.()
    router.refresh()
  })
  return (
    <div className="space-y-3">
      {canEdit ? (
        <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-4">
          <label className={FIELD}>Test name<Input value={name} onChange={(e) => setName(e.target.value)} className="w-64" placeholder="e.g. Vitamin D" /></label>
          <label className={FIELD}>Price (₹)<Input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} className="w-32" /></label>
          <Button disabled={pending || !name.trim() || !price} onClick={() => save(name, price, () => { setName(""); setPrice("") })}>Add test</Button>
          <p className="basis-full text-xs text-muted-foreground">Adding a name that is already on the list changes its price.</p>
        </div>
      ) : <p className="text-sm text-muted-foreground">Only the lab head can add tests or change prices.</p>}
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50"><tr><th className="p-2 text-left">Test</th><th className="p-2 text-right">MRP (₹)</th>{canEdit && <th className="p-2" />}</tr></thead>
          <tbody>
            {items.map((t) => (
              <tr key={t.id} className="border-t">
                <td className="p-2">{t.name}</td>
                <td className="p-2 text-right">
                  {canEdit ? <Input key={t.price} type="number" min={0} defaultValue={t.price} className="ml-auto h-8 w-28 text-right" onBlur={(e) => { if (Number(e.target.value) !== t.price && e.target.value !== "") save(t.name, e.target.value) }} /> : t.price}
                </td>
                {canEdit && <td className="p-2 text-right"><Button size="xs" variant="outline" disabled={pending} onClick={() => { if (window.confirm(`Remove ${t.name} from the list?`)) start(async () => { const r = await removeOutsourcedTest(t.id); if (r.error) toast.error(r.error); else router.refresh() }) }}>Remove</Button></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
