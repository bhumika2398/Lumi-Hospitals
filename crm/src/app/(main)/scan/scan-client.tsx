"use client"

import Link from "next/link"
import { useRef, useState, useTransition } from "react"
import { FileText, FlaskConical, Printer, Receipt, ScanBarcode, User } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { UhidBarcode, printLabel } from "@/components/patients/uhid-barcode"
import { PatientHistoryButtons } from "@/components/patients/history-buttons"
import { findPatientByUhid } from "@/actions/scan"

type Patient = Awaited<ReturnType<typeof findPatientByUhid>>

export function ScanClient({ initialCode, initialPatient }: { initialCode: string; initialPatient: Patient }) {
  const [value, setValue] = useState(initialCode)
  const [scanned, setScanned] = useState(initialCode)
  const [patient, setPatient] = useState<Patient>(initialPatient)
  const [copies, setCopies] = useState(1)
  const [tests, setTests] = useState("CBC")
  const [pending, startTransition] = useTransition()
  const inputRef = useRef<HTMLInputElement>(null)

  function handleScan(e: React.FormEvent) {
    e.preventDefault()
    const code = value.trim().toUpperCase()
    if (!code) return
    // Select the text so the next scan overwrites it.
    inputRef.current?.select()
    startTransition(async () => {
      try {
        const found = await findPatientByUhid(code)
        setPatient(found)
        setScanned(code)
      } catch {
        setPatient(null)
        setScanned("")
        toast.error("Could not look up that code")
      }
    })
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Scan UHID</h1>
        <p className="text-sm text-muted-foreground">Scan a patient or sample barcode, or type the UHID or sample ID and press Enter.</p>
      </div>

      <form onSubmit={handleScan} className="relative">
        <ScanBarcode className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={inputRef}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          aria-label="UHID barcode"
          placeholder="LH-YYYY-NNNNNN"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={(e) => e.target.select()}
          className="h-12 pl-11 font-mono text-lg uppercase"
        />
      </form>

      {pending && <p className="text-sm text-muted-foreground">Looking up…</p>}

      {!pending && scanned && !patient && (
        <p role="alert" className="rounded-xl border bg-background p-4 text-sm text-destructive">
          No patient found with UHID {scanned}.
        </p>
      )}

      {!pending && patient && (
        <div className="space-y-4 rounded-xl border bg-background p-5">
          <div>
            <h2 className="text-lg font-semibold">{patient.name}</h2>
            <p className="text-sm text-muted-foreground">
              {patient.age !== null ? `${patient.age} yrs` : "Age unknown"}
              {patient.gender ? ` · ${patient.gender}` : ""} · {patient.phone}
            </p>
          </div>

          <PatientHistoryButtons patientId={patient.id} />

          <UhidBarcode patientId={patient.id} uhid={patient.uhid} />

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              className="gap-1.5"
              nativeButton={false}
              render={
                <Link href={`/patients/${patient.id}`}>
                  <User className="h-3.5 w-3.5" />
                  Open profile
                </Link>
              }
            />
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              nativeButton={false}
              render={
                <Link href={`/patients/${patient.id}?tab=reports`}>
                  <FileText className="h-3.5 w-3.5" />
                  New lab report
                </Link>
              }
            />
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              nativeButton={false}
              render={
                <Link href={`/billing/new?patientId=${patient.id}`}>
                  <Receipt className="h-3.5 w-3.5" />
                  New bill
                </Link>
              }
            />
          </div>

          <div className="flex flex-wrap items-end gap-2 border-t pt-4">
            <div className="space-y-1">
              <Label htmlFor="label-copies">Copies</Label>
              <Input
                id="label-copies"
                type="number"
                min={1}
                max={20}
                value={copies}
                onChange={(e) => setCopies(Math.min(20, Math.max(1, Math.floor(Number(e.target.value)) || 1)))}
                className="w-20"
              />
            </div>
            <Button variant="outline" className="gap-1.5" onClick={() => printLabel(patient.id, copies)}>
              <Printer className="h-4 w-4" />
              Print labels
            </Button>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor="lab-tests">Tests (comma separated)</Label>
              <Input id="lab-tests" value={tests} onChange={(e) => setTests(e.target.value)} className="w-52" />
            </div>
            <Button
              variant="outline"
              className="gap-1.5"
              nativeButton={false}
              render={
                <a href={`/api/lab-order/${patient.id}?tests=${encodeURIComponent(tests)}`} download>
                  <FlaskConical className="h-4 w-4" />
                  Download lab order (HL7)
                </a>
              }
            />
          </div>
        </div>
      )}
    </div>
  )
}
