// One or two clearly-labelled sample records in every section.
//   npm run db:seed:demo
// Run `npm run db:seed` and `npm run db:seed:lumi` first. Refuses a non-local database unless LUMI_ALLOW_DEMO=1.
// Remove everything again with db:reset-data.
import "dotenv/config"
import { PrismaClient } from "../src/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"
import { generateAppointmentCode, generateBillNumber, generateLabNumber, generateReceiptNumber, generateUHID } from "../src/lib/sequence"
import { panelByKey, refFor, flagFor, type SampleGroup } from "../src/lib/lab/templates"

const host = new URL(process.env.DATABASE_URL || "postgresql://unset").hostname
if (!["127.0.0.1", "localhost"].includes(host) && process.env.LUMI_ALLOW_DEMO !== "1") {
  console.error(`Refusing to add demo data to "${host}". Set LUMI_ALLOW_DEMO=1 if you are sure.`)
  process.exit(1)
}
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })

/** today + `days`, at the given hour (server local time) */
const at = (days: number, hour: number) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  d.setHours(hour, 0, 0, 0)
  return d
}
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

async function labReport(patientId: string, doctorId: string, key: string, group: SampleGroup, values: Record<string, string>) {
  const panel = panelByKey(key)!
  await prisma.clinicalReport.create({
    data: {
      patientId, doctorId, type: "LAB", title: panel.title, modality: key, sampleGroup: group, status: "COMPLETED",
      labNo: await generateLabNumber(prisma),
      labResults: {
        create: panel.rows.filter((r) => values[r.name]).map((r) => {
          const ref = refFor(r, group)
          return { testName: r.name, value: values[r.name], unit: r.unit, referenceRange: ref || null, flag: flagFor(values[r.name], ref) }
        }),
      },
    },
  })
}

