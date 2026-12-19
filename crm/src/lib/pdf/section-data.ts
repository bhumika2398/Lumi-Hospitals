import "server-only"
import { format } from "date-fns"
import { prisma } from "@/lib/prisma"
import { inr, type ListBlock, type ListData, type PatientInfo } from "@/lib/pdf/documents"
import { patientInfo, doctorsSeen, withConsultant } from "@/lib/pdf/build"
import { SECTIONS, canUseSection, type SectionKey } from "@/lib/sections"

const day = (d: Date | null | undefined) => (d ? format(d, "dd MMM yyyy") : "-")
const dayTime = (d: Date | null | undefined) => (d ? format(d, "dd MMM, hh:mm a") : "-")
const full = (p: { firstName: string; lastName: string | null }) => [p.firstName, p.lastName].filter(Boolean).join(" ")
const nice = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ")
const TAKE = 500

/** table("Name:30|Phone:20|Amount:12>", rows) — ">" right-aligns a column */
function table(spec: string, rows: string[][], heading?: string): ListBlock {
  const columns = spec.split("|").map((c) => {
    const [header, w] = c.split(":")
    return { header, w: parseInt(w), align: w.endsWith(">") ? ("right" as const) : undefined }
  })
  return { heading, columns, rows }
}

async function patientBills(where: object) {
  const bills = await prisma.bill.findMany({ where, include: { patient: true }, orderBy: { issuedAt: "desc" }, take: TAKE })
  return table(
    "Bill no:20|Date:15|Patient:25|Status:15|Net:12>|Due:13>",
    bills.map((b) => [b.billNumber, day(b.issuedAt), full(b.patient), nice(b.status), inr(Number(b.netAmount)), inr(Number(b.balanceDue))]),
  )
}

async function appointments(where: object) {
  const rows = await prisma.appointment.findMany({ where, include: { patient: true, doctor: true }, orderBy: { scheduledAt: "desc" }, take: TAKE })
  return table(
    "When:20|Token:8|Patient:24|UHID:20|Doctor:20|Status:15",
    rows.map((a) => [dayTime(a.scheduledAt), a.tokenNumber ? String(a.tokenNumber) : "-", full(a.patient), a.patient.uhid, a.doctor.name, nice(a.status)]),
  )
}

