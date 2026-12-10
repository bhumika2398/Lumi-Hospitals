"use client"

import { useState } from "react"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"

export interface SheetValues {
  presentComplaints: string
  historyOfPresentIllness: string
  familyHistory: string
  generalAdvice: string
}
export const EMPTY_SHEET: SheetValues = { presentComplaints: "", historyOfPresentIllness: "", familyHistory: "", generalAdvice: "" }

const FAMILY = ["Diabetes mellitus", "Hypertension", "Heart disease", "Asthma", "Thyroid disorder", "Cancer", "Tuberculosis", "No significant family history"]
const ADVICE = [
  "Take medicines as prescribed",
  "Drink plenty of fluids",
  "Take adequate rest",
  "Low salt diet",
  "Diabetic diet",
  "Walk 30 minutes daily",
  "Avoid smoking and alcohol",
  "Review after 1 week",
  "Return immediately if symptoms worsen",
]

const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean)
const toggleLine = (s: string, line: string) => {
  const all = lines(s)
  return (all.includes(line) ? all.filter((l) => l !== line) : [...all, line]).join("\n")
}

function Optional({ label, value, onChange, choices }: { label: string; value: string; onChange: (v: string) => void; choices: string[] }) {
  const [on, setOn] = useState(value !== "")
  const selected = lines(value)
  const id = `sheet-${label}`
  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={id}>
          {label} <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Switch
          id={id}
          checked={on}
          onCheckedChange={(v) => {
            setOn(v)
            if (!v) onChange("")
          }}
        />
      </div>
      {on && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {choices.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={selected.includes(c)}
                onClick={() => onChange(toggleLine(value, c))}
                className={`rounded-md border px-2 py-1 text-xs ${selected.includes(c) ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
              >
                {c}
              </button>
            ))}
          </div>
          <Textarea aria-label={label} rows={3} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Select above or type" />
        </>
      )}
    </div>
  )
}

/** Remount (change `key`) when loading a template so the toggles match its contents. */
export function SheetFields({ values, onChange }: { values: SheetValues; onChange: (v: SheetValues) => void }) {
  const set = (k: keyof SheetValues) => (v: string) => onChange({ ...values, [k]: v })
  return (
    <div className="col-span-full grid items-start gap-3 sm:grid-cols-2" data-wide>
      <div className="space-y-1.5">
        <Label htmlFor="sheet-complaints">Present complaints</Label>
        <Textarea id="sheet-complaints" required rows={3} value={values.presentComplaints} onChange={(e) => set("presentComplaints")(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sheet-hpi">History of present illness</Label>
        <Textarea id="sheet-hpi" rows={3} value={values.historyOfPresentIllness} onChange={(e) => set("historyOfPresentIllness")(e.target.value)} />
      </div>
      <Optional label="Family history" value={values.familyHistory} onChange={set("familyHistory")} choices={FAMILY} />
      <Optional label="General advice" value={values.generalAdvice} onChange={set("generalAdvice")} choices={ADVICE} />
    </div>
  )
}
