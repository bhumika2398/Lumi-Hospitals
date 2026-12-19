import Link from "next/link"
import { getLabUser } from "@/lib/lab/session"
import { findPatients, patientInfo, priceLists, testCatalog } from "@/components/lab/registration/server"
import { BillPatientPicker } from "@/components/lab/registration/bill-patient-picker"

export default async function BillPatientPage({ searchParams }: { searchParams: Promise<{ patientId?: string }> }) {
  await getLabUser()
  const { patientId } = await searchParams
  const patient = patientId ? await patientInfo(patientId) : null
  const [tests, lists, recent] = await Promise.all([testCatalog(), priceLists(), patient ? [] : findPatients("", 20)])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Bill Patient</h1>
        <Link href="/lab/register" className="text-sm font-semibold underline">New patient registration</Link>
      </div>
      <BillPatientPicker key={patient?.id ?? "pick"} patient={patient} tests={tests} lists={lists} recent={recent} />
    </div>
  )
}