async function blocksFor(key: SectionKey, id: string): Promise<{ title?: string; patient?: PatientInfo; blocks: ListBlock[] } | null> {
  switch (key) {
    case "dashboard": {
      const start = new Date(new Date().setHours(0, 0, 0, 0))
      const end = new Date(new Date().setHours(23, 59, 59, 999))
      const [patients, paid] = await Promise.all([
        prisma.patient.count(),
        prisma.payment.aggregate({ where: { status: "SUCCESS", paidAt: { gte: start, lte: end } }, _sum: { amount: true } }),
      ])
      return {
        blocks: [
          { pairs: [["Registered patients", String(patients)], ["Collected today", inr(Number(paid._sum.amount ?? 0))]] },
          { ...(await appointments({ scheduledAt: { gte: start, lte: end } })), heading: "Today's appointments" },
        ],
      }
    }
    case "patients": {
      const rows = await prisma.patient.findMany({ orderBy: { createdAt: "desc" }, take: TAKE })
      return { blocks: [table("UHID:20|Name:26|Sex:10|Phone:16|City:16|Registered:15", rows.map((p) => [p.uhid, full(p), p.gender ? nice(p.gender) : "-", p.phone, p.city ?? "-", day(p.createdAt)]))] }
    }
    case "appointments":
    case "calendar":
      return { blocks: [await appointments({})] }
    case "queue": {
      const start = new Date(new Date().setHours(0, 0, 0, 0))
      const end = new Date(new Date().setHours(23, 59, 59, 999))
      return { blocks: [await appointments({ scheduledAt: { gte: start, lte: end } })] }
    }
    case "availability": {
      const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
      const docs = await prisma.user.findMany({ where: { role: "DOCTOR", active: true }, include: { doctorAvailabilities: { where: { isActive: true }, orderBy: { dayOfWeek: "asc" } } }, orderBy: { name: "asc" } })
      return { blocks: [table("Doctor:28|Speciality:30|OPD timings:42", docs.map((d) => [d.name, d.specialization ?? "-", d.doctorAvailabilities.map((a) => `${days[a.dayOfWeek]} ${a.startTime}-${a.endTime}`).join(", ") || "Not set"]))] }
    }
    case "waiting-list": {
      const rows = await prisma.waitingListEntry.findMany({ include: { patient: true, doctor: true }, orderBy: { createdAt: "desc" }, take: TAKE })
      return { blocks: [table("Patient:24|Phone:16|Doctor:20|Requested:15|Reason:28|Status:12", rows.map((r) => [full(r.patient), r.patient.phone, r.doctor?.name ?? "Any", day(r.requestedDate), r.reason ?? "-", nice(r.status)]))] }
    }
    case "follow-ups": {
      const rows = await prisma.followUp.findMany({ include: { patient: true }, orderBy: { dueDate: "asc" }, take: TAKE })
      return { blocks: [table("Due:15|Patient:25|Phone:16|Reason:34|Status:12", rows.map((r) => [day(r.dueDate), full(r.patient), r.patient.phone, r.reason, nice(r.status)]))] }
    }
    case "communications": {
      const rows = await prisma.message.findMany({ include: { patient: true }, orderBy: { sentAt: "desc" }, take: TAKE })
      return { blocks: [table("Sent:17|Patient:22|Channel:12|Message:40|Status:11", rows.map((r) => [dayTime(r.sentAt), full(r.patient), nice(r.channel), r.body, nice(r.status)]))] }
    }
    case "lab": {
      const rows = await prisma.clinicalReport.findMany({ where: { type: "LAB" }, include: { patient: true, doctor: true }, orderBy: { reportDate: "desc" }, take: TAKE })
      return { blocks: [table("Lab no:14|Date:14|Patient:20|UHID:19|Test:18|Doctor:15", rows.map((r) => [r.labNo ?? "-", day(r.reportDate), full(r.patient), r.patient.uhid, r.title, r.doctor?.name ?? "Self"]))] }
    }
    case "inventory": {
      const rows = await prisma.inventoryItem.findMany({ where: { active: true }, orderBy: { name: "asc" } })
      return { blocks: [table("Item:36|Category:18|Unit:12|Stock:10>|Rate:14>", rows.map((r) => [r.name, r.category, r.unit, String(r.currentStock), r.unitPrice ? inr(Number(r.unitPrice)) : "-"]))] }
    }
    case "stock-transactions": {
      const rows = await prisma.inventoryTransaction.findMany({ include: { item: true, performedBy: true }, orderBy: { timestamp: "desc" }, take: TAKE })
      return { blocks: [table("When:18|Item:30|Type:14|Qty:8>|Balance:10>|By:20", rows.map((r) => [dayTime(r.timestamp), r.item.name, nice(r.type), String(r.quantity), String(r.newStock), r.performedBy.name]))] }
    }
    case "stock-alerts": {
      const rows = await prisma.inventoryAlert.findMany({ where: { status: { not: "RESOLVED" } }, include: { item: true }, orderBy: { createdAt: "desc" } })
      return { blocks: [table("Item:40|Stock:12>|Threshold:14>|Severity:16|Raised:18", rows.map((r) => [r.item.name, String(r.currentQuantity), String(r.thresholdQuantity), nice(r.severity), day(r.createdAt)]))] }
    }
    case "rate-card": {
      const rows = await prisma.rateItem.findMany({ where: { active: true }, orderBy: [{ category: "asc" }, { group: "asc" }, { name: "asc" }] })
      const cats = [...new Set(rows.map((r) => r.category))]
      return { blocks: cats.map((c) => table("Item:52|Note:30|Rate:18>", rows.filter((r) => r.category === c).map((r) => [r.name, r.note ?? "", inr(Number(r.price))]), nice(c))) }
    }
    case "directory": {
      const rows = await prisma.staffMember.findMany({ orderBy: [{ department: "asc" }, { createdAt: "asc" }] })
      const deps = [...new Set(rows.map((r) => r.department))]
      return { blocks: deps.map((d) => table("Name:34|Designation:36|Contact:30", rows.filter((r) => r.department === d).map((r) => [r.name, r.designation ?? "-", [r.phone, r.altPhone].filter(Boolean).join(" / ")]), d)) }
    }
    case "billing":
      return { blocks: [await patientBills({})] }
    case "bill": {
      const b = await prisma.bill.findUnique({ where: { id }, include: { patient: true, items: true } })
      if (!b) return null
      return {
        title: `Bill ${b.billNumber}`,
        patient: await withConsultant(b.patient),
        blocks: [
          { pairs: [["Doctor", (await doctorsSeen(b.patientId))[0]]] },
          table("Description:50|Qty:10>|Rate:20>|Amount:20>", b.items.map((i) => [i.description, String(i.quantity), inr(Number(i.unitPrice)), inr(Number(i.amount))])),
          { pairs: [["Net amount", inr(Number(b.netAmount))], ["Paid", inr(Number(b.amountPaid))], ["Balance due", inr(Number(b.balanceDue))]] },
        ],
      }
    }
    case "refunds": {
      const rows = await prisma.refund.findMany({ include: { patient: true, bill: true }, orderBy: { requestedAt: "desc" }, take: TAKE })
      return { blocks: [table("Requested:15|Patient:24|Bill:18|Reason:28|Amount:14>|Status:13", rows.map((r) => [day(r.requestedAt), full(r.patient), r.bill?.billNumber ?? "-", r.reason, inr(Number(r.amount)), nice(r.status)]))] }
    }
    case "finance":
    case "reports": {
      const rows = await prisma.payment.findMany({ where: { status: "SUCCESS" }, include: { patient: true, bill: true }, orderBy: { paidAt: "desc" }, take: TAKE })
      const total = rows.reduce((s, r) => s + Number(r.amount), 0)
      return { title: "Payments received", blocks: [table("Receipt:20|Date:16|Patient:26|Method:12|Bill:20|Amount:14>", rows.map((r) => [r.receiptNumber, day(r.paidAt), full(r.patient), nice(r.method), r.bill?.billNumber ?? "-", inr(Number(r.amount))])), { pairs: [["Total", inr(total)]] }] }
    }
    case "outstanding":
      return { blocks: [await patientBills({ status: { in: ["PENDING", "PARTIALLY_PAID"] } })] }
    case "cash-counter": {
      const rows = await prisma.cashSession.findMany({ include: { openedBy: true }, orderBy: { openedAt: "desc" }, take: 60 })
      return { blocks: [table("Opened:18|By:22|Opening:15>|Expected:15>|Closing:15>|Status:12", rows.map((r) => [dayTime(r.openedAt), r.openedBy.name, inr(Number(r.openingBalance)), r.expectedClosing ? inr(Number(r.expectedClosing)) : "-", r.closingBalance ? inr(Number(r.closingBalance)) : "-", nice(r.status)]))] }
    }
    case "expenses": {
      const rows = await prisma.expense.findMany({ orderBy: { expenseDate: "desc" }, take: TAKE })
      return { blocks: [table("Date:15|Category:15|Description:35|Paid to:20|Amount:15>", rows.map((r) => [day(r.expenseDate), nice(r.category), r.description, r.paidTo ?? "-", inr(Number(r.amount))]))] }
    }
    case "services": {
      const rows = await prisma.service.findMany({ where: { active: true }, orderBy: { displayOrder: "asc" } })
      return { blocks: [table("Service:60|Minutes:15>|Price:25>", rows.map((r) => [r.name, String(r.durationMinutes), r.price ? inr(Number(r.price)) : "-"]))] }
    }
    case "staff": {
      const rows = await prisma.user.findMany({ where: { active: true }, orderBy: [{ role: "asc" }, { name: "asc" }] })
      return { blocks: [table("Name:28|Role:15|Email:35|Phone:20", rows.map((r) => [r.name, nice(r.role), r.email, r.phone ?? "-"]))] }
    }
    case "audit-logs": {
      const rows = await prisma.auditLog.findMany({ orderBy: { timestamp: "desc" }, take: 200 })
      return { blocks: [table("When:18|User:22|Action:25|Record:25", rows.map((r) => [dayTime(r.timestamp), r.userName ?? "-", r.action, r.entityType]))] }
    }
    case "documents": {
      const rows = await prisma.storedPdf.findMany({ select: { title: true, kind: true, updatedAt: true, patient: true }, orderBy: { updatedAt: "desc" }, take: TAKE })
      return { blocks: [table("Saved:18|Type:15|Title:40|Patient:27", rows.map((r) => [day(r.updatedAt), nice(r.kind), r.title, full(r.patient)]))] }
    }
    case "templates": {
      const rows = await prisma.doctorTemplate.findMany({ where: { type: "CONSULTATION" }, include: { doctor: true }, orderBy: { name: "asc" } })
      return { blocks: [table("Template:30|Doctor:25|Present complaints:45", rows.map((r) => [r.name, r.doctor.name, r.presentComplaints ?? "-"]))] }
    }
    case "template": {
      const t = await prisma.doctorTemplate.findUnique({ where: { id }, include: { doctor: true } })
      if (!t) return null
      const parts: Array<[string, string | null]> = [["Present complaints", t.presentComplaints], ["History of present illness", t.historyOfPresentIllness], ["Family history", t.familyHistory], ["General advice", t.generalAdvice]]
      return { title: t.name, blocks: [...parts.flatMap(([heading, text]) => (text ? [{ heading, text }] : [])), { text: `\nDr. ${t.doctor.name.replace(/^Dr\.?\s*/i, "")}` }] }
    }
    case "website": {
      const [s, faqs] = await Promise.all([prisma.clinicSettings.findUnique({ where: { id: "clinic" } }), prisma.fAQ.findMany({ orderBy: { displayOrder: "asc" } })])
      return { blocks: [{ pairs: [["Name", s?.name], ["Address", s?.addressLine], ["Phone", s?.phone], ["Email", s?.email]] }, table("Question:40|Answer:60", faqs.map((f) => [f.question, f.answer]), "FAQs")] }
    }
    case "signature":
      return { blocks: [{ text: "Digital signatures are applied automatically to prescriptions, certificates, reports and consultation sheets." }] }
    case "consultation": {
      const e = await prisma.encounter.findUnique({ where: { id }, include: { patient: true, doctor: true, vitals: true, diagnoses: true, clinicalNote: true, prescriptions: { include: { items: true } } } })
      if (!e) return null
      const v = e.vitals[0]
      const n = e.clinicalNote
      const notes: Array<[string, string | null | undefined]> = [["Subjective", n?.subjective], ["Objective", n?.objective], ["Assessment", n?.assessment], ["Plan", n?.plan]]
      return {
        patient: patientInfo(e.patient),
        blocks: [
          { pairs: [["Doctor", e.doctor.name], ["Date", day(e.encounterDate)], ["Complaints", e.chiefComplaints.join(", ")], ["Diagnosis", e.diagnoses.map((d) => d.description).join(", ")], ["BP", v?.bpSystolic ? `${v.bpSystolic}/${v.bpDiastolic}` : null], ["Pulse", v?.pulseBpm ? String(v.pulseBpm) : null], ["SpO2", v?.spo2 ? `${v.spo2}%` : null]] },
          ...notes.flatMap(([heading, text]) => (text ? [{ heading: heading, text }] : [])),
          table("Medicine:34|Dose:16|Frequency:18|Duration:14|Instructions:18", e.prescriptions.flatMap((p) => p.items.map((i) => [i.medicineName, i.dosage ?? "-", i.frequency ?? "-", i.duration ?? "-", i.instructions ?? "-"])), "Prescription"),
        ],
      }
    }
    default:
      return patientBlocks(key, id)
  }
}

