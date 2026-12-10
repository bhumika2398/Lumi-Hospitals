"use client"

import { useEffect, useState, useTransition } from "react"
import { toast } from "sonner"
import { Download, Eye, Printer } from "lucide-react"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { EntityDialog } from "@/components/shared/entity-dialog"
import { DeleteButton } from "@/components/shared/delete-button"
import { printUrl } from "@/components/shared/section-bar"
import { SheetFields, EMPTY_SHEET, type SheetValues } from "@/components/emr/sheet-fields"
import { getDoctorTemplates, deleteDoctorTemplate } from "@/actions/templates"
import { createConsultationTemplate } from "@/actions/clinical"

type Doctor = { id: string; name: string; specialization: string | null }
type Template = Awaited<ReturnType<typeof getDoctorTemplates>>[number]

export function TemplatesManager({ doctors, patients }: { doctors: Doctor[]; patients: { id: string; label: string }[] }) {
  const [patientId, setPatientId] = useState("")
  const [doctorId, setDoctorId] = useState(doctors[0]?.id ?? "")
  // null while loading for the selected doctor
  const [loaded, setLoaded] = useState<{ doctorId: string; list: Template[] } | null>(null)
  const templates = loaded?.doctorId === doctorId ? loaded.list : null
  const setList = (fn: (l: Template[]) => Template[]) => setLoaded((p) => p && { ...p, list: fn(p.list) })

  useEffect(() => {
    if (!doctorId) return
    let live = true
    getDoctorTemplates(doctorId, "CONSULTATION").then((list) => live && setLoaded({ doctorId, list }))
    return () => {
      live = false
    }
  }, [doctorId])

  return (
    <Card>
      <CardHeader className="flex flex-row items-end justify-between gap-3">
        <div className="w-64 space-y-1.5">
          <Label htmlFor="tpl-doctor" className="text-xs text-muted-foreground">
            Doctor
          </Label>
          <select id="tpl-doctor" className="h-8 w-full rounded-md border bg-background px-2 text-sm" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <EntityDialog title="New template" triggerLabel="New template" triggerVariant="default">
          {(close) => (
            <TemplateForm
              doctorId={doctorId}
              onCreated={(t) => {
                setList((prev) => [...prev, t])
                close()
              }}
            />
          )}
        </EntityDialog>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="tpl-patient" className="text-xs text-muted-foreground">
            Print for patient (adds name, UHID barcode, diagnosis and history)
          </Label>
          <select id="tpl-patient" className="h-8 w-full rounded-md border bg-background px-2 text-sm" value={patientId} onChange={(e) => setPatientId(e.target.value)}>
            <option value="">Blank template (no patient)</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        {templates?.length === 0 && <p className="text-sm text-muted-foreground">No templates for this doctor yet.</p>}
        {templates?.map((t) => {
          const url = patientId ? `/api/template-print/${t.id}?patient=${patientId}` : `/api/section/template?id=${t.id}`
          return (
            <div key={t.id} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">{t.name}</p>
                <div className="flex items-center gap-1">
                  <Button size="sm" variant="outline" nativeButton={false} render={<a href={url} target="_blank" rel="noopener noreferrer" />}>
                    <Eye className="h-3.5 w-3.5" /> View
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => printUrl(url)}>
                    <Printer className="h-3.5 w-3.5" /> Print
                  </Button>
                  <Button size="sm" variant="outline" nativeButton={false} render={<a href={`${url}&download=1`} download />}>
                    <Download className="h-3.5 w-3.5" /> Download
                  </Button>
                  <DeleteButton
                    onDelete={async () => {
                      await deleteDoctorTemplate(t.id)
                      setList((prev) => prev.filter((x) => x.id !== t.id))
                    }}
                  />
                </div>
              </div>
              <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                {(
                  [
                    ["Present complaints", t.presentComplaints],
                    ["History of present illness", t.historyOfPresentIllness],
                    ["Family history", t.familyHistory],
                    ["General advice", t.generalAdvice],
                  ] as const
                ).map(
                  ([label, value]) =>
                    value && (
                      <div key={label}>
                        <dt className="font-medium">{label}</dt>
                        <dd className="whitespace-pre-line text-muted-foreground">{value}</dd>
                      </div>
                    ),
                )}
              </dl>
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}

function TemplateForm({ doctorId, onCreated }: { doctorId: string; onCreated: (t: Template) => void }) {
  const [pending, startTransition] = useTransition()
  const [name, setName] = useState("")
  const [values, setValues] = useState<SheetValues>(EMPTY_SHEET)

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        startTransition(async () => {
          const res = await createConsultationTemplate(doctorId, name, values)
          if (!res.template) {
            toast.error(res.error ?? "Could not create template")
            return
          }
          toast.success("Template created")
          onCreated(res.template)
        })
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="tpl-name">Template name</Label>
        <Input id="tpl-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Fever" />
      </div>
      <SheetFields values={values} onChange={setValues} />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Create template"}
      </Button>
    </form>
  )
}
