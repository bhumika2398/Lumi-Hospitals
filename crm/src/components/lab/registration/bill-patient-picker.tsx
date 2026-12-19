"use client"

import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { td, th } from "@/components/lab/operations/styles"
import { BillPatient } from "./bill-patient"
import { PatientSearchBox } from "./patient-search"
import type { CatalogTest, Lists, PatientHit, PatientInfo } from "./shared"

/** Pick a patient (search or recent list), then bill them. */
export function BillPatientPicker({ patient, tests, lists, recent }: { patient: PatientInfo | null; tests: CatalogTest[]; lists: Lists; recent: PatientHit[] }) {
  const router = useRouter()
  const open = (id: string) => router.push(`/lab/bill-patient?patientId=${id}`)
  const back = () => router.push("/lab/bill-patient")

  if (patient) return <BillPatient patient={patient} tests={tests} lists={lists} collectionType="WALKIN" onBack={back} onNew={back} />

  return (
    <div className="space-y-3">
      <PatientSearchBox onPick={open} />
      <p className="text-sm font-semibold">Recent patients</p>
      <Card>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b"><tr>{["Patient ID", "Patient Name", "Age / Sex", "Phone", ""].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {recent.map((p) => (
                <tr key={p.id} className="cursor-pointer hover:bg-muted/40" onClick={() => open(p.id)}>
                  <td className={`${td} font-mono`}>{p.uhid}</td>
                  <td className={`${td} font-semibold`}>{p.name}</td>
                  <td className={td}>{p.ageSex}</td>
                  <td className={td}>{p.phone}</td>
                  <td className={`${td} text-right`}><Button size="sm">Bill</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {recent.length === 0 && <p className="py-6 text-center text-sm font-medium">No patients yet. Register one first.</p>}
        </CardContent>
      </Card>
    </div>
  )
}
