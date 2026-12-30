import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { qcStatusBoard } from "@/lib/lab/inv-queries"
import { RULE_TEXT, STATUS_LABEL, type QcStatus } from "@/lib/lab/qc"
import { COLORS, Columns, Donut, HBars, Kpi, Line, Panel } from "@/components/lab/inv-qc/charts"
import { td, th } from "@/components/lab/operations/styles"
import { AddLotButton, ConfigButton, EnterResultButton } from "@/components/lab/qc/forms"

const TONE: Record<QcStatus, string> = {
  IN_CONTROL: "bg-green-100 text-green-800", WARNING: "bg-amber-100 text-amber-800", DUE: "bg-amber-100 text-amber-800",
  PENDING_REVIEW: "bg-amber-100 text-amber-800", FAILED: "bg-red-100 text-red-800", ON_HOLD: "bg-red-100 text-red-800", NO_DATA: "bg-gray-100 text-gray-700",
}
const SCOLOR: Record<QcStatus, string> = {
  IN_CONTROL: COLORS.green, WARNING: COLORS.amber, DUE: COLORS.amber, PENDING_REVIEW: COLORS.blue, FAILED: COLORS.red, ON_HOLD: COLORS.red, NO_DATA: COLORS.grey,
}
const DT = (d: Date) => d.toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })
const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean)
const DAY = 864e5
const clock = () => Date.now()
const label = (a: string, i: string) => (i ? `${a} (${i})` : a)

