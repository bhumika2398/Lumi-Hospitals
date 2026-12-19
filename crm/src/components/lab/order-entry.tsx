"use client"

import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { sampleAction, saveResults, signTests } from "@/actions/lab-flow"
import { submitTests } from "@/actions/lab-report"
import { useLabAction } from "@/components/lab/report/use-lab-action"
import { derivedValues, flagFor, panelByKey, refFor, type SampleGroup } from "@/lib/lab/templates"

const selectCls = "h-8 rounded-md border bg-background px-2 text-sm"

export interface EntryTest {
  id: string
  name: string
  panelKey: string
  stage: string
  status: string
  sampleType: string
  group: SampleGroup
  values: Record<string, string>
  marks: Record<string, boolean>
  findings: string
  impression: string
}

const OPEN = ["ACCESSIONED", "PARTIAL", "COMPLETED"]
const DONE = ["SIGNED", "DISPATCHED"]

/** Every test of one bill on a single screen: receive them, type the values, then review, sign and submit together. */
export function OrderEntry({ tests, signers, signer, head }: { tests: EntryTest[]; signers: { id: string; name: string }[]; signer: string; head: boolean }) {
  const { pending, run } = useLabAction()
  const [values, setValues] = useState<Record<string, Record<string, string>>>({})
  const [texts, setTexts] = useState<Record<string, string>>({})
  const [changed, setChanged] = useState<string[]>([])
  const [doctor, setDoctor] = useState(signer)
  const [passkey, setPasskey] = useState("")

  const waiting = tests.filter((t) => t.stage === "BOOKED" || t.stage === "COLLECTED").map((t) => t.id)
  const toSign = tests.filter((t) => t.stage === "COMPLETED" || t.stage === "PARTIAL" || (OPEN.includes(t.stage) && changed.includes(t.id))).map((t) => t.id)
  const toSubmit = tests.filter((t) => t.stage === "SIGNED").map((t) => t.id)
  const saved = tests.filter((t) => Object.keys(t.values).length || t.findings).map((t) => t.id)
  const report = saved.length ? `/api/lab-report?ids=${saved.join(",")}` : ""

  const valuesOf = (t: EntryTest) => ({ ...t.values, ...values[t.id] })
  const textOf = (t: EntryTest) => texts[t.id] ?? t.findings
  const touch = (id: string) => setChanged((all) => (all.includes(id) ? all : [...all, id]))

  const set = (t: EntryTest, name: string, v: string) => {
    setValues((all) => {
      const next: Record<string, string> = { ...t.values, ...all[t.id], [name]: v }
      // work results such as INR out again from the new entry
      for (const k of Object.keys(derivedValues(t.panelKey, next))) if (k !== name) next[k] = ""
      return { ...all, [t.id]: next }
    })
    touch(t.id)
  }

  const shown = (t: EntryTest, name: string, initial?: string) => {
    const v = valuesOf(t)
    return v[name] || derivedValues(t.panelKey, v)[name] || (v[name] === undefined ? (initial ?? "") : "")
  }

  async function saveChanged() {
    for (const t of tests.filter((x) => changed.includes(x.id) && OPEN.includes(x.stage))) {
      const rows = (panelByKey(t.panelKey)?.rows ?? []).map((r) => ({ testName: r.name, value: shown(t, r.name, r.initial), unit: r.unit ?? "", referenceRange: refFor(r, t.group), highlight: !!t.marks[r.name] }))
      const res = await saveResults({ testId: t.id, group: t.group, rows, findings: textOf(t), impression: t.impression })
      if (res.error) return { error: `${t.name}: ${res.error}` }
    }
    return {}
  }
  const save = () => run(saveChanged, "Values saved", () => setChanged([]))
  const sign = () => {
    if (!doctor) return void toast.error("Select Signing Doctor")
    if (!passkey) return void toast.error("Enter Passkey")
    run(
      async () => {
        const res = await saveChanged()
        return res.error ? res : signTests(toSign, passkey, doctor)
      },
      "Reports signed",
      () => { setPasskey(""); setChanged([]) },
    )
  }

  return (
    <div className="space-y-3 pb-28">
      {waiting.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3">
          <p className="text-sm font-semibold">{waiting.length} test(s) are waiting to be received</p>
          {head
            ? <Button disabled={pending} onClick={() => run(() => sampleAction(waiting, "receive"), "All tests received")}>Receive all {waiting.length} tests</Button>
            : <p className="text-sm">The doctor receives the samples.</p>}
        </div>
      )}

      {tests.map((t, i) => {
        const panel = panelByKey(t.panelKey)
        const rows = panel?.rows ?? []
        const locked = !OPEN.includes(t.stage)
        const formats = Object.entries(panel?.narrative ?? {})
        return (
          <section key={t.id} className="rounded-lg border bg-card">
            <header className="flex flex-wrap items-center gap-2 border-b bg-muted/60 px-3 py-2">
              <h2 className="text-sm font-bold">{i + 1}. {t.name}</h2>
              <Badge variant="secondary">{t.status}</Badge>
              {changed.includes(t.id) && <Badge className="bg-amber-500 text-white">Not saved</Badge>}
              <span className="text-xs text-muted-foreground">{t.sampleType}</span>
              <Link href={`/lab/test/${t.id}`} className="ml-auto text-xs font-semibold text-primary underline">{DONE.includes(t.stage) ? "Edit / Amend" : "Full editor"}</Link>
            </header>
            <fieldset disabled={locked} className="divide-y">
              {rows.map((r) => {
                const ref = refFor(r, t.group)
                const value = shown(t, r.name, r.initial)
                const flag = flagFor(value, ref)
                const bad = flag !== "NORMAL"
                const id = `${t.id}-${r.name}`
                return (
                  <div key={r.name} className={`grid grid-cols-[minmax(0,1fr)_11rem] items-center gap-2 px-3 py-1.5 text-sm sm:grid-cols-[minmax(0,1fr)_11rem_6rem_4rem_10rem] ${bad ? "bg-red-50 dark:bg-red-950/40" : ""}`}>
                    <label htmlFor={id} className="font-medium">{r.name}</label>
                    {r.options ? (
                      <select id={id} className={`${selectCls} ${bad ? "border-destructive font-bold text-destructive" : ""}`} value={value} onChange={(e) => set(t, r.name, e.target.value)}>
                        <option value="">-</option>
                        {value && !r.options.includes(value) && <option>{value}</option>}
                        {r.options.map((o) => <option key={o}>{o}</option>)}
                      </select>
                    ) : (
                      <Input id={id} value={value} placeholder="Enter value" className={bad ? "border-destructive font-bold text-destructive" : ""} onChange={(e) => set(t, r.name, e.target.value)} />
                    )}
                    <span className="text-xs">{r.unit}</span>
                    <span className="text-xs font-bold text-destructive">{flag === "LOW" ? "Low" : flag === "HIGH" ? "High" : flag === "CRITICAL" ? "Critical" : ""}</span>
                    <span className="text-xs">{ref}</span>
                  </div>
                )
              })}
              {panel?.narrative && (
                <div className="space-y-2 p-3">
                  <select className={selectCls} aria-label={`Format for ${t.name}`} value="" onChange={(e) => { const s = panel.narrative?.[e.target.value]; if (s) { setTexts((all) => ({ ...all, [t.id]: s })); touch(t.id) } }}>
                    <option value="">Select Format</option>
                    {formats.map(([name]) => <option key={name}>{name}</option>)}
                  </select>
                  <Textarea rows={6} aria-label={`Report text for ${t.name}`} value={textOf(t)} onChange={(e) => { setTexts((all) => ({ ...all, [t.id]: e.target.value })); touch(t.id) }} />
                </div>
              )}
              {!rows.length && !panel?.narrative && <p className="p-3 text-sm">Type this test&apos;s values in the <Link href={`/lab/test/${t.id}`} className="text-primary underline">full editor</Link>.</p>}
            </fieldset>
          </section>
        )
      })}

      <div className="sticky bottom-0 z-20 space-y-2 rounded-lg border bg-white p-3 shadow-lg dark:bg-neutral-900">
        <p className="text-sm font-semibold">
          {tests.filter((t) => DONE.includes(t.stage)).length} of {tests.length} signed · {tests.filter((t) => t.stage === "COMPLETED").length} waiting for signature · {changed.length} not saved
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" disabled={pending || !changed.length} onClick={save}>Save all</Button>
          <Button disabled={!report || !!changed.length} title={changed.length ? "Save first" : undefined} nativeButton={false} render={<a href={report || undefined} target="_blank" rel="noopener noreferrer">1. Review</a>} />
          <select className={selectCls} aria-label="Select Signing Doctor" value={doctor} onChange={(e) => setDoctor(e.target.value)}>
            <option value="">Select Doctor</option>
            {signers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <Input type="password" autoComplete="new-password" className="w-40" placeholder="Enter Passkey" aria-label="Enter Passkey" value={passkey} onChange={(e) => setPasskey(e.target.value)} />
          <Button disabled={pending || !toSign.length} onClick={sign}>2. Sign all</Button>
          <Button disabled={pending || !toSubmit.length || !!changed.length} onClick={() => run(() => submitTests(toSubmit), "Submitted")}>3. Submit all</Button>
          <Button variant="outline" disabled={!report || !!changed.length} nativeButton={false} render={<a href={report ? `${report}&download=1` : undefined}>Download report</a>} />
        </div>
      </div>
    </div>
  )
}
