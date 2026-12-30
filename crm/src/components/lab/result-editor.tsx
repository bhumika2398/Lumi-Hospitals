"use client"

import Link from "next/link"
import { Fragment, useRef, useState } from "react"
import { Eye, EyeOff, Mic, MicOff, Pencil } from "lucide-react"
import { toast } from "sonner"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useVoiceDictation } from "@/hooks/use-voice-dictation"
import { saveResults, saveTimes, signTests } from "@/actions/lab-flow"
import { assignTest, releasePreliminary, saveResultNotes, submitTests } from "@/actions/lab-report"
import { useLabAction } from "@/components/lab/report/use-lab-action"
import { TestSettings, type TestMeta } from "@/components/lab/report/test-settings"
import { derivedValues, flagFor, limitDifferential, panelByKey, refFor, refNoteFor, GROUP_LABEL, type SampleGroup, type Who } from "@/lib/lab/templates"

const selectCls = "h-8 w-full rounded-md border bg-background px-2 text-sm"
/** key in the saved notes that marks a paragraph report as highlighted */
const HIGHLIGHT = "__highlight"
/** key for the doctor's own wording of the interpretation */
const INTERPRETATION = "__interpretation"
const COMMENT = "__comment"
export type Amendment = { at: string; by: string; reason: string; changes: { name: string; from: string; to: string }[] }
type Row = { testName: string; value: string; unit: string; referenceRange: string; highlight: boolean }
const blank = (): Row => ({ testName: "", value: "", unit: "", referenceRange: "", highlight: false })
const PLACEHOLDER = { testName: "Test name", value: "Result", unit: "Unit", referenceRange: "Reference range" }
const n = (v: string | undefined) => (v?.trim() ? Number(v.replace(/,/g, "")) : NaN)

/** Red cell indices for the blood count; other formats use derivedValues. */
function calculate(panelKey: string, values: Record<string, string>) {
  const out: Record<string, string> = { ...derivedValues(panelKey, values) }
  if (panelKey === "cbc") {
    const hb = n(values["Hemoglobin (Hb)"])
    const rbc = n(values["RBC Count (Red Blood Cells)"])
    const pcv = n(values["Haematocrit (PCV)"])
    const set = (k: string, v: number) => { if (Number.isFinite(v) && v > 0) out[k] = v.toFixed(1) }
    set("MCV (Mean Corpuscular Volume)", (pcv / rbc) * 10)
    set("MCH (Mean Corpuscular Hemoglobin)", (hb / rbc) * 10)
    set("MCHC (Mean Corpuscular Hb Concentration)", (hb / pcv) * 100)
  }
  return out
}

