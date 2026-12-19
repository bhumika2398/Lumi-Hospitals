import "server-only"
import { prisma } from "@/lib/prisma"
import type { Draw } from "./trend-data"
import { ageText } from "@/lib/pdf/lab-report"

/** A patient's lab results, one draw per report, plus whether 24/48/72 hour history applies. */
export async function loadTrends(patientId: string) {
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    include: {
      labOrders: { orderBy: { createdAt: "desc" }, include: { tests: true } },
      clinicalReports: { where: { type: "LAB" }, include: { labResults: true, labTest: true }, orderBy: { reportDate: "asc" } },
    },
  })
  if (!patient) return null
  const draws: Draw[] = patient.clinicalReports
    .filter((r) => r.labResults.length)
    .map((r) => ({
      key: r.id,
      at: (r.labTest?.collectedAt ?? r.reportDate).toISOString(),
      panel: r.title,
      department: r.labTest?.department ?? "LABORATORY",
      testId: r.labTest?.id ?? null,
      results: r.labResults.map((x) => ({ name: x.testName, value: x.value, unit: x.unit ?? "", ref: x.referenceRange ?? "", flag: x.flag })),
    }))
  // admitted ICU patients who have had more than one test
  const icu = patient.labOrders.some((o) => o.patientType === "ICU") && patient.labOrders.flatMap((o) => o.tests).length > 1
  const gender = patient.gender
  /** header block of the trend screens and PDFs */
  const about: [string, string][] = [
    ["Patient ID", patient.uhid],
    ["Name", `${patient.firstName} ${patient.lastName ?? ""}`.trim()],
    ["Sex", gender ? gender[0] + gender.slice(1).toLowerCase() : "-"],
    ["Age", ageText(patient.dob)],
    ["Contact", patient.phone || "-"],
    ["Referral", patient.labOrders[0]?.referrer ?? "-"],
  ]
  return { patient, draws, icu, about }
}