async function patientBlocks(key: SectionKey, id: string) {
  const p = await prisma.patient.findUnique({
    where: { id },
    include: {
      familyMembers: true,
      insurances: true,
      emergencyContacts: true,
      allergies: true,
      chronicDiseases: true,
      currentMedications: true,
      medicalHistory: true,
      surgicalHistory: true,
      familyHistory: true,
    },
  })
  if (!p) return null
  const patient = patientInfo(p)
  const where = { patientId: id }
  switch (key) {
    case "patient-details":
      return { patient, blocks: [{ pairs: [["Date of birth", day(p.dob)], ["Blood group", p.bloodGroup?.replace("_POS", "+").replace("_NEG", "-")], ["Phone", p.phone], ["Alternate phone", p.alternatePhone], ["Email", p.email], ["Occupation", p.occupation], ["Address", [p.addressLine1, p.addressLine2, p.city, p.state, p.postalCode].filter(Boolean).join(", ")], ["Allergies", p.allergies.map((a) => a.allergen).join(", ")], ["Chronic conditions", p.chronicDiseases.map((c) => c.name).join(", ")], ["Registered", day(p.createdAt)]] } as ListBlock] }
    case "patient-consultations": {
      const [enc, sheets] = await Promise.all([
        prisma.encounter.findMany({ where, include: { doctor: true, diagnoses: true, vitals: true, clinicalNote: true, prescriptions: { include: { items: true } } }, orderBy: { encounterDate: "desc" } }),
        prisma.clinicalSheet.findMany({ where, include: { doctor: true }, orderBy: { createdAt: "desc" } }),
      ])
      const text = (heading: string, value: string | null | undefined): ListBlock[] => (value ? [{ heading, text: value }] : [])
      const visits = enc.flatMap((e): ListBlock[] => {
        const v = e.vitals[0]
        const n = e.clinicalNote
        const meds = e.prescriptions.flatMap((r) => r.items)
        return [
          {
            heading: `Consultation on ${day(e.encounterDate)}`,
            pairs: [["Doctor", e.doctor.name], ["Complaints", e.chiefComplaints.join(", ")], ["Diagnosis", e.diagnoses.map((d) => d.description).join(", ")], ["BP", v?.bpSystolic ? `${v.bpSystolic}/${v.bpDiastolic}` : null], ["Pulse", v?.pulseBpm ? String(v.pulseBpm) : null], ["SpO2", v?.spo2 ? `${v.spo2}%` : null]],
          },
          ...text("Subjective", n?.subjective),
          ...text("Objective", n?.objective),
          ...text("Assessment", n?.assessment),
          ...text("Plan", n?.plan),
          ...(meds.length ? [table("Medicine:34|Dose:16|Frequency:18|Duration:14|Instructions:18", meds.map((i) => [i.medicineName, i.dosage ?? "-", i.frequency ?? "-", i.duration ?? "-", i.instructions ?? "-"]), "Medicines")] : []),
        ]
      })
      const notes = sheets.flatMap((s): ListBlock[] => [
        { heading: `Consultation sheet on ${day(s.createdAt)}`, pairs: [["Doctor", s.doctor.name]] },
        ...text("Present complaints", s.presentComplaints),
        ...text("History of present illness", s.historyOfPresentIllness),
        ...text("Family history", s.familyHistory),
        ...text("General advice", s.generalAdvice),
      ])
      return { patient, blocks: [...visits, ...notes] }
    }
    case "patient-prescriptions": {
      const rx = await prisma.prescription.findMany({ where, include: { doctor: true, items: true }, orderBy: { issuedAt: "desc" } })
      return { patient, blocks: rx.map((r) => table("Medicine:34|Dose:16|Frequency:18|Duration:14|Instructions:18", r.items.map((i) => [i.medicineName, i.dosage ?? "-", i.frequency ?? "-", i.duration ?? "-", i.instructions ?? "-"]), `${day(r.issuedAt)} - Dr. ${r.doctor.name}`)) }
    }
    case "patient-reports": {
      const reps = await prisma.clinicalReport.findMany({ where, include: { labResults: true, doctor: true, labTest: true }, orderBy: { reportDate: "desc" } })
      const blocks = reps.flatMap((r): ListBlock[] => [
        { heading: `${r.title} - ${day(r.reportDate)}${r.labTest && !["SIGNED", "DISPATCHED"].includes(r.labTest.stage) ? " - PRELIMINARY, NOT SIGNED" : ""}`, pairs: [["Doctor", r.doctor?.name ?? "Self"], ["Lab no.", r.labNo]] },
        ...(r.labResults.length ? [table("Test:40|Result:20|Unit:18|Reference:22", r.labResults.map((l) => [l.testName, l.value, l.unit ?? "", l.referenceRange ?? ""]))] : []),
        ...(r.findings ? [{ heading: "Findings", text: r.findings }] : []),
        ...(r.impression ? [{ heading: "Impression", text: r.impression }] : []),
      ])
      return { patient, blocks }
    }
    case "patient-documents": {
      const docs = await prisma.document.findMany({ where, orderBy: { uploadedAt: "desc" } })
      return { patient, blocks: [table("Added:20|Title:55|Category:25", docs.map((d) => [day(d.uploadedAt), d.title, nice(d.category)]))] }
    }
    case "patient-records": {
      const [refs, certs] = await Promise.all([prisma.referralNote.findMany({ where, include: { fromDoctor: true } }), prisma.certificate.findMany({ where, include: { doctor: true } })])
      return { patient, blocks: [table("Date:15|From:22|Referred to:22|Reason:41", refs.map((r) => [day(r.createdAt), r.fromDoctor.name, r.toDoctor, r.reason]), "Referrals"), table("Date:15|Doctor:22|Title:38|Type:25", certs.map((c) => [day(c.createdAt), c.doctor.name, c.title, nice(c.type)]), "Certificates")] }
    }
    case "patient-billing":
      return { patient, blocks: [await patientBills(where)] }
    case "patient-family":
      return { patient, blocks: [table("Name:40|Relation:30|Phone:30", p.familyMembers.map((f) => [f.name, f.relation, f.phone ?? "-"]), "Family"), table("Provider:40|Policy:35|Valid to:25", p.insurances.map((i) => [i.provider, i.policyNumber, day(i.validTo)]), "Insurance"), table("Name:40|Relation:30|Phone:30", p.emergencyContacts.map((c) => [c.name, c.relation, c.phone]), "Emergency contacts")] }
    case "patient-medical":
      return { patient, blocks: [table("Allergen:40|Reaction:40|Severity:20", p.allergies.map((a) => [a.allergen, a.reaction ?? "-", nice(a.severity)]), "Allergies"), table("Condition:60|Status:40", p.chronicDiseases.map((c) => [c.name, nice(c.status)]), "Chronic conditions"), table("Medicine:40|Dose:30|Frequency:30", p.currentMedications.map((m) => [m.medicineName, m.dosage ?? "-", m.frequency ?? "-"]), "Current medication"), table("History:70|Date:30", p.medicalHistory.map((h) => [h.description, day(h.occurredOn)]), "Past history"), table("Procedure:70|Date:30", p.surgicalHistory.map((h) => [h.procedure, day(h.surgeryDate)]), "Surgical history"), table("Relation:30|Condition:70", p.familyHistory.map((h) => [h.relation, h.condition]), "Family history")] }
    default:
      return null
  }
}

