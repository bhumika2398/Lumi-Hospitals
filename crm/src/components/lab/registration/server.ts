import "server-only"
import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { getDoctors } from "@/lib/auth"
import { LAB_PANELS, TEST_GROUPS } from "@/lib/lab/templates"
import { sampleTypeFor } from "@/lib/lab/workflow"
import { ageSex, fmtDate, istDay, type CatalogTest, type History, type Lists, type PatientHit, type PatientInfo, type PriceList } from "./shared"

/** Name, phone, national id, MRN, accession no (order or sample), UHID, or date of birth as DDMMYYYY. */
export function patientWhere(q: string): Prisma.PatientWhereInput {
  const has = (s: string) => ({ contains: s, mode: "insensitive" as const })
  const or: Prisma.PatientWhereInput[] = [
    { uhid: has(q) },
    { phone: has(q.replace(/^\+91\s*/, "")) },
    { labOrders: { some: { OR: [{ mrn: has(q) }, { nationalId: has(q) }, { orderNo: has(q) }] } } },
    { labOrders: { some: { tests: { some: { sampleId: has(q) } } } } },
    // every word of a name must match the first or last name
    { AND: q.split(/\s+/).map((w) => ({ OR: [{ firstName: has(w) }, { lastName: has(w) }] })) },
  ]
  const dob = /^(\d{2})(\d{2})(\d{4})$/.exec(q)
  if (dob) {
    const start = new Date(`${dob[3]}-${dob[2]}-${dob[1]}T00:00:00Z`)
    if (!Number.isNaN(start.getTime())) or.push({ dob: { gte: new Date(start.getTime() - 12 * 3_600_000), lt: new Date(start.getTime() + 12 * 3_600_000) } })
  }
  return { OR: or }
}

export async function findPatients(q: string, take = 10): Promise<PatientHit[]> {
  const rows = await prisma.patient.findMany({
    where: patientWhere(q),
    take,
    orderBy: { updatedAt: "desc" },
    include: { labOrders: { where: { mrn: { not: null } }, orderBy: { createdAt: "desc" }, take: 1, select: { mrn: true } } },
  })
  return rows.map((p) => ({ id: p.id, uhid: p.uhid, name: [p.firstName, p.lastName].filter(Boolean).join(" "), ageSex: ageSex(p.dob, p.gender), phone: p.phone, mrn: p.labOrders[0]?.mrn ?? "" }))
}

export async function patientInfo(id: string): Promise<PatientInfo | null> {
  const p = await prisma.patient.findUnique({
    where: { id },
    include: {
      labOrders: { orderBy: { createdAt: "desc" }, take: 5, include: { tests: true } },
      clinicalReports: { where: { type: "LAB" }, orderBy: { reportDate: "desc" }, take: 1, select: { reportDate: true } },
      bills: { where: { status: { in: ["PENDING", "PARTIALLY_PAID"] } }, select: { balanceDue: true } },
    },
  })
  if (!p) return null
  const last = p.labOrders[0]
  const withId = (k: "mrn" | "nationalId" | "designation") => p.labOrders.find((o) => o[k])?.[k] ?? ""
  return {
    id: p.id,
    uhid: p.uhid,
    name: [p.firstName, p.lastName].filter(Boolean).join(" "),
    gender: p.gender ?? "OTHER",
    dob: p.dob ? istDay(p.dob) : "",
    ageText: ageSex(p.dob, p.gender),
    phone: p.phone,
    email: p.email ?? "",
    designation: withId("designation"),
    patientType: last?.patientType ?? "OPD",
    // the special organisations belong to one bill, not to the patient
    organisation: last?.organisation === "Outsourced Labs" || last?.organisation === "Miscellaneous Test" ? "In-house Lab" : (last?.organisation ?? "In-house Lab"),
    referrer: last?.referrer ?? "SELF",
    consultingDoctor: last?.consultingDoctor ?? "",
    mrn: withId("mrn"),
    nationalId: withId("nationalId"),
    phoneBelongsTo: last?.phoneBelongsTo ?? "PATIENT",
    whatsapp: last?.whatsapp ?? true,
    medicalHistory: (p.labOrders.find((o) => o.medicalHistory)?.medicalHistory ?? {}) as History,
    previousReportOn: p.clinicalReports[0] ? fmtDate(p.clinicalReports[0].reportDate) : "",
    dueAmount: p.bills.reduce((s, b) => s + Number(b.balanceDue), 0),
    recentOrders: p.labOrders.map((o) => `${fmtDate(o.createdAt)}: ${o.tests.map((t) => t.name).join(", ")}`),
  }
}

