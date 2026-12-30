import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { isLabHead } from "@/lib/lab/workflow"
import { verifyAuditChain } from "@/lib/lab/audit"
import { RULE_TEXT } from "@/lib/lab/qc"
import { Button } from "@/components/ui/button"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { selectCls, td, th } from "@/components/lab/operations/styles"
import { QcDashboard } from "@/components/lab/qc/dashboard"
import { LjChart } from "@/components/lab/qc/lj-chart"
import {
  AddLotButton, AddTargetButton, ConfigButton, CorrectButton, DecideVerificationButtons, EnterResultButton,
  RecordVerificationButton, ReleaseHoldButton, ReviewButtons,
} from "@/components/lab/qc/forms"

const TABS: [string, string][] = [
  ["dashboard", "Dashboard"], ["lots", "Materials & lots"], ["entry", "Daily QC entry"], ["lj", "Levey–Jennings"],
  ["verify", "Reagent lot verification"], ["holds", "Holds & rules"], ["reports", "Reports & audit"],
]
const D = (d: Date) => d.toLocaleDateString("en-IN")
const DT = (d: Date) => d.toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })
const days = (d: Date) => Math.ceil((d.getTime() - Date.now()) / 864e5)
const list = (s: string) => s.split(",").filter(Boolean)
const Table = ({ head, children }: { head: string[]; children: React.ReactNode }) => (
  <div className="overflow-x-auto rounded-lg border">
    <table className="w-full text-sm">
      <thead className="border-b bg-muted/50"><tr>{head.map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
      <tbody className="divide-y">{children}</tbody>
    </table>
  </div>
)
const Empty = ({ cols, text }: { cols: number; text: string }) => <tr><td colSpan={cols} className="px-2 py-4 text-center text-muted-foreground">{text}</td></tr>
const H = ({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-2"><h2 className="text-base font-semibold">{children}</h2>{right}</div>
)

export default async function QcPage({ searchParams }: { searchParams: Promise<{ tab?: string; k?: string; lot?: string }> }) {
  const user = await getLabUser()
  const head = isLabHead(user.role)
  const sp = await searchParams
  const tab = TABS.some(([t]) => t === sp.tab) ? sp.tab! : "dashboard"
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Quality Control</h1>
      <p className="rounded-md border bg-muted/40 p-2 text-xs text-muted-foreground">
        QC status is always derived from results, rules, reviews and holds — it is never an editable label. Results are append-only: a correction is a new result that supersedes the old one.
      </p>
      <nav className="flex flex-wrap gap-1 border-b">
        {TABS.map(([t, l]) => (
          <Link key={t} href={`/lab/qc?tab=${t}`} className={`border-b-2 px-3 py-2 text-sm font-medium ${tab === t ? "border-blue-600 text-blue-700" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{l}</Link>
        ))}
      </nav>
      {tab === "dashboard" && <QcDashboard head={head} />}
      {tab === "lots" && <Lots head={head} />}
      {tab === "entry" && <Entry head={head} />}
      {tab === "lj" && <Lj k={sp.k} lot={sp.lot} />}
      {tab === "verify" && <Verify head={head} />}
      {tab === "holds" && <Holds head={head} />}
      {tab === "reports" && <Reports />}
    </div>
  )
}

async function Lots({ head }: { head: boolean }) {
  const lots = await prisma.qcLot.findMany({ include: { targets: { orderBy: { analyte: "asc" } } }, orderBy: { expiry: "asc" } })
  const rows = [["Material", "Level", "Lot", "Expiry"], ...lots.map((l) => [l.material, l.level, l.lotNo, D(l.expiry)])]
  return (
    <div className="space-y-4">
      <H right={<div className="flex gap-2">{head && <AddLotButton />}<ExportCsvButton rows={rows} name="qc-lots.csv" /></div>}>QC materials and lots</H>
      <Table head={["Material", "Level", "Lot", "Expiry", "Days left"]}>
        {lots.length === 0 && <Empty cols={5} text="No QC lots" />}
        {lots.map((l) => (
          <tr key={l.id}><td className={td}>{l.material}</td><td className={td}>{l.level}</td><td className={td}>{l.lotNo}</td><td className={td}>{D(l.expiry)}</td>
            <td className={`${td} ${days(l.expiry) < 0 ? "text-red-700" : days(l.expiry) < 30 ? "text-amber-700" : ""}`}>{days(l.expiry) < 0 ? "Expired" : days(l.expiry)}</td></tr>
        ))}
      </Table>
      {lots.map((l) => (
        <div key={l.id} className="space-y-2">
          <H right={head && <AddTargetButton lotId={l.id} />}>{l.material} {l.level} · lot {l.lotNo} — targets</H>
          <Table head={["Analyte", "Instrument", "Unit", "Mean", "SD", "±2SD", "±3SD"]}>
            {l.targets.length === 0 && <Empty cols={7} text="No targets" />}
            {l.targets.map((t) => (
              <tr key={t.id}><td className={td}>{t.analyte}</td><td className={td}>{t.instrument || "any"}</td><td className={td}>{t.unit}</td><td className={td}>{t.mean}</td><td className={td}>{t.sd}</td>
                <td className={td}>{(t.mean - 2 * t.sd).toFixed(2)} – {(t.mean + 2 * t.sd).toFixed(2)}</td><td className={td}>{(t.mean - 3 * t.sd).toFixed(2)} – {(t.mean + 3 * t.sd).toFixed(2)}</td></tr>
            ))}
          </Table>
        </div>
      ))}
    </div>
  )
}

async function Entry({ head }: { head: boolean }) {
  const [targets, batches, results] = await Promise.all([
    prisma.qcTarget.findMany({ where: { lot: { active: true, expiry: { gt: new Date() } } }, include: { lot: true }, orderBy: { analyte: "asc" } }),
    prisma.invBatch.findMany({ where: { status: "AVAILABLE" }, include: { item: true }, orderBy: { receivedAt: "desc" } }),
    prisma.qcResult.findMany({ include: { lot: true }, orderBy: { createdAt: "desc" }, take: 50 }),
  ])
  const ids = results.map((r) => r.id)
  const [reviews, tg, bt, sup] = await Promise.all([
    prisma.qcReview.findMany({ where: { resultId: { in: ids } }, orderBy: { createdAt: "asc" } }),
    prisma.qcTarget.findMany({ where: { lotId: { in: [...new Set(results.map((r) => r.lotId))] } } }),
    prisma.invBatch.findMany({ where: { id: { in: results.map((r) => r.reagentBatchId).filter((v): v is string => !!v) } }, include: { item: true } }),
    prisma.qcResult.findMany({ where: { supersedes: { in: ids } }, select: { supersedes: true } }),
  ])
  const review = new Map(reviews.map((r) => [r.resultId, r]))
  const superseded = new Set(sup.map((s) => s.supersedes))
  const batchName = new Map(bt.map((b) => [b.id, `${b.item.name} ${b.lotNo}`]))
  return (
    <div className="space-y-3">
      <H right={<EnterResultButton
        targets={targets.map((t) => ({ value: t.id, label: `${t.lot.material} ${t.lot.level} — ${t.analyte} (${t.instrument || "any"}) mean ${t.mean} SD ${t.sd}` }))}
        batches={batches.map((b) => ({ value: b.id, label: `${b.item.name} — lot ${b.lotNo}` }))} />}>Recent QC results</H>
      <Table head={["Time", "Material", "Analyte", "Observed", "SDI", "Rule breaks", "Operator", "Review", "Reagent lot", ""]}>
        {results.length === 0 && <Empty cols={10} text="No QC results yet" />}
        {results.map((r) => {
          const old = superseded.has(r.id), rv = review.get(r.id)
          const target = tg.find((t) => t.lotId === r.lotId && t.analyte === r.analyte && t.instrument === r.instrument)
          return (
            <tr key={r.id} className={old ? "text-muted-foreground line-through" : ""}>
              <td className={td}>{DT(r.createdAt)}</td><td className={td}>{r.lot.material} {r.lot.level}</td><td className={td}>{r.analyte}{r.instrument && ` (${r.instrument})`}</td>
              <td className={td}>{r.observed} {r.unit}</td><td className={td}>{r.sdi.toFixed(2)}</td>
              <td className={td}>
                {r.violations && <span className="font-semibold text-red-700">{r.violations}</span>} {r.warnings && <span className="text-amber-700">{r.warnings}</span>}
                {r.supersedes && <div className="text-xs no-underline">corrects an earlier result: {r.comment}</div>}
              </td>
              <td className={td}>{r.operator}</td>
              <td className={td}>{old ? <span className="no-underline">corrected</span> : rv ? `${rv.decision}${rv.reason ? ` — ${rv.reason}` : ""} (${rv.reviewer})` : "Awaiting review"}</td>
              <td className={td}>{r.reagentBatchId ? batchName.get(r.reagentBatchId) ?? "-" : "-"}</td>
              <td className={td}>
                {!old && (
                  <div className="flex flex-col gap-1">
                    {head && !rv && <ReviewButtons id={r.id} />}
                    {target && <CorrectButton id={r.id} targetId={target.id} />}
                  </div>
                )}
              </td>
            </tr>
          )
        })}
      </Table>
    </div>
  )
}

async function Lj({ k, lot }: { k?: string; lot?: string }) {
  const [targets, lots] = await Promise.all([
    prisma.qcTarget.findMany({ select: { analyte: true, instrument: true } }),
    prisma.qcLot.findMany({ orderBy: { expiry: "asc" } }),
  ])
  const keys = [...new Set(targets.map((t) => `${t.analyte}|${t.instrument}`))].sort()
  const [analyte, instrument = ""] = (k ?? "").split("|")
  let body: React.ReactNode = <p className="text-sm text-muted-foreground">Choose an analyte to see its chart.</p>
  if (k && keys.includes(k)) {
    const all = await prisma.qcResult.findMany({ where: { analyte, instrument, ...(lot ? { lotId: lot } : {}) }, orderBy: { createdAt: "desc" }, take: 80 })
    const gone = new Set(all.map((r) => r.supersedes).filter(Boolean))
    const pts = all.filter((r) => !gone.has(r.id)).slice(0, 30).reverse()
    const last = pts[pts.length - 1]
    const broken = [...new Set(pts.flatMap((p) => list(p.violations)))]
    body = !last ? <p className="text-sm text-muted-foreground">No results for this selection.</p> : (
      <>
        <LjChart mean={last.targetMean} sd={last.targetSd} unit={last.unit}
          points={pts.map((p) => ({ label: DT(p.createdAt), sdi: p.sdi, violated: !!p.violations, warned: !!p.warnings }))} />
        <p className="text-xs text-muted-foreground">Red points broke a rule, amber points hit a warning. Mean {last.targetMean}, SD {last.targetSd} (latest result&apos;s target).</p>
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">Rules violated in this window</h3>
          {broken.length === 0 ? <p className="text-sm text-green-700">None</p> : (
            <ul className="list-disc pl-5 text-sm">{broken.map((r) => <li key={r}><b>{r}</b> — {RULE_TEXT[r] ?? r}</li>)}</ul>
          )}
        </div>
      </>
    )
  }
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="tab" value="lj" />
        <select name="k" defaultValue={k ?? ""} className={selectCls} aria-label="Analyte and instrument">
          <option value="">Analyte / instrument…</option>
          {keys.map((x) => <option key={x} value={x}>{x.split("|")[0]} ({x.split("|")[1] || "any"})</option>)}
        </select>
        <select name="lot" defaultValue={lot ?? ""} className={selectCls} aria-label="QC lot">
          <option value="">All lots</option>
          {lots.map((l) => <option key={l.id} value={l.id}>{l.material} {l.level} — {l.lotNo}</option>)}
        </select>
        <Button type="submit" size="sm">Show chart</Button>
      </form>
      {body}
    </div>
  )
}

async function Verify({ head }: { head: boolean }) {
  const [vs, lots] = await Promise.all([
    prisma.qcVerification.findMany({ include: { batch: { include: { item: true } } }, orderBy: { createdAt: "desc" } }),
    prisma.qcLot.findMany({ orderBy: { expiry: "asc" } }),
  ])
  const lotOpts = lots.map((l) => ({ value: l.id, label: `${l.material} ${l.level} — ${l.lotNo}` }))
  const rows = [["Item", "Lot", "Expiry", "Qty", "Status"], ...vs.map((v) => [v.batch.item.name, v.batch.lotNo, D(v.batch.expiry), String(v.batch.qtyReceived), v.status])]
  return (
    <div className="space-y-3">
      <H right={<ExportCsvButton rows={rows} name="reagent-verification.csv" />}>Reagent lot verification</H>
      <Table head={["Item", "Lot", "Expiry", "Received qty", "Status", "Details", ""]}>
        {vs.length === 0 && <Empty cols={7} text="No verifications" />}
        {vs.map((v) => (
          <tr key={v.id}>
            <td className={td}>{v.batch.item.name}</td><td className={td}>{v.batch.lotNo}</td><td className={td}>{D(v.batch.expiry)}</td><td className={td}>{v.batch.qtyReceived}</td>
            <td className={td}>{v.status}</td>
            <td className={td}>
              {v.observation && <div>{v.observation}</div>}
              {v.recordedBy && <div className="text-xs text-muted-foreground">Recorded by {v.recordedBy}{v.analyte && ` · ${v.analyte}`}{v.instrument && ` · ${v.instrument}`}</div>}
              {v.decidedBy && <div className="text-xs text-muted-foreground">Decided by {v.decidedBy}{v.decidedAt && ` on ${D(v.decidedAt)}`}{v.decisionNote && ` — ${v.decisionNote}`}</div>}
            </td>
            <td className={td}>
              {v.status === "PENDING" && <RecordVerificationButton id={v.id} analyte={v.analyte} lots={lotOpts} />}
              {v.status === "RECORDED" && head && <DecideVerificationButtons id={v.id} />}
            </td>
          </tr>
        ))}
      </Table>
    </div>
  )
}

async function Holds({ head }: { head: boolean }) {
  const [holds, configs] = await Promise.all([
    prisma.qcHold.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.qcConfig.findMany({ orderBy: { analyte: "asc" } }),
  ])
  return (
    <div className="space-y-4">
      <H>Holds</H>
      <Table head={["Analyte", "Instrument", "Reason", "Raised", "Released", "Release details", ""]}>
        {holds.length === 0 && <Empty cols={7} text="No holds" />}
        {holds.map((h) => (
          <tr key={h.id}>
            <td className={td}>{h.analyte}</td><td className={td}>{h.instrument || "any"}</td><td className={td}>{h.reason}</td><td className={td}>{DT(h.createdAt)}</td>
            <td className={td}>{h.releasedAt ? `${DT(h.releasedAt)} by ${h.releasedBy}` : <span className="font-semibold text-red-700">Active</span>}</td>
            <td className={td}>{h.releasedAt && <>{h.releaseReason}<div className="text-xs text-muted-foreground">{h.investigation}</div></>}</td>
            <td className={td}>{!h.releasedAt && head && <ReleaseHoldButton id={h.id} />}</td>
          </tr>
        ))}
      </Table>
      <H right={head && <ConfigButton />}>QC rule configuration</H>
      <Table head={["Analyte", "Instrument", "Rules", "Warning rules", "Frequency (h)", "Hold on fail", "Updated by"]}>
        {configs.length === 0 && <Empty cols={7} text="Defaults apply (1-3s, 2-2s, R-4s, 4-1s, 10x, every 24 h)" />}
        {configs.map((c) => (
          <tr key={c.id}><td className={td}>{c.analyte}</td><td className={td}>{c.instrument || "any"}</td><td className={td}>{c.rules}</td><td className={td}>{c.warnRules}</td>
            <td className={td}>{c.frequencyHours}</td><td className={td}>{c.holdOnFail ? "Yes" : "No"}</td><td className={td}>{c.updatedBy}</td></tr>
        ))}
      </Table>
      <H>Westgard rule reference</H>
      <ul className="space-y-1 text-sm">{Object.entries(RULE_TEXT).map(([r, t]) => <li key={r}><b>{r}</b> — {t}</li>)}</ul>
    </div>
  )
}

async function Reports() {
  const [results, batches, audit, chain] = await Promise.all([
    prisma.qcResult.findMany({ include: { lot: true }, orderBy: { createdAt: "desc" } }),
    prisma.invBatch.findMany({ where: { OR: [{ verifications: { some: {} } }] }, include: { item: true, verifications: true } }),
    prisma.labAudit.findMany({ where: { module: "QC" }, orderBy: { seq: "desc" }, take: 60 }),
    verifyAuditChain(),
  ])
  const tally = <T,>(items: T[], key: (t: T) => string) => {
    const m = new Map<string, { n: number; bad: number }>()
    for (const i of items) { const k = key(i); const e = m.get(k) ?? { n: 0, bad: 0 }; e.n++; if ((i as { violations: string }).violations) e.bad++; m.set(k, e) }
    return [...m].sort(([a], [b]) => (a < b ? -1 : 1))
  }
  const byAnalyte = tally(results, (r) => `${r.analyte}${r.instrument ? ` (${r.instrument})` : ""}`)
  const byOp = tally(results, (r) => r.operator)
  const byLot = tally(results, (r) => `${r.lot.material} ${r.lot.level} — ${r.lot.lotNo}`)
  const pct = (n: number, bad: number) => (n ? `${((bad / n) * 100).toFixed(1)}%` : "-")
  const batchIds = new Set(batches.map((b) => b.id))
  const extra = results.map((r) => r.reagentBatchId).filter((v): v is string => !!v && !batchIds.has(v))
  const more = extra.length ? await prisma.invBatch.findMany({ where: { id: { in: extra } }, include: { item: true, verifications: true } }) : []
  const trace = [...batches, ...more].map((b) => {
    const rs = results.filter((r) => r.reagentBatchId === b.id)
    return [b.item.name, b.lotNo, String(rs.length), String(rs.filter((r) => r.violations).length)]
  })
  const analyteRows = [["Analyte", "Results", "Failures", "Failure rate"], ...byAnalyte.map(([k, v]) => [k, String(v.n), String(v.bad), pct(v.n, v.bad)])]
  const traceRows = [["Reagent", "Lot", "QC runs", "Violations"], ...trace]
  const auditRows = [["Seq", "Time", "Actor", "Action", "Detail", "Hash"], ...audit.map((a) => [String(a.seq), DT(a.createdAt), a.actor, a.action, a.detail, a.hash.slice(0, 10)])]
  return (
    <div className="space-y-4">
      <H right={<ExportCsvButton rows={analyteRows} name="qc-by-analyte.csv" />}>Results by analyte</H>
      <Table head={["Analyte", "Results", "Failures", "Failure rate"]}>
        {byAnalyte.length === 0 && <Empty cols={4} text="No results" />}
        {byAnalyte.map(([k, v]) => <tr key={k}><td className={td}>{k}</td><td className={td}>{v.n}</td><td className={td}>{v.bad}</td><td className={td}>{pct(v.n, v.bad)}</td></tr>)}
      </Table>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2"><H>Per operator</H>
          <Table head={["Operator", "Results"]}>{byOp.length === 0 && <Empty cols={2} text="-" />}{byOp.map(([k, v]) => <tr key={k}><td className={td}>{k}</td><td className={td}>{v.n}</td></tr>)}</Table></div>
        <div className="space-y-2"><H>QC lot usage</H>
          <Table head={["Lot", "Results"]}>{byLot.length === 0 && <Empty cols={2} text="-" />}{byLot.map(([k, v]) => <tr key={k}><td className={td}>{k}</td><td className={td}>{v.n}</td></tr>)}</Table></div>
      </div>
      <H right={<ExportCsvButton rows={traceRows} name="reagent-traceability.csv" />}>Reagent batch traceability</H>
      <Table head={["Reagent", "Lot", "QC runs", "Violations"]}>
        {trace.length === 0 && <Empty cols={4} text="No reagent batches linked to QC yet" />}
        {trace.map((t, i) => <tr key={i}>{t.map((c, j) => <td key={j} className={td}>{c}</td>)}</tr>)}
      </Table>
      <H right={<ExportCsvButton rows={auditRows} name="qc-audit.csv" />}>QC audit trail</H>
      <p className={`text-sm font-medium ${chain.ok ? "text-green-700" : "text-red-700"}`}>
        {chain.ok ? `Audit chain intact — ${chain.total} entries` : `Audit chain broken at #${chain.brokenAt}`}
      </p>
      <Table head={["Seq", "Time", "Actor", "Action", "Detail", "Hash"]}>
        {audit.length === 0 && <Empty cols={6} text="No audit entries" />}
        {audit.map((a) => (
          <tr key={a.id}><td className={td}>{a.seq}</td><td className={td}>{DT(a.createdAt)}</td><td className={td}>{a.actor}</td><td className={td}>{a.action}</td><td className={td}>{a.detail}</td><td className={`${td} font-mono text-xs`}>{a.hash.slice(0, 10)}</td></tr>
        ))}
      </Table>
      <div className="rounded-lg border bg-muted/40 p-3 text-sm">
        <b>Next stage.</b> Calibration/equipment QC, EQAS/proficiency testing and the full CAPA register stay in their existing registers:{" "}
        <Link href="/lab/m/proficiency" className="text-blue-700 underline">Proficiency</Link> · <Link href="/lab/m/instruments" className="text-blue-700 underline">Instruments</Link>.
      </div>
    </div>
  )
}
