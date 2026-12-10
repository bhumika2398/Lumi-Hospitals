import { notFound } from "next/navigation"
import { getEncounter } from "@/actions/encounters"
import { getDoctorTemplates } from "@/actions/templates"
import { getDoctorSignature } from "@/actions/signature"
import { EncounterWorkspace } from "@/components/emr/encounter-workspace"

export default async function EncounterPage({
  params,
}: {
  params: Promise<{ id: string; encounterId: string }>
}) {
  const { id: patientId, encounterId } = await params
  const encounter = await getEncounter(encounterId)
  if (!encounter || encounter.patientId !== patientId) notFound()

  const [all, signature] = await Promise.all([
    getDoctorTemplates(encounter.doctorId),
    getDoctorSignature(encounter.doctorId),
  ])
  // consultation templates fill the SOAP note too
  const templates = all.flatMap((t) => {
    if (t.type === "SOAP") return [t]
    if (t.type !== "CONSULTATION") return []
    const subjective = [t.presentComplaints, t.historyOfPresentIllness, t.familyHistory && `Family history: ${t.familyHistory}`].filter(Boolean).join("\n")
    return [{ ...t, subjective, plan: t.generalAdvice }]
  })

  return (
    <EncounterWorkspace
      encounter={encounter}
      templates={templates}
      signatureUrl={signature?.signatureUrl ?? null}
    />
  )
}
