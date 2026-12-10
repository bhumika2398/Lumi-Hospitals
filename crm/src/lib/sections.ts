// Every printable / attachable section of the CRM. Safe to import on the client.
import type { Scope } from "@/lib/permissions"
import { canAccess } from "@/lib/permissions"

export interface SectionMeta {
  title: string
  scope: Scope
  /** medical content: admin and doctors only */
  clinical?: boolean
  /** needs ?id= (patient, bill, consultation or template id) */
  needsId?: boolean
}

export const SECTIONS = {
  dashboard: { title: "Today's summary", scope: "dashboard" },
  patients: { title: "Patient list", scope: "patients" },
  appointments: { title: "Appointments", scope: "appointments" },
  availability: { title: "Doctor availability", scope: "schedule" },
  calendar: { title: "Calendar", scope: "schedule" },
  queue: { title: "Today's queue", scope: "queue" },
  "waiting-list": { title: "Waiting list", scope: "waiting-list" },
  "follow-ups": { title: "Follow-ups", scope: "follow-ups" },
  communications: { title: "Communications", scope: "communications" },
  lab: { title: "Lab reports", scope: "lab" },
  inventory: { title: "Pharmacy stock", scope: "inventory" },
  "stock-transactions": { title: "Stock transactions", scope: "inventory" },
  "stock-alerts": { title: "Stock alerts", scope: "inventory" },
  "rate-card": { title: "Rate card", scope: "rate-card" },
  directory: { title: "Staff directory", scope: "directory" },
  billing: { title: "Bills", scope: "billing" },
  bill: { title: "Bill", scope: "billing", needsId: true },
  refunds: { title: "Refunds", scope: "billing" },
  finance: { title: "Payments received", scope: "finance" },
  outstanding: { title: "Outstanding dues", scope: "finance" },
  "cash-counter": { title: "Cash counter", scope: "finance" },
  expenses: { title: "Expenses", scope: "finance" },
  reports: { title: "Reports", scope: "reports" },
  services: { title: "Services", scope: "services" },
  staff: { title: "Staff accounts", scope: "staff" },
  "audit-logs": { title: "Audit log", scope: "audit-logs" },
  documents: { title: "Stored documents", scope: "documents" },
  templates: { title: "Doctor templates", scope: "clinical" },
  template: { title: "Doctor template", scope: "clinical", needsId: true },
  signature: { title: "Digital signature", scope: "clinical" },
  website: { title: "Website content", scope: "website" },
  "patient-details": { title: "Complete patient record", scope: "patients", needsId: true },
  "patient-consultations": { title: "Consultations", scope: "patients", clinical: true, needsId: true },
  "patient-prescriptions": { title: "Prescriptions", scope: "patients", clinical: true, needsId: true },
  "patient-reports": { title: "Lab reports", scope: "patients", needsId: true },
  "patient-documents": { title: "Documents", scope: "patients", needsId: true },
  "patient-records": { title: "Referrals and certificates", scope: "patients", clinical: true, needsId: true },
  "patient-billing": { title: "Billing history", scope: "patients", needsId: true },
  "patient-family": { title: "Family and insurance", scope: "patients", needsId: true },
  "patient-medical": { title: "Medical history", scope: "patients", clinical: true, needsId: true },
  consultation: { title: "Consultation", scope: "patients", clinical: true, needsId: true },
} satisfies Record<string, SectionMeta>

export type SectionKey = keyof typeof SECTIONS

export const isSection = (k: string): k is SectionKey => Object.prototype.hasOwnProperty.call(SECTIONS, k)

export function canUseSection(user: { role: string; permissions?: string[] | null }, key: SectionKey) {
  const s: SectionMeta = SECTIONS[key]
  if (s.clinical && user.role !== "ADMIN" && user.role !== "DOCTOR") return false
  return canAccess(user, s.scope)
}

/** Which section a URL shows. Patient profiles are handled per tab, so they return null. */
export function sectionForPath(path: string): { section: SectionKey; id?: string } | null {
  const exact: Record<string, SectionKey> = {
    "/dashboard": "dashboard",
    "/patients": "patients",
    "/appointments": "appointments",
    "/appointments/availability": "availability",
    "/calendar": "calendar",
    "/queue": "queue",
    "/waiting-list": "waiting-list",
    "/follow-ups": "follow-ups",
    "/communications": "communications",
    "/lab": "lab",
    "/inventory": "inventory",
    "/inventory/transactions": "stock-transactions",
    "/inventory/alerts": "stock-alerts",
    "/rate-card": "rate-card",
    "/directory": "directory",
    "/billing": "billing",
    "/billing/refunds": "refunds",
    "/finance/dashboard": "finance",
    "/finance/outstanding": "outstanding",
    "/finance/cash-counter": "cash-counter",
    "/finance/expenses": "expenses",
    "/finance/reports": "reports",
    "/reports": "reports",
    "/services": "services",
    "/staff": "staff",
    "/audit-logs": "audit-logs",
    "/documents": "documents",
    "/templates": "templates",
    "/settings/signature": "signature",
    "/website/content": "website",
    "/website/reviews": "website",
    "/website/faqs": "website",
  }
  if (exact[path]) return { section: exact[path] }
  const consultation = path.match(/^\/patients\/[^/]+\/encounters\/(?!new$)([^/]+)$/)
  if (consultation) return { section: "consultation", id: consultation[1] }
  const bill = path.match(/^\/billing\/(?!new$|refunds$|payments)([^/]+)$/)
  if (bill) return { section: "bill", id: bill[1] }
  return null
}