export async function QcDashboard({ head }: { head: boolean }) {
  const now = clock(), since = new Date(now - 30 * DAY)
  const [board, holds, results, reviews, lots, verifs, qcPending, targets, batches, audit, items] = await Promise.all([
    qcStatusBoard(),
    prisma.qcHold.findMany({ where: { releasedAt: null }, orderBy: { createdAt: "desc" } }),
    prisma.qcResult.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.qcReview.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.qcLot.findMany({ where: { active: true } }),
    prisma.qcVerification.findMany({ where: { status: { in: ["PENDING", "RECORDED"] } }, include: { batch: { include: { item: true } } } }),
    prisma.invBatch.count({ where: { status: "QC_PENDING" } }),
    prisma.qcTarget.findMany({ where: { lot: { active: true, expiry: { gt: new Date() } } }, include: { lot: true }, orderBy: { analyte: "asc" } }),
    prisma.invBatch.findMany({ where: { status: "AVAILABLE" }, include: { item: true }, orderBy: { receivedAt: "desc" } }),
    prisma.labAudit.findMany({ where: { module: "QC" }, orderBy: { seq: "desc" }, take: 8 }),
    prisma.invItem.findMany({ where: { active: true, mappedTests: { not: "" } }, include: { batches: { where: { status: "AVAILABLE" } } } }),
  ])
  const gone = new Set(results.map((r) => r.supersedes).filter(Boolean))
  const live = results.filter((r) => !gone.has(r.id))
  const reviewed = new Set(reviews.map((r) => r.resultId))
  const recent = live.filter((r) => r.createdAt >= since)
  const bad = (r: { violations: string }) => !!r.violations

  // KPIs
  const inControl = board.filter((b) => b.status === "IN_CONTROL").length
  const pctControl = board.length ? Math.round((inControl / board.length) * 100) : 0
  const awaiting = live.filter((r) => !reviewed.has(r.id)).length
  const passRate = recent.length ? Math.round((recent.filter((r) => !bad(r)).length / recent.length) * 100) : 0
  const expiring = lots.filter((l) => l.expiry.getTime() - now < 30 * DAY).length

  // charts
  const statusCount = new Map<QcStatus, number>()
  for (const b of board) statusCount.set(b.status, (statusCount.get(b.status) ?? 0) + 1)
  const donut = [...statusCount].map(([s, v]) => ({ label: STATUS_LABEL[s], value: v, color: SCOLOR[s] }))

  const byAnalyte = new Map<string, { n: number; ok: number }>()
  const byOp = new Map<string, number>()
  const rules = new Map<string, number>(), warns = new Map<string, number>()
  for (const r of recent) {
    const e = byAnalyte.get(label(r.analyte, r.instrument)) ?? { n: 0, ok: 0 }
    e.n++; if (!bad(r)) e.ok++
    byAnalyte.set(label(r.analyte, r.instrument), e)
    byOp.set(r.operator, (byOp.get(r.operator) ?? 0) + 1)
    for (const v of list(r.violations)) rules.set(v, (rules.get(v) ?? 0) + 1)
    for (const w of list(r.warnings)) warns.set(w, (warns.get(w) ?? 0) + 1)
  }
  const passBars = [...byAnalyte].map(([k, v]) => { const p = Math.round((v.ok / v.n) * 100); return { label: k, value: p, color: p >= 95 ? COLORS.green : p >= 85 ? COLORS.amber : COLORS.red, note: `${v.ok}/${v.n}` } })
  const ruleBars = [
    ...[...rules].map(([k, v]) => ({ label: `${k} violation`, value: v, color: COLORS.red })),
    ...[...warns].map(([k, v]) => ({ label: `${k} warning`, value: v, color: COLORS.amber })),
  ].sort((a, b) => b.value - a.value)
  const opBars = [...byOp].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v, color: COLORS.teal }))
  const perDay = Array.from({ length: 30 }, (_, i) => {
    const d0 = new Date(now - (29 - i) * DAY); d0.setHours(0, 0, 0, 0)
    const rs = recent.filter((r) => r.createdAt >= d0 && r.createdAt.getTime() < d0.getTime() + DAY)
    const f = rs.filter(bad).length
    return { label: String(d0.getDate()), value: rs.length, color: f ? COLORS.red : COLORS.blue }
  })
  const spark = board.map((b) => {
    const pts = live.filter((r) => r.analyte === b.analyte && r.instrument === b.instrument).slice(-20)
    return { b, sdi: pts.map((p) => Math.round(p.sdi * 100) / 100), labels: pts.map((p) => p.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })) }
  })

  // inventory link
  const holdAnalytes = holds.map((h) => h.analyte.toLowerCase())
  const blocked = items.flatMap((it) => {
    const mapped = list(it.mappedTests.toLowerCase())
    const hit = holds.find((h) => mapped.includes(h.analyte.toLowerCase()) || holdAnalytes.some((a) => mapped.some((m) => m.includes(a) || a.includes(m))))
    return hit && it.batches.length ? [{ it, hit }] : []
  })
  const traced = results.filter((r) => r.reagentBatchId).length

  // activity
  const feed = [
    ...audit.map((a) => ({ t: a.createdAt, text: `${a.action} — ${a.detail || a.entity}`, who: a.actor })),
    ...holds.slice(0, 4).map((h) => ({ t: h.createdAt, text: `Hold raised on ${h.analyte}: ${h.reason}`, who: "system" })),
    ...reviews.slice(0, 4).map((r) => ({ t: r.createdAt, text: `Result review: ${r.decision}${r.reason ? ` — ${r.reason}` : ""}`, who: r.reviewer })),
    ...live.slice(-4).map((r) => ({ t: r.createdAt, text: `${label(r.analyte, r.instrument)} run, SDI ${r.sdi.toFixed(2)}${r.violations ? ` · ${r.violations}` : ""}`, who: r.operator })),
  ].sort((a, b) => b.t.getTime() - a.t.getTime()).slice(0, 8)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 bg-muted/30 p-3">
        <span className="mr-2 text-sm font-semibold">Quick actions</span>
        <EnterResultButton
          targets={targets.map((t) => ({ value: t.id, label: `${t.lot.material} ${t.lot.level} — ${t.analyte} (${t.instrument || "any"}) mean ${t.mean} SD ${t.sd}` }))}
          batches={batches.map((b) => ({ value: b.id, label: `${b.item.name} — lot ${b.lotNo}` }))} />
        <Link href="/lab/qc?tab=verify" className="rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-muted">Record verification</Link>
        {head && <><AddLotButton /><ConfigButton /></>}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Analytes monitored" value={board.length} />
        <Kpi label="In control" value={`${pctControl}%`} hint={`${inControl} of ${board.length}`} tone={pctControl >= 90 ? "good" : pctControl >= 70 ? "warn" : "bad"} />
        <Kpi label="Active holds" value={holds.length} tone={holds.length ? "bad" : "good"} hint="results blocked" />
        <Kpi label="Awaiting review" value={awaiting} tone={awaiting ? "warn" : "good"} />
        <Kpi label="Reagent lots to verify" value={Math.max(verifs.length, qcPending)} tone={verifs.length ? "warn" : "good"} />
        <Kpi label="QC runs (30 d)" value={recent.length} />
        <Kpi label="30-day pass rate" value={`${passRate}%`} tone={passRate >= 95 ? "good" : passRate >= 85 ? "warn" : "bad"} />
        <Kpi label="QC lots expiring ≤30 d" value={expiring} tone={expiring ? "warn" : "good"} />
      </div>

      <Panel title="Status board" caption="Status is derived from results, rules, reviews and holds; it is never typed in. Act first on red and amber rows.">
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50"><tr>{["Analyte", "Instrument", "Status", "Latest SDI", "Last run", "Runs (30 d)", "Rules"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {board.length === 0 && <tr><td colSpan={7} className="px-2 py-4 text-center text-muted-foreground">No QC targets set up yet</td></tr>}
              {board.map((b) => (
                <tr key={`${b.analyte}|${b.instrument}`}>
                  <td className={td}>{b.analyte}</td><td className={td}>{b.instrument || "any"}</td>
                  <td className={td}><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TONE[b.status]}`}>{STATUS_LABEL[b.status]}</span></td>
                  <td className={td}>{b.latest ? b.latest.sdi.toFixed(2) : "-"}</td><td className={td}>{b.latest ? DT(b.latest.createdAt) : "-"}</td>
                  <td className={td}>{recent.filter((r) => r.analyte === b.analyte && r.instrument === b.instrument).length}</td><td className={td}>{b.rules}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Status across analytes" caption="Anything outside green needs review, a repeat run or a hold decision today.">
          <Donut data={donut} center={`${pctControl}%`} sub="in control" />
        </Panel>
        <Panel title="Pass rate by analyte (30 days)" caption="Analytes under 95% deserve calibration or reagent checks.">
          <HBars data={passBars} unit="%" max={100} />
        </Panel>
        <Panel title="Westgard rule violations & warnings (30 days)" caption="Systematic rules (2-2s, 4-1s, 10x) point to calibration or reagent drift; random rules (1-3s, R-4s) to handling or pipetting.">
          {ruleBars.length ? <HBars data={ruleBars} /> : <p className="text-sm text-green-700">No violations or warnings in 30 days.</p>}
          <p className="mt-2 text-xs text-muted-foreground">{Object.entries(RULE_TEXT).filter(([k]) => rules.has(k) || warns.has(k)).map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>
        </Panel>
        <Panel title="QC runs per day (30 days)" caption="Red bars are days with a failed run. Gaps show days QC was skipped.">
          <Columns data={perDay} labelEvery={3} />
        </Panel>
      </div>

      <Panel title="SDI trend per analyte (last 20 runs)" caption="Dashed amber = ±2 SD, red = ±3 SD. Drift toward one side means systematic error — act before it crosses a limit.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {spark.map(({ b, sdi, labels }) => (
            <div key={`${b.analyte}|${b.instrument}`} className="rounded-lg border p-2">
              <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                <b className="truncate">{label(b.analyte, b.instrument)}</b>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TONE[b.status]}`}>{STATUS_LABEL[b.status]}</span>
              </div>
              <Line points={sdi} labels={labels} yMin={-4} yMax={4} height={100} color={SCOLOR[b.status]}
                limits={[{ y: -3, color: COLORS.red }, { y: -2, color: COLORS.amber }, { y: 0, color: COLORS.grey }, { y: 2, color: COLORS.amber }, { y: 3, color: COLORS.red }]} />
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Runs per operator (30 days)" caption="Uneven workload or a single operator with most failures suggests retraining or rota changes.">
          {opBars.length ? <HBars data={opBars} /> : <p className="text-sm text-muted-foreground">No runs yet.</p>}
        </Panel>
        <Panel title="Linked with Inventory" caption="QC outcomes control reagent use: holds block stock, verification releases new lots.">
          <div className="space-y-3 text-sm">
            <div>
              <h4 className="font-semibold">Reagents blocked by active holds</h4>
              {blocked.length === 0 ? <p className="text-muted-foreground">Nothing blocked.</p> : (
                <ul className="list-disc pl-5">{blocked.map(({ it, hit }) => (
                  <li key={it.id}><b>{it.name}</b> — lots {it.batches.map((b) => b.lotNo).join(", ")} blocked by {hit.analyte} hold</li>
                ))}</ul>
              )}
              <Link href="/lab/inventory?tab=stock" className="text-blue-700 underline">Open stock in Inventory</Link>
            </div>
            <div>
              <h4 className="font-semibold">Reagent lots awaiting verification</h4>
              {verifs.length === 0 ? <p className="text-muted-foreground">None pending.</p> : (
                <ul className="list-disc pl-5">{verifs.map((v) => (
                  <li key={v.id}><b>{v.batch.item.name}</b> lot {v.batch.lotNo}, qty {v.batch.qtyReceived} ({v.status === "RECORDED" ? "recorded — lab head to accept" : "pending"})</li>
                ))}</ul>
              )}
              <p className="text-xs text-muted-foreground">Next step: run a control with this lot selected — the verification fills in automatically, then the lab head accepts.</p>
            </div>
            <p><b>{traced}</b> QC results carry a reagent lot (full traceability).</p>
          </div>
        </Panel>
      </div>

      <Panel title="Recent activity" caption="Latest QC runs, reviews, holds and audit entries.">
        {feed.length === 0 ? <p className="text-sm text-muted-foreground">No activity yet.</p> : (
          <ul className="divide-y text-sm">{feed.map((f, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-2 py-1.5"><span>{f.text}</span><span className="text-xs text-muted-foreground">{f.who} · {DT(f.t)}</span></li>
          ))}</ul>
        )}
      </Panel>
    </div>
  )
}