const codeFor = (name: string) =>
  (name.match(/\[([^\]]+)\]|\(([^)]+)\)/)?.slice(1).find(Boolean) ??
    (name.split(/[\s/&-]+/).length > 1 ? name.split(/[\s/&-]+/).map((w) => w[0]).join("") : name.slice(0, 4))).toUpperCase().slice(0, 8)

const OUT_SUFFIX = " (Outsourced)"
const groupRank = (g: string) => (TEST_GROUPS.indexOf(g) + 1 || TEST_GROUPS.length + 1)

/** Bookable tests: the hospital's report formats plus the LAB rate card. Prices come from the rate card. */
export async function testCatalog(): Promise<CatalogTest[]> {
  const [rates, outsourced] = await Promise.all([
    prisma.rateItem.findMany({ where: { category: "LAB", active: true }, orderBy: { name: "asc" } }),
    prisma.rateItem.findMany({ where: { category: "OUTSOURCED", active: true }, orderBy: { name: "asc" } }),
  ])
  const price = new Map(rates.map((r) => [r.name.toLowerCase(), Number(r.price)]))
  const titles = new Set(LAB_PANELS.map((p) => p.title.toLowerCase()))
  return [
    ...LAB_PANELS.map((p) => ({
      name: p.title,
      code: p.key.toUpperCase(),
      panelKey: p.key,
      department: p.department,
      group: p.group ?? "Other Tests",
      sampleType: sampleTypeFor(p),
      price: price.get(p.title.toLowerCase()) ?? null,
      parameters: p.rows.map((r) => r.name),
    })),
    ...rates
      .filter((r) => !titles.has(r.name.toLowerCase()))
      .map((r) => ({ name: r.name, code: codeFor(r.name), panelKey: "custom", department: r.group?.toUpperCase() || "OTHER", group: "Other Rate Card Items", sampleType: sampleTypeFor(undefined), price: Number(r.price), parameters: [] as string[] })),
    // billed under "<name> (Outsourced)" so they never clash with the in-house test of the same name
    ...outsourced.map((r) => ({ name: `${r.name}${OUT_SUFFIX}`, code: "OUT-" + codeFor(r.name), panelKey: "custom", department: "OUTSOURCED", group: "Outsourced Tests", sampleType: sampleTypeFor(undefined), price: Number(r.price), parameters: [] as string[] })),
  ].sort((a, b) => groupRank(a.group) - groupRank(b.group))
}

export async function priceLists(): Promise<Lists> {
  const [records, doctors] = await Promise.all([
    prisma.labRecord.findMany({ where: { kind: "referrals" }, orderBy: { createdAt: "asc" } }),
    getDoctors(),
  ])
  const of = (kind: string): PriceList[] =>
    records
      .filter((r) => r.kind === kind)
      .flatMap((r) => {
        const d = (r.data ?? {}) as Record<string, unknown>
        const name = String(d.name ?? d.title ?? d.organisation ?? d.referrer ?? "").trim()
        const discount = Math.min(100, Math.max(0, parseFloat(String(d.discount ?? d.discountPercent ?? d.concession ?? 0)) || 0))
        return name && String(d.status ?? "").toLowerCase() !== "inactive" ? [{ name, discount }] : []
      })
  const unique = (list: PriceList[]) => [...new Map(list.map((l) => [l.name, l])).values()]
  return {
    organisations: [{ name: "In-house Lab", discount: 0 }, { name: "Outsourced Labs", discount: 0 }, { name: "Miscellaneous Test", discount: 0 }],
    referrals: unique([{ name: "SELF", discount: 0 }, ...of("referrals"), ...doctors.map((d) => ({ name: d.name, discount: 0 }))]),
    discounts: [5, 10, 15, 20, 25, 50, 100].map((n) => ({ name: n === 100 ? "Full waiver (100%)" : `${n}% discount`, discount: n })),
    doctors: doctors.map((d) => d.name),
  }
}

/** Preview only: the number is taken when the patient is actually saved. */
export async function nextUhidPreview() {
  const year = new Date().getFullYear()
  const c = await prisma.counter.findUnique({ where: { key: `UHID-${year}` } })
  return `LH-${year}-${String((c?.value ?? 0) + 1).padStart(6, "0")}`
}
