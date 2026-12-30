"use client"

import { ActionButton, FormDialog, type Field } from "@/components/lab/inv-qc/form-dialog"
import { decideVerification, recordQcResult, recordVerification, releaseHold, reviewQcResult, saveQcConfig, saveQcLot, saveQcTarget } from "@/actions/lab-qc"

type Opt = { value: string; label: string }

export function AddLotButton() {
  const fields: Field[] = [
    { name: "material", label: "Material", required: true, placeholder: "e.g. Bio-Rad Multiqual" },
    { name: "level", label: "Level", value: "Level 1" },
    { name: "lotNo", label: "Lot number", required: true },
    { name: "expiry", label: "Expiry", type: "date", required: true },
    { name: "manufacturer", label: "Manufacturer" },
    { name: "storage", label: "Storage" },
    { name: "stabilityDays", label: "Open stability (days)", type: "number" },
  ]
  return <FormDialog label="Add QC lot" title="Add QC lot" fields={fields} action={saveQcLot} />
}

export function AddTargetButton({ lotId }: { lotId: string }) {
  const fields: Field[] = [
    { name: "analyte", label: "Analyte", required: true },
    { name: "instrument", label: "Instrument", placeholder: "blank = any" },
    { name: "unit", label: "Unit" },
    { name: "mean", label: "Mean", type: "number", required: true },
    { name: "sd", label: "SD", type: "number", required: true },
    { name: "source", label: "Source of target", placeholder: "Package insert / own mean" },
  ]
  return <FormDialog label="Add target" title="Add target" variant="outline" fields={fields} action={(f) => saveQcTarget(lotId, f)} />
}

export function EnterResultButton({ targets, batches }: { targets: Opt[]; batches: Opt[] }) {
  const fields: Field[] = [
    { name: "targetId", label: "Control / analyte", type: "select", options: targets, required: true },
    { name: "observed", label: "Observed value", type: "number", required: true },
    { name: "runLabel", label: "Run label", placeholder: "e.g. 22-Dec AM" },
    { name: "reagentBatchId", label: "Reagent batch (optional)", type: "select", options: batches },
    { name: "comment", label: "Comment", type: "textarea" },
  ]
  return <FormDialog label="Enter QC result" title="Enter QC result" fields={fields} action={recordQcResult} />
}

export function CorrectButton({ id, targetId }: { id: string; targetId: string }) {
  const fields: Field[] = [
    { name: "observed", label: "Corrected observed value", type: "number", required: true },
    { name: "runLabel", label: "Run label" },
    { name: "comment", label: "Why is this corrected?", type: "textarea", required: true },
  ]
  return <FormDialog label="Correct" title="Correct QC result" variant="outline" size="xs" fields={fields} submitLabel="Record correction"
    note="The original result stays on record; this adds a new result that supersedes it." action={(f) => recordQcResult({ ...f, targetId, supersedes: id })} />
}

export function ReviewButtons({ id }: { id: string }) {
  return (
    <span className="flex gap-1">
      <ActionButton label="Accept" action={(r) => reviewQcResult(id, "ACCEPT", r)} />
      <ActionButton label="Reject" ask="Reason for rejecting this result:" variant="destructive" action={(r) => reviewQcResult(id, "REJECT", r)} />
      <ActionButton label="Override" ask="Reason for overriding the rule failure:" action={(r) => reviewQcResult(id, "OVERRIDE", r)} />
    </span>
  )
}

export function ReleaseHoldButton({ id }: { id: string }) {
  const fields: Field[] = [
    { name: "reason", label: "Reason for release", type: "textarea", required: true },
    { name: "investigation", label: "Investigation / corrective action", type: "textarea", required: true },
  ]
  return <FormDialog label="Release hold" title="Release hold" variant="outline" size="xs" fields={fields} submitLabel="Release"
    note="Needs a later passing QC result that has been accepted." action={(f) => releaseHold(id, f)} />
}

export function ConfigButton() {
  const fields: Field[] = [
    { name: "analyte", label: "Analyte", required: true },
    { name: "instrument", label: "Instrument", placeholder: "blank = any" },
    { name: "rules", label: "Rules (comma list)", value: "1-3s,2-2s,R-4s,4-1s,10x" },
    { name: "frequencyHours", label: "QC frequency (hours)", type: "number", value: 24 },
    { name: "holdOnFail", label: "Hold reporting on failure", type: "checkbox", value: true },
  ]
  return <FormDialog label="Configure rules" title="Configure QC rules" fields={fields} action={saveQcConfig} />
}

export function RecordVerificationButton({ id, analyte, lots }: { id: string; analyte: string; lots: Opt[] }) {
  const fields: Field[] = [
    { name: "observation", label: "Observation", type: "textarea", required: true },
    { name: "analyte", label: "Analyte", value: analyte },
    { name: "instrument", label: "Instrument" },
    { name: "lotId", label: "QC lot used", type: "select", options: lots },
  ]
  return <FormDialog label="Record verification" title="Record verification" size="xs" fields={fields} action={(f) => recordVerification(id, f)} />
}

export function DecideVerificationButtons({ id }: { id: string }) {
  return (
    <span className="flex gap-1">
      <ActionButton label="Accept" ask="Note (optional):" action={(n) => decideVerification(id, true, n)} />
      <ActionButton label="Reject" ask="Reason for rejecting:" variant="destructive" action={(n) => decideVerification(id, false, n)} />
    </span>
  )
}
