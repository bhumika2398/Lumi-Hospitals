// Demo data for Laboratory > Inventory Management and Quality Control (local/dev use).
// Run: npx tsx --conditions=react-server prisma/seed-lab-inv-qc.ts [--reset]
import "dotenv/config"
import { prisma } from "../src/lib/prisma"
import { writeAudit } from "../src/lib/lab/audit"
import { DEFAULT_RULES, DEFAULT_WARN, evaluateWestgard, sdiOf } from "../src/lib/lab/qc"

const CENTRAL = "Central store"
const DAY = 864e5
const now = new Date()
const ago = (d: number, h = 8) => { const x = new Date(now.getTime() - d * DAY); x.setHours(h, 0, 0, 0); return x }
const ahead = (d: number) => new Date(now.getTime() + d * DAY)
let s = 20261222
const rnd = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd())

async function main() {
  if (process.argv.includes("--reset")) {
    for (const t of ["QcReview", "QcHold", "QcResult", "QcVerification", "QcTarget", "QcConfig", "QcLot", "InvAdjustment", "InvTempLog", "InvTxn", "InvBatch", "InvPurchase", "InvSupplier", "InvItem", "LabAudit"])
      await (prisma as any)[t[0].toLowerCase() + t.slice(1)].deleteMany()
  }
  if (await prisma.invItem.count()) return console.log("Inventory already has data. Use --reset to rebuild the demo data.")
  const head = (await prisma.user.findFirst({ where: { role: "LAB_HEAD", active: true } }))?.name ?? "Dr. Mubeen Ahmed M"
  const tech = (await prisma.user.findFirst({ where: { role: "LAB_TECHNICIAN", active: true } }))?.name ?? "Afreen"

  // suppliers
  const sup: Record<string, string> = {}
  for (const [n, c, p] of [["Erba Diagnostics", "Sales desk", "044 4000 1100"], ["Transasia Bio-Medicals", "Account manager", "022 6600 2200"], ["Bio-Rad Laboratories", "QC specialist", "080 4900 3300"], ["Agappe Diagnostics", "Regional rep", "0484 2700 440"]])
    sup[n] = (await prisma.invSupplier.create({ data: { name: n, contact: c, phone: p } })).id

  // item master
  type It = [string, string, string, string, string, number, number, number, string, number | null, number | null, string, string, boolean]
  const defs: It[] = [
    ["RG-HBA1C", "HbA1c Reagent Kit", "Reagent", "kits", "100 tests", 2, 4, 10, "Reagent fridge", 2, 8, "Biochemistry", "HbA1c", true],
    ["RG-GLU", "Glucose GOD-PAP Reagent", "Reagent", "kits", "4 x 50 mL", 3, 6, 12, "Reagent fridge", 2, 8, "Biochemistry", "Glucose", true],
    ["RG-CREA", "Creatinine Reagent", "Reagent", "kits", "2 x 50 mL", 2, 4, 10, "Reagent fridge", 2, 8, "Biochemistry", "Creatinine", true],
    ["RG-CHOL", "Cholesterol CHOD-PAP Reagent", "Reagent", "kits", "4 x 50 mL", 2, 4, 10, "Reagent fridge", 2, 8, "Biochemistry", "Total Cholesterol", true],
    ["HA-LYSE", "CBC Lyse and Diluent Pack", "Reagent", "packs", "20 L", 2, 4, 8, "Room storage", 15, 25, "Haematology", "Hemoglobin", true],
    ["CN-EDTA", "EDTA Vacutainer 3 mL", "Consumable", "boxes", "100 tubes", 5, 10, 30, "Room storage", 15, 25, "Sample collection", "", false],
    ["CN-STRIP", "Urine Reagent Strips", "Consumable", "bottles", "100 strips", 3, 5, 12, "Room storage", 15, 25, "Clinical pathology", "", false],
  ]
  const item: Record<string, string> = {}
  for (const d of defs)
    item[d[0]] = (await prisma.invItem.create({ data: { code: d[0], name: d[1], category: d[2], unit: d[3], packSize: d[4], minStock: d[5], reorderLevel: d[6], reorderQty: d[7], storage: d[8], tempMin: d[9], tempMax: d[10], department: d[11], mappedTests: d[12], requiresQc: d[13], manufacturer: d[0].startsWith("RG") ? "Erba" : "", nearExpiryDays: 30 } })).id

  // purchases
  const pr = async (n: number, code: string, supplier: string | null, qty: number, status: string, days: number, recv = 0, price = 0) =>
    prisma.invPurchase.create({ data: { prNumber: `PR-${String(n).padStart(5, "0")}`, poNumber: ["ORDERED", "PARTIAL", "RECEIVED"].includes(status) ? `PO-${String(n).padStart(5, "0")}` : "", itemId: item[code], supplierId: supplier ? sup[supplier] : null, quantity: qty, receivedQty: recv, status, department: "Biochemistry", justification: "Routine replenishment", requestedBy: tech, approvedBy: status === "REQUESTED" ? "" : head, unitPrice: price, createdAt: ago(days) } })
  const p1 = await pr(1, "RG-HBA1C", "Erba Diagnostics", 12, "RECEIVED", 40, 12, 5200)
  const p2 = await pr(2, "RG-GLU", "Transasia Bio-Medicals", 24, "RECEIVED", 35, 24, 1850)
  await pr(3, "RG-CREA", "Transasia Bio-Medicals", 10, "ORDERED", 6, 0, 2100)
  await pr(4, "RG-CHOL", null, 10, "REQUESTED", 2)
  await pr(5, "CN-STRIP", "Agappe Diagnostics", 12, "APPROVED", 3)
  const p6 = await pr(6, "RG-HBA1C", "Erba Diagnostics", 10, "RECEIVED", 8, 10, 5200)

  // batches: item, lot, qty, expiry, status, receivedDaysAgo, purchase, qtyOnHandAfterUse, issuedToDept
  type B = { code: string; lot: string; qty: number; exp: Date; status: string; rec: number; pur?: string; used: number; dept: string; note?: string }
  const bs: B[] = [
    { code: "RG-HBA1C", lot: "HB2409A", qty: 6, exp: ahead(19), status: "AVAILABLE", rec: 95, used: 5, dept: "Biochemistry" },
    { code: "RG-HBA1C", lot: "HB2411B", qty: 12, exp: ahead(250), status: "AVAILABLE", rec: 36, pur: p1.id, used: 7, dept: "Biochemistry" },
    { code: "RG-HBA1C", lot: "HB2612C", qty: 10, exp: ahead(300), status: "QC_PENDING", rec: 0, pur: p6.id, used: 0, dept: "Biochemistry" },
    { code: "RG-GLU", lot: "GL2410A", qty: 24, exp: ahead(190), status: "AVAILABLE", rec: 30, pur: p2.id, used: 19, dept: "Biochemistry" },
    { code: "RG-CREA", lot: "CR2408A", qty: 8, exp: ahead(9), status: "AVAILABLE", rec: 70, used: 5, dept: "Biochemistry" },
    { code: "RG-CHOL", lot: "CH2406A", qty: 8, exp: ahead(-12), status: "AVAILABLE", rec: 120, used: 5, dept: "Biochemistry" },
    { code: "RG-CHOL", lot: "CH2612B", qty: 10, exp: ahead(280), status: "QUARANTINED", rec: 2, used: 0, dept: "Biochemistry", note: "Outer carton crushed and two bottles leaking on arrival" },
    { code: "HA-LYSE", lot: "HL2411A", qty: 10, exp: ahead(160), status: "AVAILABLE", rec: 40, used: 6, dept: "Haematology" },
    { code: "CN-EDTA", lot: "ED2411A", qty: 40, exp: ahead(500), status: "AVAILABLE", rec: 30, used: 27, dept: "Sample collection" },
    { code: "CN-STRIP", lot: "US2410A", qty: 8, exp: ahead(120), status: "AVAILABLE", rec: 60, used: 5, dept: "Clinical pathology" },
  ]
  const batchId: Record<string, string> = {}
  for (const b of bs) {
    const rcv = ago(b.rec, 11)
    const ok = b.status !== "QUARANTINED"
    const row = await prisma.invBatch.create({ data: {
      itemId: item[b.code], purchaseId: b.pur ?? null, lotNo: b.lot, qtyReceived: b.qty, expiry: b.exp, status: b.status, receivedBy: tech, receivedAt: rcv,
      packagingOk: ok, quantityOk: true, labelOk: true, docsOk: true, tempOk: true, inspectNote: b.note ?? "", inspectedBy: b.rec || b.status !== "PENDING_INSPECTION" ? tech : "", inspectedAt: new Date(rcv.getTime() + 36e5),
      acceptedBy: b.status === "AVAILABLE" ? head : "", acceptedAt: b.status === "AVAILABLE" ? new Date(rcv.getTime() + 864e5) : null, openedAt: b.used ? new Date(rcv.getTime() + 2 * DAY) : null, location: CENTRAL,
    } })
    if (b.note) await prisma.invBatch.update({ where: { id: row.id }, data: { packagingOk: false } })
    batchId[b.lot] = row.id
    await prisma.invTxn.create({ data: { batchId: row.id, type: "RECEIPT", location: CENTRAL, delta: b.qty, createdBy: tech, createdAt: rcv, idempotencyKey: `receipt:${row.id}` } })
    if (b.used > 0 && b.status === "AVAILABLE") {
      const toDept = Math.min(b.qty, b.used + 2)
      await prisma.invTxn.createMany({ data: [
        { batchId: row.id, type: "ISSUE", location: CENTRAL, delta: -toDept, reference: b.dept, createdBy: tech, createdAt: new Date(rcv.getTime() + 2 * DAY) },
        { batchId: row.id, type: "TRANSFER", location: b.dept, delta: toDept, reference: CENTRAL, createdBy: tech, createdAt: new Date(rcv.getTime() + 2 * DAY) },
      ] })
      // spread consumption across the last days since opening (max 30 days) — heavier on weekdays
      const span = Math.min(b.rec - 2, 29)
      let left = b.used
      for (let k = 0; left > 0 && k < 200; k++) {
        const dayAgo = Math.floor(rnd() * Math.max(span, 1))
        await prisma.invTxn.create({ data: { batchId: row.id, type: "CONSUMPTION", location: b.dept, delta: -1, reference: `${defs.find((d) => d[0] === b.code)![12] || "Daily"} run`, createdBy: tech, createdAt: ago(dayAgo, 9 + Math.floor(rnd() * 8)) } })
        left--
      }
    }
  }
  // the expired cholesterol lot still has stock on the shelf: that is what the expiry alert shows
  await prisma.invAdjustment.create({ data: { batchId: batchId["GL2410A"], location: "Biochemistry", delta: -1, reason: "One bottle broken while mixing", requestedBy: tech, createdAt: ago(1) } })

  // temperature logs
  for (let d = 13; d >= 0; d--) for (const h of [8, 17]) {
    const dev = d === 4 && h === 17
    await prisma.invTempLog.create({ data: { storage: "Reagent fridge", temp: dev ? 9.4 : +(4.6 + gauss() * 0.7).toFixed(1), min: 2, max: 8, deviation: dev, note: dev ? "Door left open during stock check" : "", createdBy: tech, createdAt: ago(d, h) } })
    await prisma.invTempLog.create({ data: { storage: "Room storage", temp: +(23 + gauss() * 1.2).toFixed(1), min: 15, max: 25, deviation: false, createdBy: tech, createdAt: ago(d, h) } })
  }

  // ── Quality control ─────────────────────────────────────────────
  const mk = (material: string, lot: string, level: string, mfr = "Bio-Rad") => prisma.qcLot.create({ data: { material, lotNo: lot, level, manufacturer: mfr, expiry: ahead(150), openedAt: ago(25), stabilityDays: 30, storage: "2-8°C", createdBy: head } })
  const chem1 = await mk("Lyphochek Assayed Chemistry Control", "45101", "Level 1"), chem2 = await mk("Lyphochek Assayed Chemistry Control", "45102", "Level 2")
  const dia1 = await mk("Lyphochek Diabetes Control", "28301", "Level 1"), dia2 = await mk("Lyphochek Diabetes Control", "28302", "Level 2")
  const hem1 = await mk("Haematology Control", "HC771", "Level 1", "Streck"), hem2 = await mk("Haematology Control", "HC772", "Level 2", "Streck")
  type T = [typeof chem1, string, string, string, number, number]
  const targets: T[] = [
    [chem1, "Glucose", "Erba XL-200", "mg/dL", 90, 3], [chem2, "Glucose", "Erba XL-200", "mg/dL", 250, 8],
    [chem1, "Creatinine", "Erba XL-200", "mg/dL", 1.0, 0.06], [chem2, "Creatinine", "Erba XL-200", "mg/dL", 3.5, 0.18],
    [chem1, "Total Cholesterol", "Erba XL-200", "mg/dL", 120, 5], [chem2, "Total Cholesterol", "Erba XL-200", "mg/dL", 240, 10],
    [dia1, "HbA1c", "D-10 Analyser", "%", 5.4, 0.15], [dia2, "HbA1c", "D-10 Analyser", "%", 9.8, 0.3],
    [hem1, "Hemoglobin", "Mindray BC-5000", "g/dL", 9.0, 0.3], [hem2, "Hemoglobin", "Mindray BC-5000", "g/dL", 15.0, 0.45],
  ]
  const tg = await Promise.all(targets.map(([lot, analyte, instrument, unit, mean, sd]) => prisma.qcTarget.create({ data: { lotId: lot.id, analyte, instrument, unit, mean, sd, source: "Manufacturer insert" } })))
  for (const a of [...new Set(targets.map((t) => t[1]))]) await prisma.qcConfig.create({ data: { analyte: a, instrument: targets.find((t) => t[1] === a)![2], rules: DEFAULT_RULES.join(","), frequencyHours: 24, holdOnFail: true, updatedBy: head } })

  // 21 days of daily runs. Scripted events: Glucose L2 +2.4 SD two days running (2-2s) 9 days ago, repeated in control and released;
  // Creatinine one warning 3 days ago; Haemoglobin drifts high for four runs (4-1s) in the last 2 days and is still on hold.
  const analytes = [...new Set(targets.map((t) => t[1]))]
  const series: Record<string, { sdi: number; runLabel: string }[]> = {}
  const holdOf: Record<string, { id: string; resultId: string }> = {}
  const resByAnalyte: Record<string, { id: string; at: Date; viol: string }[]> = {}
  const pendingBatch = batchId["HB2612C"]
  for (let d = 21; d >= 0; d--) {
    for (const a of analytes) {
      const key = a + "|" + targets.find((t) => t[1] === a)![2]
      series[key] ??= []
      for (const [i, t] of targets.map((t, i) => [i, t] as const).filter(([, t]) => t[1] === a)) {
        const level = t[0].level
        let z = gauss() * 0.7
        if (a === "Glucose" && d === 9) z = 2.3 + rnd() * 0.2
        if (a === "Creatinine" && level === "Level 1" && d === 3) z = 2.3
        if (a === "Hemoglobin" && d <= 1) z = 1.2 + rnd() * 0.5
        const mean = t[4], sd = t[5]
        const observed = +(mean + z * sd).toFixed(sd < 0.1 ? 3 : 2)
        const sdi = sdiOf(observed, mean, sd)
        const runLabel = `${a}-D${d}`
        series[key].push({ sdi, runLabel })
        const { violations, warnings } = evaluateWestgard(series[key].slice(-12), DEFAULT_RULES, DEFAULT_WARN)
        const at = ago(d, 8)
        const reagent = a === "HbA1c" && d === 0 ? undefined : a === "Glucose" ? batchId["GL2410A"] : a === "HbA1c" ? batchId["HB2411B"] : a === "Creatinine" ? batchId["CR2408A"] : a === "Total Cholesterol" ? batchId["CH2406A"] : a === "Hemoglobin" ? batchId["HL2411A"] : null
        const r = await prisma.qcResult.create({ data: { lotId: t[0].id, analyte: a, instrument: t[2], targetMean: mean, targetSd: sd, unit: t[3], observed, sdi, violations: violations.join(","), warnings: warnings.join(","), reagentBatchId: reagent ?? null, runLabel, operator: tech, createdAt: at } })
        void tg[i]
        ;(resByAnalyte[a] ??= []).push({ id: r.id, at, viol: r.violations })
        if (violations.length) holdOf[a + d] = holdOf[a] = (await prisma.qcHold.create({ data: { analyte: a, instrument: t[2], resultId: r.id, reason: `QC failed: ${violations.join(", ")} (SDI ${sdi.toFixed(2)})`, createdAt: at } }))
      }
    }
  }
  // reviews: failed results are rejected, earlier passing ones accepted, today's wait for the lab head
  for (const a of analytes) for (const r of resByAnalyte[a]) {
    const age = (now.getTime() - r.at.getTime()) / DAY
    if (age < 0.5) continue
    if (r.viol) { await prisma.qcReview.create({ data: { resultId: r.id, decision: "REJECT", reason: "Rule violated. Investigated, see hold note", reviewer: head, createdAt: new Date(r.at.getTime() + 2 * 36e5) } }); continue }
    if (a === "Hemoglobin" && age < 2.5) continue
    await prisma.qcReview.create({ data: { resultId: r.id, decision: "ACCEPT", reviewer: head, createdAt: new Date(r.at.getTime() + 2 * 36e5) } })
  }
  // the Glucose hold is released after a passing repeat; Haemoglobin stays on hold
  const gh = await prisma.qcHold.findFirst({ where: { analyte: "Glucose", releasedAt: null }, orderBy: { createdAt: "desc" } })
  for (const h of await prisma.qcHold.findMany({ where: { analyte: "Glucose", releasedAt: null } }))
    await prisma.qcHold.update({ where: { id: h.id }, data: { releasedAt: ago(7, 10), releasedBy: head, releaseReason: "Repeat controls in range after recalibration", investigation: "Calibrator reconstituted fresh, probe cleaned, two repeat runs within 1 SD" } })
  void gh
  // reagent lot verification: one done, one waiting (this is the link between the modules)
  await prisma.qcVerification.create({ data: { batchId: batchId["HB2411B"], analyte: "HbA1c", instrument: "D-10 Analyser", status: "ACCEPTED", observation: "Level 1 and Level 2 controls within ±1 SD on the new lot", recordedBy: tech, decidedBy: head, decisionNote: "Lot verified", createdAt: ago(35), decidedAt: ago(34) } })
  await prisma.qcVerification.create({ data: { batchId: pendingBatch, analyte: "HbA1c", instrument: "D-10 Analyser" } })

  for (const [action, entity, detail] of [["ITEM_SAVED", "InvItem", "7 items set up"], ["GOODS_RECEIVED", "InvBatch", "HB2612C qty 10 (HbA1c kit)"], ["INSPECTION_FAILED", "InvBatch", "CH2612B damaged packaging"], ["QC_LOT_ADDED", "QcLot", "6 control lots added"], ["HOLD_RELEASED", "QcHold", "Glucose: repeat controls in range"]] as const)
    await writeAudit(prisma, { module: entity.startsWith("Qc") ? "QC" : "INVENTORY", action, entity, entityId: "seed", actor: head, detail })
  console.log("Inventory and QC demo data created.")
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1) })
