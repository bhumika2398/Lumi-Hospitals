// Laboratory workflow states and filters. Safe to import on the client.
import type { LabPanel } from "@/lib/lab/templates"

export const STAGE_LABEL = {
  BOOKED: "Pending collection",
  COLLECTED: "Pending accession",
  ACCESSIONED: "Incomplete",
  PARTIAL: "Partially completed",
  COMPLETED: "Completed",
  SIGNED: "Signed",
  DISPATCHED: "Dispatched",
  REJECTED: "Rejected sample",
  CANCELLED: "Cancelled",
} as const
export type Stage = keyof typeof STAGE_LABEL

/** Event written when a doctor signs with their passkey. */
export const SIGNED_WITH_PASSKEY = "Reviewed and signed with passkey"

/** Only the lab head receives/rejects samples and signs reports. */
export const isLabHead = (role: string) => role === "LAB_HEAD"

/** Turnaround targets in hours from receipt. Placeholders: confirm with the lab. */
export const TAT_HOURS = { routine: 6, emergency: 1 }
export const DEPARTMENT_TAT: Record<string, number> = { MICROBIOLOGY: 72, HISTOPATHOLOGY: 96 }

export interface TatInput {
  stage: string
  department: string
  emergency: boolean
  receivedAt: Date | null
  signedAt: Date | null
}
/** Minutes left (negative when exceeded); null until the sample is received or once signed. */
export function tatMinutesLeft(t: TatInput, now = Date.now()): number | null {
  if (!t.receivedAt || t.signedAt || t.stage === "CANCELLED" || t.stage === "REJECTED") return null
  const hours = DEPARTMENT_TAT[t.department] ?? (t.emergency ? TAT_HOURS.emergency : TAT_HOURS.routine)
  return Math.round((t.receivedAt.getTime() + hours * 3_600_000 - now) / 60_000)
}
export const tatText = (min: number) => `${min < 0 ? "TAT exceeded by" : "TAT left"} ${Math.floor(Math.abs(min) / 60)}h ${Math.abs(min) % 60}m`

export type FilterTest = TatInput & { critical: boolean; rerun: string | null; outsourced: boolean; preliminaryAt?: Date | null; submittedAt?: Date | null; assignedTo?: string | null; orderId: string }
const active = ["ACCESSIONED", "PARTIAL", "COMPLETED", "SIGNED"]
const signed = (t: FilterTest) => t.stage === "SIGNED" || t.stage === "DISPATCHED"

/** `all` is every test (for order-level filters); `me` is the signed-in lab user's name. */
export const WORKLIST_FILTERS: { key: string; label: string; match: (t: FilterTest, all: FilterTest[], me: string) => boolean }[] = [
  { key: "all", label: "All Tests", match: (t) => active.includes(t.stage) },
  { key: "pending", label: "Pending Reports", match: (t) => ["ACCESSIONED", "PARTIAL", "COMPLETED"].includes(t.stage) },
  { key: "collected", label: "Samples Collected", match: (t) => t.stage === "COLLECTED" },
  { key: "incomplete", label: "Incomplete", match: (t) => t.stage === "ACCESSIONED" },
  { key: "partial", label: "Partially Completed", match: (t) => t.stage === "PARTIAL" },
  { key: "from-tech", label: "Sent by Technician", match: (t) => !!t.submittedAt && ["ACCESSIONED", "PARTIAL", "COMPLETED"].includes(t.stage) },
  { key: "completed", label: "Pending Approvals", match: (t) => (t.stage === "COMPLETED" || t.stage === "PARTIAL") && !!t.submittedAt },
  { key: "done", label: "Completed", match: (t) => t.stage === "COMPLETED" },
  { key: "preliminary", label: "Preliminary Released", match: (t) => !!t.preliminaryAt && !signed(t) },
  { key: "partially-signed", label: "Partially Signed", match: (t, all) => active.includes(t.stage) && all.some((x) => x.orderId === t.orderId && signed(x)) && all.some((x) => x.orderId === t.orderId && active.includes(x.stage) && !signed(x)) },
  { key: "signed", label: "Signed", match: (t) => t.stage === "SIGNED" },
  { key: "rerun", label: "Active Reruns", match: (t) => t.rerun === "REQUESTED" },
  { key: "rerun-done", label: "Rerun Completed", match: (t) => t.rerun === "DONE" },
  { key: "emergency", label: "Emergency Reports", match: (t) => t.emergency && active.includes(t.stage) },
  { key: "critical", label: "Critical Reports", match: (t) => t.critical && t.stage !== "CANCELLED" },
  { key: "tat", label: "TAT Exceeded", match: (t) => (tatMinutesLeft(t) ?? 0) < 0 },
  { key: "outsourced", label: "Outsourced", match: (t) => t.outsourced && active.includes(t.stage) },
  // nothing is ever approved without the lab head, so this queue stays empty by design
  { key: "auto", label: "Auto Approval Queue", match: () => false },
  { key: "cancelled", label: "Cancelled Reports", match: (t) => t.stage === "CANCELLED" },
  { key: "mine", label: "Assigned to Me", match: (t, _all, me) => t.assignedTo === me && active.includes(t.stage) },
  { key: "dispatched", label: "Archives / Dispatched", match: (t) => t.stage === "DISPATCHED" },
]

export function sampleTypeFor(panel: Pick<LabPanel, "key" | "department" | "sample"> | undefined) {
  if (!panel) return "Blood"
  if (panel.sample) return panel.sample
  if (panel.key === "urine") return "Urine"
  return panel.department === "BIOCHEMISTRY" || panel.department === "SEROLOGY" ? "Serum" : "Whole blood"
}

export const DESIGNATIONS = ["Mr.", "Mrs.", "Ms.", "Master.", "Miss.", "Baby", "B/O", "Dr."]
