import { findPatientByUhid } from "@/actions/scan"
import { getCurrentUser } from "@/lib/auth"
import { ScanClient } from "./scan-client"

export default async function ScanPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  await getCurrentUser()
  const { code } = await searchParams
  const initialCode = typeof code === "string" ? code.trim().toUpperCase() : ""
  const initialPatient = initialCode ? await findPatientByUhid(initialCode) : null

  return <ScanClient key={initialCode} initialCode={initialCode} initialPatient={initialPatient} />
}
