"use client"

import { Fragment, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { createLabReport } from "@/actions/lab"
import { ATTACHMENT_ACCEPT, ATTACHMENT_MAX_BYTES } from "@/lib/attachments"
import {
  LAB_PANELS,
  GROUP_LABEL,
  panelByKey,
  refFor,
  flagFor,
  derivedValues,
  type SampleGroup,
} from "@/lib/lab/templates"

const selectCls = "h-8 w-full rounded-md border bg-background px-2 text-sm"
const CUSTOM = "custom"
const emptyRow = () => ({ testName: "", value: "", unit: "", referenceRange: "" })
const COLUMNS = [["testName", "Test name"], ["value", "Result"], ["unit", "Unit"], ["referenceRange", "Reference range"]] as const

export function LabReportForm({
  patientId,
  initialGroup,
  onDone,
  doctors,
  resolvePatient,
  children,
}: {
  patientId: string
  initialGroup: SampleGroup
  onDone: () => void
  doctors: { id: string; name: string }[]
  /** used when the patient is chosen or registered inside this form */
  resolvePatient?: () => Promise<{ id?: string; error?: string }>
  children?: React.ReactNode
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [panelKey, setPanelKey] = useState("cbc")
  // follows the patient's sex and age until someone picks a group by hand
  const [picked, setGroup] = useState<SampleGroup | null>(null)
  const group = picked ?? initialGroup
  const [values, setValues] = useState<Record<string, string>>({})
  const custom = panelKey === CUSTOM
  const panel = panelByKey(panelKey) ?? { rows: [] as NonNullable<ReturnType<typeof panelByKey>>["rows"] }
  const [title, setTitle] = useState("")
  const [rows, setRows] = useState([emptyRow()])
  const [file, setFile] = useState<File | null>(null)
  const derived = derivedValues(panelKey, values)
  const valueOf = (name: string, initial?: string) => values[name] ?? derived[name] ?? initial ?? ""

  return (
    <form
      className="flex flex-col gap-2.5"
      data-wide
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        const results = Object.fromEntries(panel.rows.map((r) => [r.name, valueOf(r.name, r.initial)]))
        const customRows = rows.filter((r) => r.testName.trim() && r.value.trim())
        if (custom) {
          if (!title.trim()) return void toast.error("Enter the report name")
          if (!customRows.length && !file) return void toast.error("Add at least one result or choose a document")
          if (file && file.size > ATTACHMENT_MAX_BYTES) return void toast.error("File is larger than 4 MB")
        } else if (!Object.values(results).some((v) => v.trim())) {
          return void toast.error("Enter at least one result")
        }
        startTransition(async () => {
          const patient: { id?: string; error?: string } = resolvePatient ? await resolvePatient() : { id: patientId }
          if (!patient.id) {
            toast.error(patient.error ?? "Choose a patient")
            return
          }
          const res = await createLabReport({
            patientId: patient.id,
            doctorId: String(fd.get("doctorId") || ""),
            panelKey,
            group,
            values: results,
            custom: custom ? { title, rows: customRows, fileName: file?.name } : undefined,
            impression: String(fd.get("impression") || ""),
            reportDate: String(fd.get("reportDate") || ""),
          })
          if (res.error) {
            toast.error(res.error)
            return
          }
          toast.success(`Report ${res.labNo} saved`)
          if (custom && file) {
            const body = new FormData()
            body.set("section", "patient-reports")
            body.set("id", patient.id)
            body.set("file", file)
            const up = await fetch("/api/attachments", { method: "POST", body }).catch(() => null)
            if (!up?.ok) toast.error("Report saved, but the document could not be uploaded. Add it from the patient's Reports tab.")
          }
          router.refresh()
          onDone()
        })
      }}
    >
      {children}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_9rem_1fr]">
        <div className="space-y-1.5">
          <Label htmlFor="lab-doctor">Referred by doctor</Label>
          <select id="lab-doctor" name="doctorId" className={selectCls} defaultValue="">
            <option value="">Self</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lab-panel">Report format</Label>
          <select
            id="lab-panel"
            className={selectCls}
            value={panelKey}
            onChange={(e) => {
              setPanelKey(e.target.value)
              setValues({})
            }}
          >
            <option value={CUSTOM}>+ New report (not in this list)</option>
            {LAB_PANELS.filter((p) => !p.narrative).map((p) => (
              <option key={p.key} value={p.key}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lab-date">Report date</Label>
          <Input id="lab-date" name="reportDate" type="date" />
        </div>
        <div className="space-y-1.5">
        <Label>Reference values for</Label>
        <div className="grid min-h-8 grid-cols-3 gap-1 rounded-lg border p-0.5" role="radiogroup">
          {(Object.keys(GROUP_LABEL) as SampleGroup[]).map((g) => (
            <button
              key={g}
              type="button"
              role="radio"
              aria-checked={group === g}
              onClick={() => setGroup(g)}
              className={`rounded-md text-sm font-medium ${group === g ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
            >
              {GROUP_LABEL[g]}
            </button>
          ))}
        </div>
        </div>
      </div>

      {custom && (
        <div className="space-y-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="lab-title">Report name</Label>
              <Input id="lab-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Vitamin D" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lab-file">Attach document (optional)</Label>
              <Input id="lab-file" type="file" accept={ATTACHMENT_ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </div>
          </div>
          {rows.map((row, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {COLUMNS.map(([field, label]) => (
                <Input
                  key={field}
                  aria-label={`${label} ${i + 1}`}
                  placeholder={label}
                  value={row[field]}
                  onChange={(e) => setRows((all) => all.map((r, j) => (j === i ? { ...r, [field]: e.target.value } : r)))}
                />
              ))}
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => setRows((all) => [...all, emptyRow()])}>
            Add result row
          </Button>
        </div>
      )}

      <div className="grid gap-x-3 gap-y-1 sm:grid-cols-2 lg:grid-cols-4">
        {panel.rows.map((row) => {
          const ref = refFor(row, group)
          const value = valueOf(row.name, row.initial)
          const flag = flagFor(value, ref)
          const set = (v: string) => setValues((p) => ({ ...p, [row.name]: v }))
          const id = `lab-${row.name}`
          return (
            <Fragment key={`${panelKey}-${row.name}`}>
              {row.heading && <p className="col-span-full mt-1 rounded bg-muted/60 px-2 py-0.5 text-xs font-semibold">{row.heading}</p>}
              <div className="grid grid-cols-[1fr_6rem] items-center gap-2 border-b py-1">
                <label htmlFor={id} className="min-w-0 text-xs font-medium leading-4">
                  {row.name}
                  <span className="block font-normal text-muted-foreground">
                    {ref ? `Ref: ${ref}` : "No reference range"}
                    {row.unit ? ` ${row.unit}` : ""}
                    {flag !== "NORMAL" && <strong className="ml-1 text-destructive">{flag}</strong>}
                  </span>
                </label>
                {row.options ? (
                  <select id={id} className={selectCls} value={value} onChange={(e) => set(e.target.value)}>
                    <option value="">Select</option>
                    {row.options.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                ) : (
                  <Input id={id} value={value} onChange={(e) => set(e.target.value)} className={flag !== "NORMAL" ? "border-destructive text-destructive" : ""} />
                )}
              </div>
            </Fragment>
          )
        })}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="lab-impression">Impression / remarks (optional)</Label>
        <Input id="lab-impression" name="impression" />
      </div>
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Save report"}
      </Button>
    </form>
  )
}
