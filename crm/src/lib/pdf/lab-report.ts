import "server-only"
import { differenceInYears } from "date-fns"
import { rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib"
import { prisma } from "@/lib/prisma"
import { drawCode128 } from "@/lib/barcode"
import { criticalFor } from "@/lib/lab/critical"
import { defaultGroup, flagFor, panelByKey, refFor, refNoteFor } from "@/lib/lab/templates"
import { LetterheadDoc, safe, wrapText, BODY } from "@/lib/pdf/letterhead"
import { loadImageBytes } from "@/lib/pdf/compress"

const INK = rgb(0.08, 0.08, 0.1)
const MUTED = rgb(0.38, 0.38, 0.42)
const LINE = rgb(0.45, 0.42, 0.42)
const RED = rgb(0.75, 0.05, 0.05)

const when = (d: Date | null | undefined) =>
  d ? d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-"

export function ageText(dob: Date | null) {
  if (!dob) return "-"
  const days = Math.floor((Date.now() - dob.getTime()) / 86_400_000)
  if (days < 31) return `${days} days`
  if (days < 365) return `${Math.floor(days / 30.44)} months`
  return `${differenceInYears(new Date(), dob)} years`
}

/** One page per test (single-parameter tests of one group share a page), in the layout of the lab's blank report formats. Unsigned tests are stamped as preliminary. No QR code. */
/** "NON-REACTIVE" is printed as "Non-reactive" (also for results saved earlier in capitals). */
const proper = (s: string) => s.replace(/\b(non-reactive|reactive)\b/gi, (m) => m[0].toUpperCase() + m.slice(1).toLowerCase())

export async function buildLabReports(testIds: string[], opts: { letterhead: boolean }): Promise<Uint8Array | null> {
  const tests = await prisma.labTest.findMany({
    where: { id: { in: testIds }, reportId: { not: null } },
    include: { order: { include: { patient: true } }, report: { include: { labResults: true } } },
    orderBy: [{ department: "asc" }, { createdAt: "asc" }],
  })
  if (!tests.length) return null
  // per-parameter descriptions and the interpretation, as typed on the result screen
  const [records, amendments] = await Promise.all([
    prisma.labRecord.findMany({ where: { kind: "result-notes" } }),
    prisma.labRecord.findMany({ where: { kind: "amendment" }, orderBy: { createdAt: "asc" } }),
  ])
  const described = new Map(records.map((r) => r.data as { testId: string; notes: Record<string, string> }).map((d) => [d.testId, d.notes]))
  const doc = await LetterheadDoc.create({ title: `Lab report ${tests[0].order.patient.uhid}`, plain: !opts.letterhead || tests.every((t) => t.outsourced) })
  const { regular, bold } = doc.fonts
  const boldItalic = await doc.pdf.embedFont(StandardFonts.HelveticaBoldOblique)

  // single tests (one result row) of the same category, sample and signer are printed together under the category heading;
  // panels and multi-row tests keep their own page
  const sections = new Map<string, typeof tests>()
  for (const t of tests) {
    const panel = panelByKey(t.panelKey)
    const single = panel?.rows.length === 1 && !panel.narrative && t.panelKey !== "urine" && t.panelKey !== "stool"
    const key = single ? `${t.department}|${t.sampleId}|${t.signedById ?? ""}` : t.id
    sections.set(key, [...(sections.get(key) ?? []), t])
  }

  for (const section of sections.values()) {
    const t = section[0]
    const { order, report } = t
    const p = order.patient
    const panel = panelByKey(t.panelKey)
    const merged = section.length > 1
    // footer on every page: the lab technician on the left, the reviewing pathologist and signature on the right
    const technician = await prisma.user.findFirst({ where: { role: "LAB_TECHNICIAN", active: true }, orderBy: { createdAt: "asc" }, select: { name: true } })
    const reviewer =
      t.signedAt && t.signedById
        ? await Promise.all([
            prisma.user.findUnique({ where: { id: t.signedById }, select: { specialization: true } }),
            prisma.digitalSignature.findUnique({ where: { doctorId: t.signedById }, select: { signatureUrl: true } }),
          ]).then(async ([u, sig]) => {
            const bytes = await loadImageBytes(sig?.signatureUrl)
            const img = bytes ? await (bytes[0] === 0x89 ? doc.pdf.embedPng(bytes) : doc.pdf.embedJpg(bytes)).catch(() => null) : null
            return { degree: u?.specialization || "MBBS, MD", img }
          })
        : null
    const title = merged ? panel!.group! : t.name
    const amended = amendments.filter((a) => section.some((x) => x.id === (a.data as { testId: string }).testId))
    let K = 1
    const render = () => {
      let page!: PDFPage
      let y = 0
      const text = (s: string, x: number, yy: number, size = 9, font: PDFFont = regular, color = INK) => page.drawText(safe(s), { x, y: yy, size, font, color })
      const widthOf = (s: string, size: number, font: PDFFont) => font.widthOfTextAtSize(safe(s), size)
      const underlined = (s: string, x: number, size: number) => {
        text(s, x, y, size, bold)
        page.drawLine({ start: { x, y: y - 2 }, end: { x: x + widthOf(s, size, bold), y: y - 2 }, thickness: 0.8, color: INK })
      }

      const FOOT = 100
      const footer = () => {
        const top = BODY.y + 54
        text("Verified By", BODY.x + 4, top, 8, regular, MUTED)
        text(technician?.name ?? t.reportedBy ?? "-", BODY.x + 4, top - 12, 9.5, bold)
        text("Lab Technician", BODY.x + 4, top - 23, 8)
        const x = BODY.x + BODY.width - 175
        if (reviewer) {
          if (reviewer.img) {
            const k = Math.min(110 / reviewer.img.width, 34 / reviewer.img.height)
            page.drawImage(reviewer.img, { x, y: top + 2, width: reviewer.img.width * k, height: reviewer.img.height * k })
          }
          text("Reviewed By", x, top - 7, 7.5, regular, MUTED)
          text(t.signedByName ?? "", x, top - 18, 10, bold)
          text(reviewer.degree, x, top - 29, 8.5)
          text("Consultant Pathologist", x, top - 40, 8.5, bold)
          text(`Signed ${when(t.signedAt)}`, x, top - 50, 6.8, regular, MUTED)
        } else {
          if (t.preliminaryAt) text(`PRELIMINARY REPORT - released ${when(t.preliminaryAt)}`, x - 40, top + 12, 8, bold)
          text("PRELIMINARY - NOT REVIEWED OR SIGNED", x - 40, top - 8, 9, bold, RED)
        }
      }
      const startPage = () => {
        page = doc.addPage().page
        y = BODY.top - 8
        footer()
        const name = [order.designation, p.firstName, p.lastName].filter(Boolean).join(" ").toUpperCase()
        const right = BODY.x + 290
        const pair = (k: string, v: string, x: number, yy: number) => {
          // the right-hand labels are longer ("Collection Time"), so their colon sits further out
          const w = x === right ? 84 : 68
          text(k, x, yy, 9.5, bold)
          text(":", x + w, yy, 9.5, bold)
          text(v, x + w + 8, yy, 9.5)
        }
        const referrer = order.referrer === "SELF" ? "Self" : order.referrer
        const doctor = order.consultingDoctor || referrer
        const top0 = y
        pair("Patient Name", name, BODY.x, y)
        pair("Collection Time", when(t.collectedAt), right, y)
        y -= 17
        pair("Patient ID", order.mrn || p.id.slice(-8).toUpperCase(), BODY.x, y)
        pair("Receiving Time", when(t.receivedAt), right, y)
        y -= 17
        pair("UHID", p.uhid, BODY.x, y)
        pair("Reporting Time", when(t.completedAt ?? t.signedAt), right, y)
        y -= 17
        pair("Age / Sex", `${ageText(p.dob)} / ${p.gender ? p.gender[0] + p.gender.slice(1).toLowerCase() : "-"}`, BODY.x, y)
        pair("LAB NO", report!.labNo || "-", right, y)
        y -= 17
        pair("Sample", t.sampleType, BODY.x, y)
        pair("Sample ID", t.sampleId, right, y)
        drawCode128(page, t.sampleId, right + 160, y - 3, 75, 16)
        y -= 17
        pair("Ref by", referrer, BODY.x, y)
        if (doctor !== referrer) pair("Doctor", doctor, right, y)
        void top0
        y -= 8
        page.drawLine({ start: { x: BODY.x, y }, end: { x: BODY.x + BODY.width, y }, thickness: 0.8, color: INK })
        y -= 17
        if (amended.length) {
          const s = `AMENDED REPORT (amendment ${amended.length}, ${when(amended.at(-1)!.createdAt)})`
          text(s, BODY.x + (BODY.width - widthOf(s, 10, bold)) / 2, y, 10, bold, RED)
          y -= 17
        }
      }

      const notes = described.get(t.id) ?? {}
      // results in the order of the printed format, test by test
      const items = section.flatMap((test) => {
        const format = panelByKey(test.panelKey)
        const order = format?.rows.map((r) => r.name) ?? []
        const rank = (name: string) => (order.indexOf(name) + 1 || order.length + 1)
        // the range is worked out again from this patient's sex and age on the day of the test, so a printed report always matches the patient
        const pt = test.order.patient
        const on = test.receivedAt ?? test.createdAt
        const ageDays = pt.dob ? Math.max(0, Math.floor((on.getTime() - pt.dob.getTime()) / 86_400_000)) : null
        const group = defaultGroup(pt.gender, ageDays === null ? null : Math.floor(ageDays / 365.25), pt.dob)
        const fresh = (r: NonNullable<typeof test.report>["labResults"][number], row?: NonNullable<typeof format>['rows'][number]) => {
          if (!row) return r
          const ref = refFor(row, group, { ageDays, sex: pt.gender })
          const withUnit = row.unit && r.unit ? { ...r, unit: row.unit } : r
          return ref ? { ...withUnit, referenceRange: ref, flag: flagFor(r.value, ref) } : withUnit
        }
        return [...test.report!.labResults].sort((a, b) => rank(a.testName) - rank(b.testName)).map((r0) => { const row = format?.rows.find((x) => x.name === r0.testName); const r1 = fresh(r0, row); const r = criticalFor(test.panelKey, r1.testName, r1.value, ageDays) ? { ...r1, flag: "CRITICAL" as const } : r1; return ({ r, row, note: described.get(test.id)?.[r.testName], refNote: row ? refNoteFor(row, group, pt.gender) : undefined }) })
      })

      // columns follow the blank formats: serology has no unit or range, urine heads its columns differently
      const investigation = t.panelKey === "urine" || t.panelKey === "stool"
      // the urine format has no unit column: the unit follows the result
      const hasUnit = !investigation && items.some(({ r }) => r.unit)
      const hasRef = items.some(({ r }) => r.referenceRange)
      const cols = [
        { head: investigation ? "INVESTIGATION" : "TEST", w: 0.36 },
        { head: investigation ? "OBSERVED RESULT" : !hasUnit && !hasRef ? "REPORT" : "RESULT", w: 0.18 },
        ...(hasUnit ? [{ head: "UNIT", w: 0.2 }] : []),
        ...(hasRef ? [{ head: "REFERENCE RANGE", w: 0.26 }] : []),
      ]
      const total = cols.reduce((s, c) => s + c.w, 0)
      let x0: number = BODY.x
      const grid = cols.map((c) => {
        const col = { head: c.head, x: x0, w: (c.w / total) * BODY.width }
        x0 += col.w
        return col
      })

      const room = (need: number) => {
        if (y - need < BODY.y + FOOT) startPage()
      }
      /** One bordered row; `full` spans every column (headings and descriptions). */
      const tableRow = (cells: string[], o: { font?: PDFFont; size?: number; full?: boolean; flag?: boolean; sub?: string; rule?: boolean; nameBold?: boolean } = {}) => {
        const size = (o.size ?? (items.length > 12 ? 9.2 : 10.2)) * K
        const lines = cells.map((c, i) => wrapText(c, i === 1 && o.flag ? bold : i === 0 && o.nameBold ? bold : (o.font ?? regular), size, (o.full ? BODY.width : grid[i].w) - 10))
        const h = Math.max(...lines.map((l, i) => l.length * (size + 2) + (i === 0 && o.sub ? 8 : 0))) + (items.length > 12 ? 3.6 : 4.5)
        if (y - h < BODY.y + FOOT) {
          startPage()
          tableHead()
        }
        // no grid: only abnormal results are shaded, and the header row gets a line under it
        const box = (x: number, w: number, fill?: ReturnType<typeof rgb>) => { if (fill) page.drawRectangle({ x, y: y - h, width: w, height: h, color: fill }) }
        if (o.full) box(BODY.x, BODY.width)
        else grid.forEach((c) => box(c.x, c.w))
        lines.forEach((list, i) => {
          const abnormal = i === 1 && o.flag
          list.forEach((l, j) => text(l, (o.full ? BODY.x : grid[i].x) + 5, y - size - 1 - j * (size + 2), size, abnormal ? bold : i === 0 && o.nameBold ? bold : (o.font ?? regular), abnormal ? RED : INK))
        })
        if (o.sub) text(o.sub, grid[0].x + 9, y - h + 4, 6.6, regular, MUTED)
        if (o.rule) page.drawLine({ start: { x: BODY.x, y: y - h }, end: { x: BODY.x + BODY.width, y: y - h }, thickness: 0.8, color: INK })
        y -= h
      }
      const tableHead = () => tableRow(grid.map((c) => c.head), { font: bold, size: 9.5, rule: true })
      const paragraph = (s: string, size0 = 9.5, font: PDFFont = regular, color = INK) => {
        const size = size0 * K
        for (const line of wrapText(s, font, size, BODY.width - 8)) {
          room(size * 1.5)
          if (line) text(line, BODY.x + 4, y, size, font, color)
          y -= size * 1.5
        }
      }

      startPage()
      underlined(t.department, BODY.x, 11.5)
      // an individual test already names itself in its result row, so the title is only printed for panels and merged groups
      if (merged || panel?.rows.length === 1) y -= 22
      else {
        y -= 17
        text(title, BODY.x, y, 10.5, bold)
        if (panel?.method && !merged) text(`(${panel.method})`, BODY.x + widthOf(title, 10.5, bold) + 8, y, 8.5)
        y -= 10
      }

      if (items.length) {
        let heading: string | undefined
        const headingFor = new Map((panel?.rows ?? []).map((row) => [row.name, (heading = row.heading ?? heading)]))
        let printed: string | undefined
        tableHead()
        for (const { r, row, note, refNote } of items) {
          const h = merged ? undefined : headingFor.get(r.testName)
          if (h && h !== printed) {
            tableRow([h.toUpperCase()], { font: /examination/i.test(h) ? boldItalic : bold, full: true })
            printed = h
          }
          const flag = r.flag !== "NORMAL" || r.highlight
          const mark = r.flag === "LOW" ? "  (L)" : r.flag === "HIGH" ? "  (H)" : r.flag === "CRITICAL" ? "  (C)" : ""
          const cells = [r.testName, `${proper(r.value)}${investigation && r.unit ? ` ${r.unit}` : ""}${mark}`, ...(hasUnit ? [r.unit ?? ""] : []), ...(hasRef ? [proper(refNote ?? r.referenceRange ?? "")] : [])]
          tableRow(cells, { flag, nameBold: !!row?.bold, sub: row?.method ? `Method : ${row.method}` : undefined })
          if (note) tableRow([note], { full: true, size: 8 })
        }
        y -= 14
      } else y -= 8

      for (const block of section.flatMap((x) => x.report!.findings?.split("\n") ?? [])) {
        if (!block.trim()) y -= 7
        else paragraph(block, 9.5, notes.__highlight || /^impression/i.test(block) ? bold : regular)
      }
      // the doctor's own comment for each test, typed on the result screen
      const comments = section.flatMap((x) => {
        const c = described.get(x.id)?.__comment?.trim()
        return c ? [merged ? `${x.name}: ${c}` : c] : []
      })
      if (comments.length) {
        y -= 4
        paragraph("Doctor's comment:", 9.5, bold)
        for (const c of comments) paragraph(c, 9.5)
      }
      const interpretations = section.flatMap((x) => {
        const s = described.get(x.id)?.__interpretation ?? panelByKey(x.panelKey)?.notes
        return s ? [merged ? `${x.name}: ${s}` : s] : []
      })
      if (interpretations.length) {
        y -= 4
        paragraph("Interpretation:", 9, bold)
        for (const s of interpretations) paragraph(s, 9)
      }
      for (const x of section) {
        if (!x.report!.impression) continue
        y -= 4
        paragraph(`Note: ${x.report!.impression}`, 9, bold)
      }
      if (amended.length) {
        y -= 6
        paragraph("Amendment history:", 9, bold, RED)
        amended.forEach((a, i) => {
          const d = a.data as { reason: string; changes: { name: string; from: string; to: string }[] }
          paragraph(`${i + 1}. ${when(a.createdAt)} by ${a.createdBy}. Reason: ${d.reason}`, 8)
          for (const change of d.changes) paragraph(`    ${change.name}: ${change.from || "-"}  changed to  ${change.to || "-"}`, 8)
        })
      }

      room(24)
      y -= 2
      const end = "------ End of the report ------"
      text(end, BODY.x + (BODY.width - widthOf(end, 7, regular)) / 2, y, 7, regular, MUTED)
      y -= 8
    }
    for (const k of [1, 0.94, 0.88, 0.82, 0.76, 0.7, 0.64, 0.58]) {
      K = k
      const before = doc.pages.length
      render()
      if (doc.pages.length - before <= 1 || k === 0.58) break
      // spilled onto a second page: take the pages back and try again, smaller
      while (doc.pages.length > before) {
        doc.pdf.removePage(doc.pages.length - 1)
        doc.pages.pop()
      }
    }
  }
  return doc.finish()
}