export function ResultEditor(props: {
  meta: TestMeta
  testName: string
  status: string
  panelKey: string
  group: SampleGroup
  who: Who
  saved: Row[]
  notes: Record<string, string>
  findings: string
  times: { collectedAt: string; receivedAt: string; completedAt: string }
  impression: string
  signed: boolean
  open: boolean
  canSign: boolean
  signers: { id: string; name: string }[]
  signer: string
  doctors: string[]
  assignedTo: string
  preliminary: boolean
  analyser: boolean
  version: number
  amendments: Amendment[]
  submitted: boolean
}) {
  const testId = props.meta.id
  const { pending, run } = useLabAction()
  const panel = panelByKey(props.panelKey)
  const fixed = panel?.rows ?? []
  const narrative = !!panel?.narrative
  const formats = Object.entries(panel?.narrative ?? {})
  const free = !fixed.length && !narrative

  const [group, setGroup] = useState(props.group)
  const [values, setValues] = useState<Record<string, string>>(Object.fromEntries(props.saved.map((r) => [r.testName, r.value])))
  const [marks, setMarks] = useState<Record<string, boolean>>(Object.fromEntries(props.saved.map((r) => [r.testName, r.highlight])))
  const [notes, setNotes] = useState(props.notes)
  const [extra, setExtra] = useState<Row[]>(free ? (props.saved.length ? props.saved : [blank()]) : [])
  const [findings, setFindings] = useState(props.findings)
  const [impression, setImpression] = useState(props.impression)
  const [times, setTimes] = useState(props.times)
  const [compact, setCompact] = useState(false)
  const [advanced, setAdvanced] = useState(Object.keys(props.notes).some((k) => k !== HIGHLIGHT))
  const [preview, setPreview] = useState(false)
  const [view, setView] = useState({ method: true, range: true })
  const [passkey, setPasskey] = useState("")
  const [reveal, setReveal] = useState(false)
  const [doctor, setDoctor] = useState(props.signer)
  const [edited, setEdited] = useState(false)
  const [editing, setEditing] = useState(false)
  const [unlocked, setUnlocked] = useState(!props.signed)
  // values opened one at a time on a signed report
  const [openRows, setOpenRows] = useState<string[]>([])
  const [reason, setReason] = useState("")
  const amending = props.signed || props.amendments.length > 0
  const locked = (name: string) => !unlocked && !openRows.includes(name)
  const touched = unlocked || openRows.length > 0

  const derived = derivedValues(props.panelKey, values)
  const valueOf = (name: string, initial?: string) => values[name] ?? derived[name] ?? initial ?? ""
  const hasSaved = props.saved.length > 0 || !!props.findings
  const touch = () => setEdited(true)

  // dictation goes into whichever box's microphone was pressed
  const target = useRef("")
  const [speaking, setSpeaking] = useState("")
  const [typing, setTyping] = useState(false)
  const dictation = useVoiceDictation((t) => {
    setEdited(true)
    const join = (s = "") => (s ? `${s} ${t}` : t)
    const key = target.current
    if (key) setNotes((all) => ({ ...all, [key]: join(all[key]) }))
    else setFindings(join)
  })
  const toggleMic = (key: string) => {
    if (dictation.listening && speaking !== key) return void toast.error("Stop the other microphone first")
    target.current = key
    setSpeaking(key)
    dictation.toggle()
  }
  const mic = (key: string) => (
    <span title={dictation.supported ? undefined : "Voice typing needs Chrome or Edge"}>
      <Button type="button" size="sm" variant="outline" className="h-7 gap-1 border-primary text-xs font-semibold text-primary" disabled={!unlocked || !dictation.supported} onClick={() => toggleMic(key)}>
        {dictation.listening && speaking === key ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
        {dictation.listening && speaking === key ? "Stop" : "Speak To Autotype"}
      </Button>
    </span>
  )

  const persist = async () => {
    const rows = [
      ...fixed.map((r) => ({ testName: r.name, value: valueOf(r.name, r.initial), unit: r.unit ?? "", referenceRange: refFor(r, group, props.who), highlight: !!marks[r.name] })),
      ...extra,
    ]
    const res = await saveResults({ testId, group, rows, findings, impression, reason })
    return res.error ? res : saveResultNotes(testId, notes)
  }
  const blocked = !props.open || !touched || pending
  const save = () => {
    if (blocked) return
    run(persist, "Saved", () => setEdited(false))
  }
  // a signed report is signed again only after it has been changed
  const signBlock = !props.open ? "Sample not received yet" : props.signed && !(touched && edited) ? "Already signed. Use Amend Report to change it" : ""
  const saveAndSign = () => {
    if (blocked || signBlock) return
    if (!doctor) return void toast.error("Select Signing Doctor")
    if (!passkey) return void toast.error("Enter Passkey")
    run(
      async () => {
        // an unchanged, saved report only needs the signature
        if (edited || !hasSaved) {
          const res = await persist()
          if (res.error) return res
        }
        return signTests([testId], passkey, doctor)
      },
      "Report signed",
      () => { setPasskey(""); setEdited(false) },
    )
  }
  const editReport = () => {
    if (!props.open) return
    if (!unlocked && !window.confirm("This report is signed. An amendment is recorded and it must be signed again. Continue?")) return
    setUnlocked(true)
    if (narrative) setEditing(true)
  }
  const doCalculate = () => {
    const found = Object.entries(calculate(props.panelKey, values)).filter(([k]) => !values[k]?.trim())
    if (!found.length) return void toast.info("Nothing to calculate. Enter the measured values first.")
    setValues({ ...values, ...Object.fromEntries(found) })
    touch()
    toast.success(`Calculated ${found.length} value(s)`)
  }

  const cell = compact ? "px-2 py-1" : "px-2 py-2"
  const saveBlock = !props.open ? "Sample not received yet" : !touched ? "Already signed. Use Amend Report, or the pencil beside a value" : ""
  const head = (
    <thead className="border-b-2 bg-muted text-left text-sm text-foreground">
      <tr>
        <th className="px-2 py-1.5 font-semibold">Test Name</th>
        <th className="px-2 py-1.5 font-semibold">Value &amp; Unit</th>
        <th className="px-2 py-1.5 font-semibold">Flags</th>
        {view.range && <th className="px-2 py-1.5 font-semibold">Reference Range</th>}
        <th className="px-2 py-1.5 font-semibold">Highlight</th>
        <th className="px-2 py-1.5 font-semibold">Edit</th>
      </tr>
    </thead>
  )
  const toggles: [string, boolean, (v: boolean) => void][] = [["Compact View", compact, setCompact], ["Advance Editor", advanced, setAdvanced], ["Full-page preview", preview, setPreview]]

  return (
    <div
      className="min-w-0 space-y-3 rounded-lg border bg-card p-3"
      onKeyDown={(e) => {
        if (e.key !== "Enter") return
        const tag = (e.target as HTMLElement).tagName
        if (e.ctrlKey && e.shiftKey) { e.preventDefault(); editReport() }
        else if (e.ctrlKey) { e.preventDefault(); save() }
        else if (e.shiftKey && tag !== "TEXTAREA") { e.preventDefault(); saveAndSign() }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
          {props.testName}
          <Badge variant="secondary">{props.status}</Badge>
          {props.preliminary && !props.signed && <Badge variant="outline">Preliminary Released</Badge>}
          {props.meta.critical && <Badge variant="destructive">Critical</Badge>}
        </h1>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {toggles.map(([label, on, set]) => (
            <label key={label} className="flex items-center gap-1">{label}<Switch checked={on} onCheckedChange={set} aria-label={label} /></label>
          ))}
          <Button size="sm" variant="outline" onClick={doCalculate} disabled={blocked}>Calculate</Button>
          <TestSettings meta={props.meta} view={view} onView={setView} />
        </div>
      </div>

      {!props.open ? (
        <p className="rounded-lg border p-4 text-sm font-medium">
          Results can be entered once the lab head has received the sample. <a className="underline" href="/lab/accession?tab=pending">Go to accession</a>
        </p>
      ) : (
        <>
          {preview && (
            <div className="fixed inset-0 z-50 overflow-auto bg-background p-6" role="dialog" aria-label="Report preview">
              <div className="mx-auto max-w-5xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-bold">{props.testName}: report preview</h2>
                  <div className="flex gap-2">
                    {props.meta.hasReport && <Button variant="outline" nativeButton={false} render={<a href={`/api/lab-report?ids=${testId}&v=${props.version}`} target="_blank" rel="noopener noreferrer">Open PDF</a>} />}
                    {props.signed && <Button variant="secondary" disabled={pending || edited || props.submitted} onClick={() => run(() => submitTests([testId]), "Released to patient", () => setPreview(false))}>{props.submitted ? "Released" : "Release this test to the patient"}</Button>}
                    <Button onClick={() => setPreview(false)}>Close preview</Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">Shows the values as they are on this screen, saved or not.</p>
                <table className="w-full border text-base">
                  <thead className="bg-muted/60 text-left"><tr><th className="p-2">Test</th><th className="p-2">Result</th><th className="p-2">Unit</th><th className="p-2">Reference range</th></tr></thead>
                  <tbody>
                    {fixed.map((row) => {
                      const ref = refFor(row, group, props.who)
                      const v = valueOf(row.name, row.initial)
                      const flag = flagFor(v, ref)
                      return (
                        <tr key={row.name} className="border-t align-top">
                          <td className={`p-2 ${row.bold ? "font-bold" : ""}`}>{row.name}</td>
                          <td className={`p-2 font-semibold ${flag !== "NORMAL" ? "text-destructive" : ""}`}>{v || "-"}{flag === "LOW" ? " (L)" : flag === "HIGH" ? " (H)" : flag === "CRITICAL" ? " (C)" : ""}</td>
                          <td className="p-2">{row.unit}</td>
                          <td className="p-2 whitespace-pre-line">{refNoteFor(row, group, props.who.sex) ?? ref}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                {findings && <p className="whitespace-pre-line text-sm">{findings}</p>}
                {impression && <p className="text-sm font-bold">Impression: {impression}</p>}
              </div>
            </div>
          )}

          {formats.length > 0 && (
            <select className={selectCls} aria-label="Select Format" value="" disabled={!unlocked} onChange={(e) => { const text = panel?.narrative?.[e.target.value]; if (text && (!findings || window.confirm("Replace the current text?"))) { setFindings(text); touch() } }}>
              <option value="">Select Format</option>
              {formats.map(([name]) => <option key={name}>{name}</option>)}
            </select>
          )}
          {fixed.length > 0 && (
            <select className={`${selectCls} max-w-xs`} aria-label="Select Format" value={group} disabled={!unlocked} onChange={(e) => { setGroup(e.target.value as SampleGroup); touch() }}>
              {Object.entries(GROUP_LABEL).map(([k, v]) => <option key={k} value={k}>Format: {v} reference values</option>)}
            </select>
          )}

          <fieldset className="space-y-3">
            {fixed.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm font-medium text-foreground">
                  {head}
                  <tbody>
                    {fixed.map((row) => {
                      const ref = refFor(row, group, props.who)
                      const value = valueOf(row.name, row.initial)
                      const flag = flagFor(value, ref)
                      const set = (typed: string) => {
                        const lim = limitDifferential(props.panelKey, values, row.name, typed)
                        const v = lim.value
                        if (lim.capped) toast.error("The differential count cannot be more than 100")
                        // drop values worked out from the old entry, so they are calculated again
                        setValues((all) => {
                          const next: Record<string, string> = { ...all, [row.name]: v }
                          for (const k of Object.keys(derivedValues(props.panelKey, next))) if (k !== row.name) delete next[k]
                          return next
                        })
                        touch()
                      }
                      const auto = !row.options && (props.analyser || row.method === "Calculated")
                      return (
                        <Fragment key={row.name}>
                          {row.heading && <tr><td colSpan={6} className={`bg-muted/60 px-2 py-1.5 text-sm font-bold uppercase ${/examination/i.test(row.heading) ? "italic underline underline-offset-2" : ""}`}>{row.heading}</td></tr>}
                          <tr className={`border-b ${flag !== "NORMAL" ? "bg-red-50 dark:bg-red-950/40" : ""}`}>
                            <td className={cell}>
                              <label htmlFor={`r-${row.name}`}>{row.name}</label>
                              {view.method && !compact && row.method && <span className="block text-xs text-foreground/75 italic">Method: {row.method}</span>}
                            </td>
                            <td className={cell}>
                              <span className="flex items-center gap-1">
                                {row.options && row.editable ? (
                                  <>
                                    <Input id={`r-${row.name}`} list={`opt-${row.name}`} disabled={locked(row.name)} value={value} placeholder="Pick or type" onChange={(e) => set(e.target.value)} className={`w-40 ${compact ? "h-7" : ""}`} />
                                    <datalist id={`opt-${row.name}`}>{row.options.map((o) => <option key={o} value={o} />)}</datalist>
                                  </>
                                ) : row.options ? (
                                  <select id={`r-${row.name}`} disabled={locked(row.name)} className={`${selectCls} w-40 ${flag !== "NORMAL" ? "border-destructive font-bold text-destructive" : ""}`} value={value} onChange={(e) => set(e.target.value)}>
                                    <option value="">-</option>
                                    {value && !row.options.includes(value) && <option>{value}</option>}
                                    {row.options.map((o) => <option key={o}>{o}</option>)}
                                  </select>
                                ) : (
                                  <Input id={`r-${row.name}`} disabled={locked(row.name)} value={value} placeholder="Enter value" onChange={(e) => set(e.target.value)} className={`w-32 ${compact ? "h-7" : ""} ${flag !== "NORMAL" ? "border-destructive text-destructive" : ""}`} />
                                )}
                                <span title={auto ? "Analyser / calculated" : "Manual entry"} className={`rounded px-1 text-[10px] font-semibold text-white ${auto ? "bg-purple-600" : "bg-amber-600"}`}>{auto ? "A" : "M"}</span>
                                <span className="text-xs whitespace-nowrap">{row.unit}</span>
                              </span>
                            </td>
                            <td className={cell}>{flag !== "NORMAL" && <Badge variant="destructive">{flag === "LOW" ? "Low" : flag === "HIGH" ? "High" : "Critical"}</Badge>}</td>
                            {view.range && <td className={`${cell} font-semibold whitespace-pre-line`}>{refNoteFor(row, group, props.who.sex) ?? (ref || "---")}</td>}
                            <td className={cell}>
                              <input type="checkbox" aria-label={`Highlight ${row.name}`} checked={!!marks[row.name] || flag !== "NORMAL"} disabled={flag !== "NORMAL" || locked(row.name)} onChange={(e) => { setMarks((all) => ({ ...all, [row.name]: e.target.checked })); touch() }} />
                            </td>
                            <td className={cell}>
                              <Button type="button" size="sm" variant="outline" aria-label={`Edit ${row.name}`} title="Edit this value"
                                onClick={() => {
                                  if (locked(row.name)) {
                                    if (!window.confirm(`Amend "${row.name}" on a signed report? The report must be signed again.`)) return
                                    setOpenRows((all) => [...all, row.name])
                                  }
                                  setTimeout(() => document.getElementById(`r-${row.name}`)?.focus(), 0)
                                }}>
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            </td>
                          </tr>
                          {advanced && (
                            <tr>
                              <td colSpan={6} className="px-2 pb-2">
                                <div className="mb-1 flex items-center justify-between text-xs font-medium">(Optional){mic(row.name)}</div>
                                <Textarea rows={2} aria-label={`Description for ${row.name}`} value={notes[row.name] ?? ""} onChange={(e) => { setNotes((all) => ({ ...all, [row.name]: e.target.value })); touch() }} />
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {free && (
              <div className="space-y-2">
                {extra.map((row, i) => (
                  <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(["testName", "value", "unit", "referenceRange"] as const).map((k) => (
                      <Input key={k} aria-label={`${PLACEHOLDER[k]} ${i + 1}`} placeholder={PLACEHOLDER[k]} value={row[k]} onChange={(e) => { setExtra((all) => all.map((r, j) => (j === i ? { ...r, [k]: e.target.value } : r))); touch() }} />
                    ))}
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={() => setExtra((all) => [...all, blank()])}>Add result row</Button>
              </div>
            )}

            {narrative && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm font-medium text-foreground">
                  {head}
                  <tbody>
                    <tr className="border-b">
                      <td className={`${cell} font-bold`}>{props.testName}</td>
                      <td className={cell}>Paragraph report</td>
                      <td className={cell} />
                      {view.range && <td className={cell}>---</td>}
                      <td className={cell}>
                        <input type="checkbox" aria-label={`Highlight ${props.testName}`} checked={!!notes[HIGHLIGHT]} onChange={(e) => { setNotes((all) => ({ ...all, [HIGHLIGHT]: e.target.checked ? "1" : "" })); touch() }} />
                      </td>
                      <td className={cell} />
                    </tr>
                    <tr>
                      <td colSpan={6} className="space-y-1 p-2">
                        <div className="flex justify-end">{mic("")}</div>
                        {typing || !findings ? (
                          <Textarea aria-label="Report text" disabled={!unlocked} rows={12} autoFocus={typing} className="font-medium" value={findings} onBlur={() => setTyping(false)} onChange={(e) => { setTyping(true); setFindings(e.target.value); touch() }} />
                        ) : (
                          <button type="button" aria-label="Edit report text" disabled={!unlocked} onClick={() => setTyping(true)} className="block w-full cursor-text space-y-3 rounded-lg border bg-card p-4 text-left text-sm leading-relaxed">
                            {findings.split(/\n+/).filter(Boolean).map((line, i) => <span key={i} className={`block ${/^impression/i.test(line) ? "font-bold" : ""}`}>{line}</span>)}
                          </button>
                        )}
                        <p className="text-xs">Total Characters: {findings.length}</p>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
            {!narrative && (advanced || !!findings) && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-sm font-semibold">Additional description (optional){mic("")}</div>
                <Textarea aria-label="Report text" disabled={!unlocked} rows={3} value={findings} onChange={(e) => { setFindings(e.target.value); touch() }} />
                <p className="text-xs">Total Characters: {findings.length}</p>
              </div>
            )}
            <Input aria-label="Note" disabled={!unlocked} placeholder="Note / remarks (optional)" value={impression} onChange={(e) => { setImpression(e.target.value); touch() }} />
            <label className="block space-y-1 text-sm font-semibold">
              Interpretation (printed on the report)
              <Textarea disabled={!unlocked} rows={3} className="font-normal" value={notes[INTERPRETATION] ?? panel?.notes ?? ""} onChange={(e) => { setNotes((all) => ({ ...all, [INTERPRETATION]: e.target.value })); touch() }} />
            </label>
          </fieldset>

          <label className="block space-y-1 text-sm font-semibold">
            Doctor&apos;s comment (printed on the report)
            <Textarea disabled={!unlocked} rows={2} className="font-normal" placeholder="Comment for this test (optional)" value={notes[COMMENT] ?? ""} onChange={(e) => { setNotes((all) => ({ ...all, [COMMENT]: e.target.value })); touch() }} />
          </label>

          <div className="space-y-1 rounded-md border p-2">
            <p className="text-sm font-semibold">Times printed on the report (editable)</p>
            <div className="flex flex-wrap items-end gap-3 text-xs font-semibold">
              {([["collectedAt", "Collection time"], ["receivedAt", "Receiving time"], ["completedAt", "Reporting time"]] as const).map(([k, label]) => (
                <label key={k} className="space-y-1">{label}
                  <Input type="datetime-local" className="h-8 w-52 font-normal" value={times[k]} onChange={(e) => setTimes((t) => ({ ...t, [k]: e.target.value }))} />
                </label>
              ))}
              <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => saveTimes(testId, times), "Times saved")}>Save times</Button>
            </div>
          </div>

          {amending && touched && (
            <label className="block space-y-1 text-sm font-semibold text-destructive">
              Reason for amendment *
              <Input maxLength={300} placeholder="e.g. Value typed wrongly, sample re-run" value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
          )}
          {props.amendments.length > 0 && (
            <details className="rounded-md border p-2 text-sm" open>
              <summary className="cursor-pointer font-semibold">Amended report · {props.amendments.length} amendment(s)</summary>
              <ol className="mt-2 space-y-2">
                {props.amendments.map((a, i) => (
                  <li key={a.at} className="border-l-2 border-destructive pl-2">
                    <p className="font-semibold">{i + 1}. {new Date(a.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} · {a.by}</p>
                    <p>Reason: {a.reason}</p>
                    {a.changes.map((c) => <p key={c.name} className="text-xs">{c.name}: <span className="line-through">{c.from || "-"}</span> → <strong>{c.to || "-"}</strong></p>)}
                  </li>
                ))}
              </ol>
            </details>
          )}

          {props.signed && <p className="text-sm font-semibold text-amber-700">{touched ? "Saving records an amendment. It has to be reviewed, signed and submitted again." : "This report is signed. Press Amend Report, or the pencil beside a value, to correct it."}</p>}
        </>
      )}

      {props.canSign && <div className="space-y-1 border-t pt-2">
        <div className="flex items-center justify-between text-sm font-semibold">
          Select Signing Doctor
          <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setPasskey("")}>Clear Passkey</button>
        </div>
        <p className="text-xs font-medium italic">This report requires a minimum of 1 authorisation(s) before dispatch</p>
        <div className="flex flex-wrap gap-2">
          <select className={`${selectCls} max-w-xs font-medium`} aria-label="Select Signing Doctor" value={doctor} onChange={(e) => setDoctor(e.target.value)}>
            <option value="">Select Doctor</option>
            {props.signers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <span className="flex items-center gap-1">
            <Input type={reveal ? "text" : "password"} autoComplete="new-password" placeholder="Enter Passkey" aria-label="Enter Passkey" value={passkey} onChange={(e) => setPasskey(e.target.value)} className="w-48" />
            <Button type="button" size="sm" variant="ghost" aria-label={reveal ? "Hide passkey" : "Show passkey"} onClick={() => setReveal(!reveal)}>{reveal ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
          </span>
        </div>
      </div>}

      <div className="flex flex-wrap items-end justify-between gap-3 border-t pt-2">
        <label className="space-y-1 text-sm font-medium">
          Notify &amp; Assign
          <select className={`${selectCls} block w-56`} value={props.assignedTo} disabled={pending} onChange={(e) => { const name = e.target.value; run(() => assignTest(testId, name), name ? `Assigned to ${name}` : "Assignment cleared") }}>
            <option value="">Find Doctor</option>
            {props.doctors.map((d) => <option key={d}>{d}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap items-start gap-2 text-center text-[11px] font-medium">
          {props.open && !props.signed && <Button size="sm" variant="outline" disabled={pending || !hasSaved || edited || props.preliminary} title={edited ? "Save first" : undefined} onClick={() => run(() => releasePreliminary(testId), "Preliminary report released")}>Release Preliminary</Button>}
          <div title={props.open ? undefined : "Sample not received yet"}><Button size="sm" variant="outline" disabled={!props.open} onClick={editReport}>{props.signed ? "Amend Report" : "Edit Report"}</Button><p>ctrl+shift+enter</p></div>
          <div title={saveBlock || undefined}><Button size="sm" disabled={blocked} onClick={save}>Save</Button><p>ctrl+enter</p></div>
          <div title={props.meta.hasReport ? undefined : "Save first"}><Button size="sm" disabled={!props.meta.hasReport || edited} nativeButton={false} render={<Link href={`/lab/report/${testId}`}>1. Review</Link>} /></div>
          {props.canSign && <div title={signBlock || undefined}><Button size="sm" disabled={pending || !!signBlock || !touched} onClick={saveAndSign}>2. Sign</Button><p>shift+enter</p></div>}
          <div title={props.signed ? undefined : "Sign the report first"}><Button size="sm" disabled={pending || !props.signed || edited || props.submitted} onClick={() => run(() => submitTests([testId]), "Released to patient")}>3. Release</Button></div>
        </div>
      </div>
      {(signBlock || saveBlock) && <p className="text-right text-xs font-semibold text-amber-700">{saveBlock || signBlock}</p>}

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader><DialogTitle>Edit Report: {props.testName}</DialogTitle></DialogHeader>
          <label className="space-y-1 text-sm">Report text<Textarea rows={12} value={findings} onChange={(e) => { setFindings(e.target.value); touch() }} /></label>
          <label className="space-y-1 text-sm">Note / remarks<Input value={impression} onChange={(e) => { setImpression(e.target.value); touch() }} /></label>
          <Button disabled={pending} onClick={() => { save(); setEditing(false) }}>Save</Button>
        </DialogContent>
      </Dialog>
    </div>
  )
}
