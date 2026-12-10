"use client"

import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { EntityDialog } from "@/components/shared/entity-dialog"
import { LabReportForm } from "@/components/lab/lab-report-form"
import { createPatient } from "@/actions/patients"
import { defaultGroup } from "@/lib/lab/templates"

export type LabPatient = { id: string; label: string; gender: string | null; age: number | null }

const selectCls = "h-8 w-full rounded-md border bg-background px-2 text-sm"
const NEW = "new"

export function AddLabReport({ patients, doctors }: { patients: LabPatient[]; doctors: { id: string; name: string }[] }) {
  return (
    <EntityDialog title="Add lab report" triggerLabel="Add lab report" triggerVariant="default">
      {(close) => <Body patients={patients} doctors={doctors} close={close} />}
    </EntityDialog>
  )
}

function Body({ patients, doctors, close }: { patients: LabPatient[]; doctors: { id: string; name: string }[]; close: () => void }) {
  const [patientId, setPatientId] = useState("")
  const [created, setCreated] = useState<LabPatient | null>(null)
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [gender, setGender] = useState<"MALE" | "FEMALE">("MALE")
  const [age, setAge] = useState("")
  const list = created ? [created, ...patients] : patients
  const selected = list.find((p) => p.id === patientId)
  const isNew = patientId === NEW
  const group = isNew ? defaultGroup(gender, age ? Number(age) : null) : defaultGroup(selected?.gender, selected?.age ?? null)

  /** Returns the patient the report belongs to, registering a new one first if needed. */
  async function resolvePatient(): Promise<{ id?: string; error?: string }> {
    if (!isNew) return patientId ? { id: patientId } : { error: "Choose a patient" }
    if (!name.trim()) return { error: "Enter the patient name" }
    if (!/^[0-9]{10}$/.test(phone)) return { error: "Enter a 10-digit phone number" }
    const [firstName, ...rest] = name.trim().split(/\s+/)
    const years = Number(age)
    const dob = age && years >= 0 && years < 130 ? `${new Date().getFullYear() - years}-01-01` : ""
    try {
      const p = await createPatient({ firstName, lastName: rest.join(" "), phone, gender, dob })
      setCreated({ id: p.id, label: `${name.trim()} (${p.uhid})`, gender, age: age ? years : null })
      setPatientId(p.id)
      return { id: p.id }
    } catch {
      return { error: "Could not register the patient. Check the details." }
    }
  }

  return (
    <LabReportForm
      patientId={patientId}
      initialGroup={group}
      doctors={doctors}
      resolvePatient={resolvePatient}
      onDone={close}
    >
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="space-y-1.5 sm:col-span-4">
          <Label htmlFor="lab-patient">Patient</Label>
          <select id="lab-patient" required className={selectCls} value={patientId} onChange={(e) => setPatientId(e.target.value)}>
            <option value="">Choose a patient</option>
            <option value={NEW}>+ New patient (enter details)</option>
            {list.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        {isNew && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="lab-name">Patient name</Label>
              <Input id="lab-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lab-phone">Phone</Label>
              <Input id="lab-phone" required inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ""))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lab-gender">Sex</Label>
              <select id="lab-gender" className={selectCls} value={gender} onChange={(e) => setGender(e.target.value as "MALE" | "FEMALE")}>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lab-age">Age (years)</Label>
              <Input id="lab-age" type="number" min={0} max={129} value={age} onChange={(e) => setAge(e.target.value)} />
            </div>
          </>
        )}
      </div>
    </LabReportForm>
  )
}