async function main() {
  if (await prisma.patient.findFirst({ where: { phone: "9845012876" } })) {
    console.log("Sample records already exist.")
    return
  }
  const admin = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN", active: true } })
  const doctor = await prisma.user.findFirstOrThrow({ where: { slug: "lumi-shreedhar" } })
  const surgeon = await prisma.user.findFirstOrThrow({ where: { slug: "lumi-zameer-ud-din" } })
  const service = await prisma.service.findFirst({ where: { active: true }, orderBy: { displayOrder: "asc" } })

  const people = [
    { firstName: "Ravi", lastName: "Kumar", email: "ravi.kumar@lumihospital.in", gender: "MALE" as const, dob: new Date(1985, 3, 12), phone: "9845012876", bloodGroup: "B_POS" as const },
    { firstName: "Fathima", lastName: "Begum", email: "fathima.begum@lumihospital.in", gender: "FEMALE" as const, dob: new Date(1992, 8, 3), phone: "9916043258", bloodGroup: "O_POS" as const },
  ]
  const [ravi, fathima] = await Promise.all(
    [0, 1].map(async (i) =>
      prisma.patient.create({
        data: { ...people[i], uhid: await generateUHID(prisma), city: "Bengaluru", state: "Karnataka", registeredById: admin.id },
      }),
    ),
  )
  await prisma.allergy.create({ data: { patientId: ravi.id, allergen: "Penicillin", reaction: "Rash" } })

  const appt = async (patientId: string, doctorId: string, when: Date, status: "ARRIVED" | "CONFIRMED", token: number) =>
    prisma.appointment.create({
      data: { appointmentCode: await generateAppointmentCode(prisma), patientId, doctorId, serviceId: service?.id, scheduledAt: when, status, tokenNumber: token, tokenDate: ymd(when), reason: "Consultation", checkedInAt: status === "ARRIVED" ? new Date() : null, createdById: admin.id },
    })
  await appt(ravi.id, doctor.id, at(0, 11), "ARRIVED", 1)
  await appt(fathima.id, surgeon.id, at(1, 12), "CONFIRMED", 1)

  await prisma.encounter.create({
    data: {
      patientId: ravi.id, doctorId: doctor.id, chiefComplaints: ["Fever", "Body ache"],
      vitals: { create: { patientId: ravi.id, temperatureC: 38.1, pulseBpm: 92, bpSystolic: 124, bpDiastolic: 80, spo2: 98 } },
      diagnoses: { create: { patientId: ravi.id, description: "Viral fever" } },
      clinicalNote: { create: { patientId: ravi.id, doctorId: doctor.id, subjective: "Fever for 3 days.", assessment: "Viral fever.", plan: "Fluids and paracetamol." } },
    },
  })
  await prisma.prescription.create({
    data: { patientId: ravi.id, doctorId: doctor.id, diagnosis: "Viral fever", notes: "Review after 3 days.", items: { create: [{ medicineName: "Paracetamol 650mg", dosage: "1 tablet", frequency: "1-0-1", duration: "3 days", instructions: "After food" }] } },
  })
  const sheet = {
    presentComplaints: "Fever and body ache for 3 days.",
    historyOfPresentIllness: "Gradual onset, evening rise of temperature, no cough or breathlessness.",
    familyHistory: "Diabetes mellitus",
    generalAdvice: "Drink plenty of fluids\nTake adequate rest\nReview after 1 week",
  }
  await prisma.clinicalSheet.create({ data: { patientId: ravi.id, doctorId: doctor.id, ...sheet } })
  await prisma.doctorTemplate.create({ data: { doctorId: doctor.id, type: "CONSULTATION", name: "Fever", ...sheet } })

  await labReport(ravi.id, doctor.id, "cbc", "MALE", { "Hemoglobin (Hb)": "14.2", "WBC Count / TC (Total Count)": "12400", Neutrophils: "68", Lymphocytes: "26", Eosinophils: "3", Monocytes: "3", "Platelet Count": "2.4" })
  await labReport(fathima.id, surgeon.id, "rft", "FEMALE", { "Blood Urea": "28", Creatinine: "0.9", "Uric Acid": "4.8" })
  await prisma.clinicalReport.create({ data: { patientId: fathima.id, doctorId: surgeon.id, type: "RADIOLOGY", title: "Chest X-Ray", modality: "X-RAY", findings: "Lung fields clear.", impression: "Normal study.", status: "COMPLETED" } })
  await prisma.certificate.create({ data: { patientId: ravi.id, doctorId: doctor.id, type: "SICK_LEAVE", title: "Sick leave certificate", content: "Advised rest for 3 days." } })
  await prisma.referralNote.create({ data: { patientId: fathima.id, fromDoctorId: surgeon.id, toDoctor: "Dr. Suma Venu Gopal", toSpecialty: "Gynaecology", reason: "Opinion requested." } })

  const session = await prisma.cashSession.create({ data: { openedById: admin.id, openingBalance: 2000, notes: "Morning counter" } })
  const bill = async (patientId: string, description: string, amount: number, paid: boolean) =>
    prisma.bill.create({
      data: { billNumber: await generateBillNumber(prisma), patientId, totalAmount: amount, netAmount: amount, amountPaid: paid ? amount : 0, balanceDue: paid ? 0 : amount, status: paid ? "PAID" : "PENDING", items: { create: [{ description, quantity: 1, unitPrice: amount, amount }] } },
    })
  const paidBill = await bill(ravi.id, "CBC", 350, true)
  await bill(fathima.id, "RFT", 650, false)
  const payment = await prisma.payment.create({ data: { receiptNumber: await generateReceiptNumber(prisma), patientId: ravi.id, billId: paidBill.id, amount: 350, method: "CASH", cashSessionId: session.id, receivedById: admin.id } })
  await prisma.refund.create({ data: { patientId: ravi.id, billId: paidBill.id, paymentId: payment.id, amount: 100, reason: "Test cancelled by patient", method: "CASH" } })
  await prisma.expense.create({ data: { category: "SUPPLIES", description: "Printer paper", amount: 450, method: "CASH", recordedById: admin.id } })

  await prisma.waitingListEntry.create({ data: { patientId: fathima.id, doctorId: doctor.id, requestedDate: at(2, 10), reason: "Wants an earlier slot" } })
  await prisma.followUp.create({ data: { patientId: ravi.id, assignedToId: admin.id, dueDate: at(3, 10), reason: "Fever review" } })
  await prisma.message.create({ data: { patientId: ravi.id, channel: "CALL", body: "Reminded about the follow-up visit.", sentById: admin.id } })

  for (const [name, qty] of [["PAN 40mg", 50], ["IV Fluid NS", 30]] as const) {
    const item = await prisma.inventoryItem.findFirst({ where: { name } })
    if (!item) continue
    await prisma.inventoryItem.update({ where: { id: item.id }, data: { currentStock: qty, referenceStock: qty } })
    await prisma.inventoryTransaction.create({ data: { itemId: item.id, type: "STOCK_IN", quantity: qty, previousStock: 0, newStock: qty, reason: "Opening stock", performedById: admin.id } })
  }
  console.log(`Starter records added: ${ravi.uhid}, ${fathima.uhid}`)
}

main().catch((e) => { console.error(e); process.exit(1) }).finally(() => prisma.$disconnect())
