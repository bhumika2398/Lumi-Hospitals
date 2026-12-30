"use client"

import Link from "next/link"
import { useState } from "react"
import { ChevronDown, Pencil, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { signTests } from "@/actions/lab-flow"
import { submitTests, updatePatientDetails } from "@/actions/lab-report"
import { useLabAction } from "./use-lab-action"
import { ordinalStamp } from "./trend-data"

export function TrendsMenu({ patientId }: { patientId: string }) {
  const items = [["v2", "Trend Report V2 (beta)"], ["compact", "Trend Report Compact V2"], ["report", "Trends Report"]]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="sm" variant="secondary" className="gap-1">Trends<ChevronDown className="h-3.5 w-3.5" /></Button>} />
      <DropdownMenuContent className="w-56">
        {items.map(([type, label]) => (
          <DropdownMenuItem key={type} render={<a href={`/api/lab-trends?patientId=${patientId}&type=${type}`} target="_blank" rel="noopener noreferrer">{label}</a>} />
        ))}
        <DropdownMenuItem render={<Link href={`/lab/patient/${patientId}?tab=trends`}>Trends table</Link>} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

type Details = { patientId: string; orderId?: string; phone: string; email: string; address: string; history: string; referrer: string; organisation: string }
const FIELDS = [["phone", "Contact number"], ["email", "Email"], ["address", "Address"], ["history", "Clinical History"], ["referrer", "Referral"], ["organisation", "Organization"]] as const

export function EditPatient({ details }: { details: Details }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(details)
  const { pending, run } = useLabAction()
  return (
    <>
      <Button size="sm" variant="outline" className="gap-1" onClick={() => { setForm(details); setOpen(true) }}><Pencil className="h-3.5 w-3.5" />Edit</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit patient details</DialogTitle></DialogHeader>
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => updatePatientDetails(form), "Saved", () => setOpen(false)) }}>
            {FIELDS.map(([k, label]) => (
              <div key={k} className="space-y-1">
                <Label htmlFor={`edit-${k}`}>{label}</Label>
                <Input id={`edit-${k}`} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
              </div>
            ))}
            <Button type="submit" disabled={pending} className="w-full">Save</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function PatientToolbar(props: {
  patientId: string
  bills: { id: string; label: string }[]
  events: { id: string; at: string; byName: string; action: string; detail: string | null; test: string }[]
  submitIds: string[]
  signIds: string[]
  signItems: { id: string; name: string }[]
  reviewIds: string[]
  viewIds: string[]
  signers: { id: string; name: string }[]
  signer: string
}) {
  const { pending, run, router } = useLabAction()
  const [audit, setAudit] = useState(false)
  const [signing, setSigning] = useState(false)
  const [password, setPassword] = useState("")
  const [chosen, setChosen] = useState<string[]>([])
  const [doctor, setDoctor] = useState(props.signer)
  const badge = (n: number) => <span className="ml-1 rounded bg-background px-1 text-xs text-foreground">{n}</span>
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button size="sm" variant="outline" className="gap-1">Bill Updates<ChevronDown className="h-3.5 w-3.5" /></Button>} />
        <DropdownMenuContent className="w-72">
          {props.bills.map((b) => (
            <DropdownMenuItem key={b.id} render={<a href={`/api/pdf/bill/${b.id}`} target="_blank" rel="noopener noreferrer">{b.label}</a>} />
          ))}
          <DropdownMenuItem render={<Link href={`/lab/register?patientId=${props.patientId}`}>Add test / new bill</Link>} />
          <DropdownMenuItem render={<Link href="/lab/billing-history">Billing History</Link>} />
        </DropdownMenuContent>
      </DropdownMenu>
      <Button size="sm" variant="outline" onClick={() => setAudit(true)}>Audit Trail</Button>
      <Button size="sm" variant="outline" className="gap-1" onClick={() => router.refresh()}>Refresh<RefreshCw className="h-3.5 w-3.5" /></Button>
      <span title={props.submitIds.length ? undefined : "Nothing to submit"}>
        <Button size="sm" disabled={pending || !props.submitIds.length} onClick={() => run(() => submitTests(props.submitIds), "Submitted")}>Release All{badge(props.submitIds.length)}</Button>
      </span>
      <span title={props.signIds.length ? undefined : "No completed reports waiting for a signature"}>
        <Button size="sm" variant="secondary" disabled={pending || !props.signIds.length} onClick={() => { setChosen([]); setSigning(true) }}>Review &amp; Release{badge(props.signIds.length)}</Button>
        <Button size="sm" className="ml-1" disabled={pending || !props.signIds.length} onClick={() => { setChosen(props.signItems.map((t) => t.id)); setSigning(true) }}>Sign All{badge(props.signIds.length)}</Button>
      </span>
      <div className="flex" title={props.reviewIds.length ? undefined : "Nothing is waiting for review"}>
        <Button size="sm" className="rounded-r-none" disabled={!props.reviewIds.length} onClick={() => router.push(`/lab/test/${props.reviewIds[0]}`)}>Review All{badge(props.reviewIds.length)}</Button>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button size="sm" className="rounded-l-none px-1.5" aria-label="Review options"><ChevronDown className="h-3.5 w-3.5" /></Button>} />
          <DropdownMenuContent className="w-64">
            {props.viewIds.length > 0 ? (
              <>
                <DropdownMenuItem render={<a href={`/api/lab-report?ids=${props.viewIds.slice(0, 40).join(",")}`} target="_blank" rel="noopener noreferrer">Released reports with letterhead</a>} />
                <DropdownMenuItem render={<a href={`/api/lab-report?ids=${props.viewIds.slice(0, 40).join(",")}&letterhead=0`} target="_blank" rel="noopener noreferrer">Released reports without letterhead</a>} />
              </>
            ) : (
              <DropdownMenuItem disabled>No saved results yet</DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog open={signing} onOpenChange={setSigning}>
        <DialogContent>
          <DialogHeader><DialogTitle>Release reports: choose the tests to sign and send</DialogTitle></DialogHeader>
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => signTests(chosen, password, doctor), "Selected reports signed", () => { setSigning(false); setPassword("") }) }}>
            <div className="max-h-52 space-y-1 overflow-y-auto rounded-md border p-2 text-sm">
              {props.signItems.map((t) => (
                <label key={t.id} className="flex items-center gap-2">
                  <input type="checkbox" checked={chosen.includes(t.id)} onChange={(e) => setChosen((c) => (e.target.checked ? [...c, t.id] : c.filter((x) => x !== t.id)))} />
                  {t.name}
                </label>
              ))}
              <button type="button" className="text-xs text-primary hover:underline" onClick={() => setChosen(chosen.length === props.signItems.length ? [] : props.signItems.map((t) => t.id))}>{chosen.length === props.signItems.length ? "Clear all" : "Select all"}</button>
            </div>
            <select className="h-8 w-full rounded-md border bg-background px-2 text-sm font-medium" aria-label="Select Signing Doctor" value={doctor} onChange={(e) => setDoctor(e.target.value)}>
              <option value="">Select Doctor</option>
              {props.signers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <Input type="password" autoComplete="new-password" placeholder="Enter Passkey" aria-label="Passkey" value={password} onChange={(e) => setPassword(e.target.value)} />
            <Button type="submit" className="w-full" disabled={pending || !password || !doctor || !chosen.length}>Sign {chosen.length} selected</Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={audit} onOpenChange={setAudit}>
        <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>Audit Trail</DialogTitle></DialogHeader>
          <div className="space-y-1 text-xs">
            {props.events.length === 0 && <p className="text-muted-foreground">No activity yet.</p>}
            {props.events.map((e) => (
              <p key={e.id} className="border-b pb-1">{ordinalStamp(e.at)} · {e.byName} · <span className="font-medium">{e.test}</span> · {e.action}{e.detail ? `: ${e.detail}` : ""}</p>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
