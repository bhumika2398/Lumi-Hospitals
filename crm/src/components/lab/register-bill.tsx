"use client"

import { useMemo, useState, useSyncExternalStore, useTransition } from "react"
import { toast } from "sonner"
import { loadPatient } from "@/actions/lab-billing"
import { BillPatient } from "./registration/bill-patient"
import { PatientSearchBox } from "./registration/patient-search"
import { RegistrationForm, type FormDefaults } from "./registration/registration-form"
import { RegistrationToolbar } from "./registration/toolbar"
import type { CatalogTest, Lists, PatientInfo } from "./registration/shared"

const KEY = "lumi-lab-registration"
const DEFAULTS: FormDefaults = { patientType: "OPD", whatsapp: true, showHistory: true }
const subscribe = (cb: () => void) => {
  window.addEventListener(KEY, cb)
  return () => window.removeEventListener(KEY, cb)
}
const read = () => localStorage.getItem(KEY) ?? ""

/** Registration settings, kept on this computer. */
function useDefaults() {
  const raw = useSyncExternalStore(subscribe, read, () => "")
  const value = useMemo<FormDefaults>(() => {
    try {
      return { ...DEFAULTS, ...JSON.parse(raw || "{}") }
    } catch {
      return DEFAULTS
    }
  }, [raw])
  const save = (d: FormDefaults) => {
    localStorage.setItem(KEY, JSON.stringify(d))
    window.dispatchEvent(new Event(KEY))
  }
  return [value, save, raw] as const
}

export function RegisterBill({ billing, editing, nextUhid, tests, lists, collectionType }: {
  billing: PatientInfo | null
  editing: PatientInfo | null
  nextUhid: string
  tests: CatalogTest[]
  lists: Lists
  collectionType: string
}) {
  const [defaults, saveDefaults, rawDefaults] = useDefaults()
  const [tab, setTab] = useState<"new" | "update">(editing ? "update" : "new")
  const [chosen, setChosen] = useState<PatientInfo | null>(editing)
  const [bill, setBill] = useState<PatientInfo | null>(billing)
  const [version, setVersion] = useState(0)
  const [loading, start] = useTransition()
  const bump = () => setVersion((n) => n + 1)

  function open(id: string) {
    start(async () => {
      const p = await loadPatient(id)
      if (!p) return void toast.error("Could not load the patient")
      setChosen(p)
      setTab("update")
      bump()
    })
  }
  function reset() {
    // drop ?patientId from the address so a refresh does not reopen the last patient
    window.history.replaceState(null, "", "/lab/register")
    setBill(null)
    setChosen(null)
    setTab("new")
    bump()
  }

  if (bill)
    return (
      <BillPatient
        key={`${bill.id}-${version}`}
        patient={bill}
        tests={tests}
        lists={lists}
        collectionType={collectionType}
        onBack={() => { setChosen(bill); setTab("update"); setBill(null); bump() }}
        onNew={reset}
      />
    )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b">
        <div role="tablist" className="flex gap-4">
          {([["new", "New Registration"], ["update", "Update Existing"]] as const).map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} className={`border-b-2 px-1 pb-2 text-sm font-medium ${tab === key ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`} onClick={() => { setTab(key); bump() }}>
              {label}
            </button>
          ))}
        </div>
        <div className="pb-2"><RegistrationToolbar tests={tests} defaults={defaults} onDefaults={saveDefaults} /></div>
      </div>

      <PatientSearchBox onPick={open} />
      {loading && <p className="text-sm font-medium text-foreground/80">Loading patient…</p>}

      {tab === "update" && !chosen ? (
        <p className="rounded-lg border p-6 text-center text-sm text-muted-foreground">Search and select a patient above to update their details or bill them.</p>
      ) : (
        <RegistrationForm
          key={`${tab}-${chosen?.id}-${version}-${rawDefaults}`}
          patient={tab === "update" ? chosen : null}
          nextUhid={nextUhid}
          lists={lists}
          defaults={defaults}
          onBill={setBill}
          onSaved={(p) => { setChosen(p); setTab("update"); bump() }}
        />
      )}
    </div>
  )
}
