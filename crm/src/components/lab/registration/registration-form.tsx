"use client"

import { differenceInYears } from "date-fns"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { loadPatient, registerPatient, updatePatientDetails } from "@/actions/lab-billing"
import { DESIGNATIONS } from "@/lib/lab/workflow"
import { PATIENT_TYPES, istDay, selectCls, type History, type Lists, type PatientInfo } from "./shared"

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const VACCINES = ["Covishield", "Covaxin", "Sputnik V", "Corbevax", "Covovax", "Other"]
const CATEGORIES = [
  "Symptomatic with international travel history",
  "Symptomatic contact of a confirmed case",
  "Symptomatic healthcare worker",
  "Hospitalised with severe acute respiratory illness",
  "Asymptomatic contact of a confirmed case",
  "Pre-operative / pre-procedure screening",
  "Other",
]
const YES_NO: [string, string][] = [["YES", "Yes"], ["NO", "No"]]

const Field = ({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) => (
  <label className={`block space-y-1 ${className}`}>
    <span className="text-xs font-medium">{label}</span>
    {children}
  </label>
)

function Radios({ label, name, value, options, onChange }: { label: string; name: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <fieldset className="space-y-1">
      <legend className="text-xs font-medium">{label}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {options.map(([v, text]) => (
          <label key={v} className="flex items-center gap-1.5 text-sm">
            <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} /> {text}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Age in the largest sensible unit for a date of birth. */
function ageOf(dob: string): { age: string; unit: string } {
  const days = Math.floor((Date.now() - new Date(dob).getTime()) / 86_400_000)
  if (days < 31) return { age: String(Math.max(0, days)), unit: "days" }
  if (days < 365) return { age: String(Math.floor(days / 30.44)), unit: "months" }
  return { age: String(differenceInYears(new Date(), new Date(dob))), unit: "years" }
}
function dobFromAge(age: number, unit: string) {
  const d = new Date(`${istDay()}T00:00:00Z`)
  if (unit === "years") d.setUTCFullYear(d.getUTCFullYear() - age)
  else if (unit === "months") d.setUTCMonth(d.getUTCMonth() - age)
  else d.setUTCDate(d.getUTCDate() - age)
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10)
}

export interface FormDefaults {
  patientType: string
  whatsapp: boolean
  showHistory: boolean
}

export function RegistrationForm({ patient, nextUhid, lists, defaults, onBill, onSaved }: {
  patient: PatientInfo | null
  nextUhid: string
  lists: Lists
  defaults: FormDefaults
  onBill: (p: PatientInfo) => void
  onSaved: (p: PatientInfo) => void
}) {
  const [pending, start] = useTransition()
  const [f, setF] = useState(() => {
    const [y = "", m = "", d = ""] = patient?.dob ? patient.dob.split("-") : []
    return {
      patientType: patient?.patientType ?? defaults.patientType,
      mrn: patient?.mrn ?? "",
      nationalId: patient?.nationalId ?? "",
      designation: patient?.designation ?? "",
      name: patient?.name ?? "",
      gender: patient?.gender ?? "",
      day: d ? String(Number(d)) : "",
      month: m ? String(Number(m)) : "",
      year: y,
      ...(patient?.dob ? ageOf(patient.dob) : { age: "", unit: "years" }),
      phone: patient?.phone ?? "",
      phoneBelongsTo: patient?.phoneBelongsTo ?? "PATIENT",
      whatsapp: patient?.whatsapp ?? defaults.whatsapp,
      email: patient?.email ?? "",
      organisation: patient?.organisation ?? "In-house Lab",
      referrer: patient?.referrer ?? "SELF",
    }
  })
  const [history, setHistory] = useState<History>(patient?.medicalHistory ?? {})
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }))
  const h = (k: string) => history[k] ?? ""
  const setH = (k: string, v: string) => setHistory((x) => ({ ...x, [k]: v }))

  function setDob(patch: { day?: string; month?: string; year?: string }) {
    const next = { day: f.day, month: f.month, year: f.year, ...patch }
    const full = next.day && next.month && next.year
    set({ ...next, ...(full ? ageOf(`${next.year}-${next.month.padStart(2, "0")}-${next.day.padStart(2, "0")}`) : {}) })
  }

  /** The chosen date of birth, or one worked back from the age; null when neither is usable. */
  function dob() {
    if (!f.age) return null
    if (f.day || f.month || f.year) {
      if (!(f.day && f.month && f.year)) return null
      const iso = `${f.year}-${f.month.padStart(2, "0")}-${f.day.padStart(2, "0")}`
      const d = new Date(iso)
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null
    }
    return dobFromAge(Number(f.age), f.unit)
  }

  const extra = () => ({ patientType: f.patientType, organisation: f.organisation, referrer: f.referrer, mrn: f.mrn, nationalId: f.nationalId, designation: f.designation, phoneBelongsTo: f.phoneBelongsTo, whatsapp: f.whatsapp, medicalHistory: history })

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ?? "bill"
    const birth = dob()
    if (!f.gender) return void toast.error("Choose the gender")
    if (!birth) return void toast.error("Enter the age. Date of birth is optional, but must be complete if entered")
    const details = { name: f.name, gender: f.gender as "MALE" | "FEMALE" | "OTHER", dob: birth, phone: f.phone, email: f.email }
    start(async () => {
      let id = patient?.id
      if (id) {
        const res = await updatePatientDetails(id, details, extra())
        if (res.error) return void toast.error(res.error)
      } else {
        let res = await registerPatient(details)
        if (res.duplicate) {
          if (window.confirm(`${res.duplicate.label} has the same name and phone.\n\nOK: use that patient. Cancel: register a new patient anyway.`)) id = res.duplicate.id
          else res = await registerPatient(details, true)
        }
        if (res.error) return void toast.error(res.error)
        id ??= res.id
      }
      const saved = id ? await loadPatient(id) : null
      if (!saved) return void toast.error("Could not load the patient")
      // lab-only details travel with the bill and are saved on the order
      const full = { ...saved, ...extra() }
      if (action === "save") {
        toast.success("Patient updated")
        onSaved(full)
      } else onBill(full)
    })
  }

  const thisYear = Number(istDay().slice(0, 4))
  return (
    <form onSubmit={submit} className={`grid items-start gap-4 ${defaults.showHistory ? "xl:grid-cols-[1fr_20rem]" : ""}`}>
      <Card>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <span className="text-xs font-medium">Patient ID</span>
              <p className="font-mono text-sm font-semibold">{patient?.uhid ?? nextUhid}</p>
            </div>
            <Field label="Select Patient Type">
              <select className={selectCls} value={f.patientType} onChange={(e) => set({ patientType: e.target.value })}>{PATIENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
            </Field>
            <Field label="Optional Patient ID (MRN)"><Input placeholder="Enter Patient ID (MRN)" value={f.mrn} maxLength={60} onChange={(e) => set({ mrn: e.target.value })} /></Field>
            <Field label="National ID Number"><Input placeholder="Enter National Id" value={f.nationalId} maxLength={60} onChange={(e) => set({ nationalId: e.target.value })} /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Designation">
              <select className={selectCls} value={f.designation} onChange={(e) => set({ designation: e.target.value })}>
                <option value="">Desig..</option>
                {DESIGNATIONS.map((d) => <option key={d}>{d}</option>)}
              </select>
            </Field>
            <Field label="Enter Patient Name *" className="sm:col-span-3"><Input required placeholder="Enter Patient Name" value={f.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} /></Field>
          </div>
          <Radios label="Gender *" name="gender" value={f.gender} options={[["MALE", "Male"], ["FEMALE", "Female"], ["OTHER", "Other"]]} onChange={(v) => set({ gender: v as PatientInfo["gender"] })} />
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
            <fieldset className="space-y-1">
              <legend className="text-xs font-medium">Date of Birth (optional)</legend>
              <div className="grid grid-cols-3 gap-2">
                <select aria-label="Day" className={selectCls} value={f.day} onChange={(e) => setDob({ day: e.target.value })}>
                  <option value="">Day</option>
                  {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
                </select>
                <select aria-label="Month" className={selectCls} value={f.month} onChange={(e) => setDob({ month: e.target.value })}>
                  <option value="">Month</option>
                  {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
                <select aria-label="Year" className={selectCls} value={f.year} onChange={(e) => setDob({ year: e.target.value })}>
                  <option value="">Year</option>
                  {Array.from({ length: 125 }, (_, i) => <option key={i} value={thisYear - i}>{thisYear - i}</option>)}
                </select>
              </div>
              <button type="button" className="text-xs text-primary underline" onClick={() => set({ day: "", month: "", year: "", age: "" })}>Clear</button>
            </fieldset>
            <Field label="Age *"><Input required type="number" min={0} max={1000} placeholder="Age" value={f.age} onChange={(e) => set({ age: e.target.value, day: "", month: "", year: "" })} /></Field>
            <Field label="Year / Month / Day">
              <select className={selectCls} value={f.unit} onChange={(e) => set({ unit: e.target.value, day: "", month: "", year: "" })}>
                <option value="years">Years</option><option value="months">Months</option><option value="days">Days</option>
              </select>
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Field label="Contact Number">
                <span className="flex items-center gap-2">
                  <span className="rounded-md border px-2 py-1 text-sm whitespace-nowrap">🇮🇳 +91</span>
                  <Input required inputMode="numeric" pattern="[0-9]{10}" title="10 digits" maxLength={10} placeholder="81234 56789" value={f.phone} onChange={(e) => set({ phone: e.target.value.replace(/\D/g, "") })} />
                </span>
              </Field>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.whatsapp} onChange={(e) => set({ whatsapp: e.target.checked })} /> Send whatsapp message to patient</label>
            </div>
            <Radios label="Phone Number Belongs To" name="belongs" value={f.phoneBelongsTo} options={[["PATIENT", "Patient"], ["RELATIVE", "Relative/Guardian"]]} onChange={(v) => set({ phoneBelongsTo: v })} />
          </div>
          <Field label="Email"><Input type="email" placeholder="Email" value={f.email} onChange={(e) => set({ email: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Organisation">
              <select className={selectCls} value={f.organisation} onChange={(e) => set({ organisation: e.target.value })}>
                {!lists.organisations.some((o) => o.name === f.organisation) && <option>{f.organisation}</option>}
                {lists.organisations.map((o) => <option key={o.name}>{o.name}</option>)}
              </select>
            </Field>
            <Field label="Referral">
              <select className={selectCls} value={f.referrer} onChange={(e) => set({ referrer: e.target.value })}>
                {!lists.referrals.some((o) => o.name === f.referrer) && <option>{f.referrer}</option>}
                {lists.referrals.map((o) => <option key={o.name}>{o.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {patient && <Button type="submit" value="save" variant="outline" disabled={pending}>Save changes</Button>}
            <Button type="submit" value="bill" disabled={pending}>{pending ? "Saving…" : patient ? "Save & bill patient" : "Register & bill patient"}</Button>
          </div>
        </CardContent>
      </Card>

      {defaults.showHistory && (
        <Card>
          <CardHeader><CardTitle className="text-base">Patient Medical History</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Radios label="Covid vaccine received" name="covidVaccine" value={h("covidVaccine")} options={YES_NO} onChange={(v) => setH("covidVaccine", v)} />
            <Field label="Type of Vaccine, if received?">
              <select className={selectCls} value={h("vaccineType")} onChange={(e) => setH("vaccineType", e.target.value)}>
                <option value="">Type of Vaccine, if received?</option>
                {VACCINES.map((v) => <option key={v}>{v}</option>)}
              </select>
            </Field>
            <Field label="Vaccination Date"><Input type="date" max={istDay()} value={h("vaccinationDate")} onChange={(e) => setH("vaccinationDate", e.target.value)} /></Field>
            <Field label="Date of Vaccine Dose 2"><Input type="date" max={istDay()} value={h("dose2Date")} onChange={(e) => setH("dose2Date", e.target.value)} /></Field>
            <Radios label="Have you installed Arogya Setu App" name="arogyaSetu" value={h("arogyaSetu")} options={YES_NO} onChange={(v) => setH("arogyaSetu", v)} />
            <Radios label="Is Patient Hospitalized?" name="hospitalised" value={h("hospitalised")} options={YES_NO} onChange={(v) => setH("hospitalised", v)} />
            <Field label="Patient Category">
              <select className={selectCls} value={h("patientCategory")} onChange={(e) => setH("patientCategory", e.target.value)}>
                <option value="">Patient Category</option>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Radios label="Travel and Exposure Details" name="travel" value={h("travel")} options={[["NONE", "No Travel History"], ["TRAVELLED", "Has travel / exposure history"]]} onChange={(v) => setH("travel", v)} />
            {h("travel") === "TRAVELLED" && <Input aria-label="Travel details" placeholder="Places visited, dates, contact with a case" maxLength={300} value={h("travelDetails")} onChange={(e) => setH("travelDetails", e.target.value)} />}
          </CardContent>
        </Card>
      )}
    </form>
  )
}
