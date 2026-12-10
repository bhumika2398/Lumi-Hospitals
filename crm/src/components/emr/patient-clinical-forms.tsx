"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { EntityDialog } from "@/components/shared/entity-dialog"
import { PdfRowActions } from "@/components/shared/pdf-row-actions"
import { SheetFields, EMPTY_SHEET, type SheetValues } from "@/components/emr/sheet-fields"
import { createClinicalSheet, createPatientPrescription } from "@/actions/clinical"
import { formatDate } from "@/lib/format"

export type DoctorOption = { id: string; name: string }
export type TemplateOption = {
  id: string
  name: string
  presentComplaints: string | null
  historyOfPresentIllness: string | null
  familyHistory: string | null
  generalAdvice: string | null
}
const selectCls = "h-8 w-full rounded-md border bg-background px-2 text-sm"

export function DoctorSelect({ doctors, value, onChange }: { doctors: DoctorOption[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor="doctor-select">Doctor</Label>
      <select id="doctor-select" className={selectCls} value={value} onChange={(e) => onChange(e.target.value)}>
        {doctors.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
    </div>
  )
}

export function NewPrescription({ patientId, doctors, medicines }: { patientId: string; doctors: DoctorOption[]; medicines: string[] }) {
  return (
    <EntityDialog title="New prescription" triggerLabel="New prescription" triggerVariant="default">
      {(close) => <PrescriptionForm patientId={patientId} doctors={doctors} medicines={medicines} onDone={close} />}
    </EntityDialog>
  )
}

const BLANK_ITEM = { medicineName: "", dosage: "", frequency: "", duration: "", instructions: "" }

function PrescriptionForm({ patientId, doctors, medicines, onDone }: { patientId: string; doctors: DoctorOption[]; medicines: string[]; onDone: () => void }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [doctorId, setDoctorId] = useState(doctors[0]?.id ?? "")
  const [items, setItems] = useState([BLANK_ITEM])
  const set = (i: number, k: keyof typeof BLANK_ITEM, v: string) => setItems((p) => p.map((r, j) => (j === i ? { ...r, [k]: v } : r)))

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        startTransition(async () => {
          const res = await createPatientPrescription(patientId, doctorId, {
            diagnosis: String(fd.get("diagnosis") || ""),
            notes: String(fd.get("notes") || ""),
            items: items.filter((r) => r.medicineName.trim()),
          })
          if (res.error) {
            toast.error(res.error)
            return
          }
          toast.success("Prescription saved")
          router.refresh()
          onDone()
        })
      }}
    >
      <DoctorSelect doctors={doctors} value={doctorId} onChange={setDoctorId} />
      <div className="space-y-1.5">
        <Label htmlFor="rx-diagnosis">Diagnosis</Label>
        <Input id="rx-diagnosis" name="diagnosis" />
      </div>
      <datalist id="rx-medicines">
        {medicines.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      {items.map((r, i) => (
        <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_1.5fr_auto]" data-wide>
          <Input className="col-span-2 sm:col-span-1" list="rx-medicines" placeholder="Medicine name" aria-label="Medicine name" value={r.medicineName} onChange={(e) => set(i, "medicineName", e.target.value)} />
          <Input placeholder="Dose" aria-label="Dose" value={r.dosage} onChange={(e) => set(i, "dosage", e.target.value)} />
          <Input placeholder="Frequency (1-0-1)" aria-label="Frequency" value={r.frequency} onChange={(e) => set(i, "frequency", e.target.value)} />
          <Input placeholder="Duration" aria-label="Duration" value={r.duration} onChange={(e) => set(i, "duration", e.target.value)} />
          <Input placeholder="Instructions" aria-label="Instructions" value={r.instructions} onChange={(e) => set(i, "instructions", e.target.value)} />
          {items.length > 1 && (
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove medicine" className="text-destructive" onClick={() => setItems((p) => p.filter((_, j) => j !== i))}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" className="gap-1.5 justify-self-start" onClick={() => setItems((p) => [...p, BLANK_ITEM])}>
        <Plus className="h-3.5 w-3.5" /> Add medicine
      </Button>
      <div className="space-y-1.5">
        <Label htmlFor="rx-notes">Advice / notes</Label>
        <Textarea id="rx-notes" name="notes" rows={2} />
      </div>
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Save prescription"}
      </Button>
    </form>
  )
}

type SheetRow = { id: string; createdAt: Date; presentComplaints: string; doctor: { name: string } }

export function ConsultationSheets({ patientId, doctors, templates, sheets }: { patientId: string; doctors: DoctorOption[]; templates: TemplateOption[]; sheets: SheetRow[] }) {
  return (
    <Card className="mb-4">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Consultation sheets (Lumi letterhead)</CardTitle>
        <EntityDialog title="New consultation sheet" triggerLabel="New sheet" triggerVariant="default">
          {(close) => <SheetForm patientId={patientId} doctors={doctors} templates={templates} onDone={close} />}
        </EntityDialog>
      </CardHeader>
      <CardContent className="space-y-2">
        {sheets.length === 0 && <p className="text-sm text-muted-foreground">No sheets yet.</p>}
        {sheets.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{s.presentComplaints}</p>
              <p className="text-xs text-muted-foreground">
                {formatDate(s.createdAt)} · {s.doctor.name}
              </p>
            </div>
            <PdfRowActions kind="sheet" id={s.id} />
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function SheetForm({ patientId, doctors, templates, onDone }: { patientId: string; doctors: DoctorOption[]; templates: TemplateOption[]; onDone: () => void }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [doctorId, setDoctorId] = useState(doctors[0]?.id ?? "")
  const [templateId, setTemplateId] = useState("")
  const [values, setValues] = useState<SheetValues>(EMPTY_SHEET)

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        startTransition(async () => {
          const res = await createClinicalSheet(patientId, doctorId, values)
          if (res.error) {
            toast.error(res.error)
            return
          }
          toast.success("Saved. Use View to print it on the letterhead.")
          router.refresh()
          onDone()
        })
      }}
    >
      <DoctorSelect doctors={doctors} value={doctorId} onChange={setDoctorId} />
      {templates.length > 0 && (
        <div className="space-y-1.5">
          <Label htmlFor="sheet-template">Start from a template</Label>
          <select
            id="sheet-template"
            className={selectCls}
            value={templateId}
            onChange={(e) => {
              setTemplateId(e.target.value)
              const t = templates.find((x) => x.id === e.target.value)
              setValues(
                t
                  ? {
                      presentComplaints: t.presentComplaints ?? "",
                      historyOfPresentIllness: t.historyOfPresentIllness ?? "",
                      familyHistory: t.familyHistory ?? "",
                      generalAdvice: t.generalAdvice ?? "",
                    }
                  : EMPTY_SHEET,
              )
            }}
          >
            <option value="">Blank</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <SheetFields key={templateId} values={values} onChange={setValues} />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Save sheet"}
      </Button>
    </form>
  )
}
