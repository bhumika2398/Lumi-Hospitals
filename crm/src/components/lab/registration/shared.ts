// Types and helpers shared by the registration / billing screens (client and server).
import { differenceInYears } from "date-fns"
export const IST = "Asia/Kolkata"
/** YYYY-MM-DD in India time. */
export const istDay = (d: Date = new Date()) => d.toLocaleDateString("en-CA", { timeZone: IST })
/** Value for a datetime-local input, in India time. */
export const istInput = (d: Date = new Date()) => d.toLocaleString("sv-SE", { timeZone: IST }).slice(0, 16).replace(" ", "T")
export const fmtDate = (d: Date | string) => new Date(d).toLocaleDateString("en-IN", { timeZone: IST, day: "2-digit", month: "short", year: "numeric" })
export const fmtDateTime = (d: Date | string) => new Date(d).toLocaleString("en-IN", { timeZone: IST, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
export const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`

/** From/to (YYYY-MM-DD, inclusive, India time) as a Prisma date filter; bad input falls back to the last `days` days. */
export function dayRange(from: string | undefined, to: string | undefined, days: number) {
  const ok = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null)
  const f = ok(from) ?? istDay(new Date(Date.now() - (days - 1) * 86_400_000))
  const t = ok(to) ?? istDay()
  return { from: f, to: t, filter: { gte: new Date(`${f}T00:00:00+05:30`), lte: new Date(`${t}T23:59:59.999+05:30`) } }
}

export const COLLECTION_TYPES = [
  { value: "WALKIN", label: "Walk-in" },
  { value: "HOME", label: "Home Collection" },
  { value: "B2B", label: "B2B" },
  { value: "APPOINTMENT", label: "Appointment" },
]
export const PATIENT_TYPES = ["OPD", "IP", "ICU", "OT", "Emergency", "Labour Room", "NICU"]
/** Organisation used when the patient is not sent by an outside client. */
export const IN_HOUSE = "In-house Lab"
/** tests sent to another lab, and tests outside the standard menu: billed under their own organisation */
export const OUTSOURCED_ORG = "Outsourced Labs"
export const MISC_ORG = "Miscellaneous Test"
export const ORGANISATIONS = [IN_HOUSE, OUTSOURCED_ORG, MISC_ORG]
export const selectCls = "h-8 w-full rounded-md border bg-background px-2 text-sm"

export type History = Record<string, string>
export interface CatalogTest {
  name: string
  code: string
  panelKey: string
  department: string
  group: string
  sampleType: string
  price: number | null
  parameters: string[]
}
export interface PriceList {
  name: string
  /** percentage off the list price for this organisation / referrer */
  discount: number
}
export interface Lists {
  organisations: PriceList[]
  referrals: PriceList[]
  discounts: PriceList[]
  doctors: string[]
}
/** Everything the Bill Patient screen and "Update Existing" need about one patient. */
export interface PatientInfo {
  id: string
  uhid: string
  name: string
  gender: "MALE" | "FEMALE" | "OTHER"
  dob: string // YYYY-MM-DD or ""
  ageText: string
  phone: string
  email: string
  designation: string
  patientType: string
  organisation: string
  referrer: string
  consultingDoctor: string
  mrn: string
  nationalId: string
  phoneBelongsTo: string
  whatsapp: boolean
  medicalHistory: History
  previousReportOn: string
  dueAmount: number
  recentOrders: string[]
}
export interface PatientHit {
  id: string
  uhid: string
  name: string
  ageSex: string
  phone: string
  mrn: string
}
export function ageSex(dob: Date | null, gender: string | null) {
  let age = "-"
  if (dob) {
    const days = Math.floor((Date.now() - dob.getTime()) / 86_400_000)
    age = days < 31 ? `${days} days` : days < 365 ? `${Math.floor(days / 30.44)} months` : `${differenceInYears(new Date(), dob)} years`
  }
  return `${gender?.[0] ?? "-"} - ${age}`
}