/** Every tab of a patient's file, in the order they print. */
const RECORD_PARTS: Array<[SectionKey, string]> = [
  ["patient-medical", "Medical history"],
  ["patient-consultations", "Consultations"],
  ["patient-prescriptions", "Prescriptions"],
  ["patient-reports", "Blood tests and reports"],
  ["patient-records", "Referrals and certificates"],
  ["patient-documents", "Documents"],
  ["patient-billing", "Billing"],
  ["patient-family", "Family and insurance"],
]

type Viewer = { role: string; permissions?: string[] | null }

/** Parts the viewer is not allowed to open on screen are left out of their printout too. */
async function completeRecord(id: string, viewer: Viewer): Promise<ListBlock[]> {
  const blocks: ListBlock[] = []
  for (const [key, label] of RECORD_PARTS) {
    if (!canUseSection(viewer, key)) continue
    const part = await patientBlocks(key, id) ?? await blocksFor(key, id)
    const content = part?.blocks ?? []
    blocks.push({ banner: label }, ...(content.length ? content : [{ text: "Nothing recorded." }]))
  }
  const files = await prisma.attachment.findMany({
    where: { entityId: id, section: { in: RECORD_PARTS.map(([k]) => k).concat("patient-details").filter((k) => canUseSection(viewer, k)) } },
    select: { fileName: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  })
  if (files.length) blocks.push(table("Added:25|File name:75", files.map((f) => [day(f.createdAt), f.fileName]), "Uploaded files"))
  blocks.push({ banner: "Appointments" }, await appointments({ patientId: id }))
  return blocks
}

export async function sectionData(key: SectionKey, id: string, viewer: Viewer): Promise<ListData | null> {
  const out = await blocksFor(key, id)
  if (out && key === "patient-details") out.blocks.push(...(await completeRecord(id, viewer)))
  if (out && key.startsWith("patient-")) {
    const doctors = await doctorsSeen(id)
    if (doctors.length) out.blocks.unshift({ pairs: [["Consulting doctor", doctors.join(", ")]] })
  }
  return out && { ...out, title: out.title ?? SECTIONS[key].title }
}
