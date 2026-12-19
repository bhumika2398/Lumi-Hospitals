"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { collectDue, deleteInvoice, generateInvoice, markInvoicePaid, type PayMethod } from "@/actions/lab-finance"

export function PrintButton({ label = "Print" }: { label?: string }) {
  return (
    <Button type="button" variant="outline" className="print:hidden" onClick={() => window.print()}>
      {label}
    </Button>
  )
}

function useRun() {
  const router = useRouter()
  const [busy, start] = useTransition()
  const run = (action: () => Promise<{ error?: string }>, done: string, after?: () => void) =>
    start(async () => {
      const res = await action()
      if (res.error) return void toast.error(res.error)
      toast.success(done)
      window.dispatchEvent(new Event("lab-changed"))
      after?.()
      router.refresh()
    })
  return { busy, run }
}

const METHODS: [PayMethod, string][] = [["CASH", "Cash"], ["CARD", "Card"], ["UPI", "UPI"], ["NET_BANKING", "Net banking"]]
const fieldClass = "h-8 w-full rounded-lg border border-input bg-background px-2 text-sm"

function MethodFields({ method, setMethod, reference, setReference }: { method: PayMethod; setMethod: (m: PayMethod) => void; reference: string; setReference: (s: string) => void }) {
  return (
    <>
      <label className="block space-y-1 text-xs">
        Payment mode
        <select value={method} onChange={(e) => setMethod(e.target.value as PayMethod)} className={fieldClass}>
          {METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <label className="block space-y-1 text-xs">
        Reference number
        <Input value={reference} onChange={(e) => setReference(e.target.value)} />
      </label>
    </>
  )
}

export function CollectDueButton({ billId, billNo, due }: { billId: string; billNo: string; due: number }) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState("")
  const [method, setMethod] = useState<PayMethod>("CASH")
  const [reference, setReference] = useState("")
  const { busy, run } = useRun()
  return (
    <>
      <Button type="button" size="xs" onClick={() => { setAmount(String(due)); setOpen(true) }}>Collect due</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Collect due for {billNo}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3 text-left"
            onSubmit={(e) => {
              e.preventDefault()
              run(() => collectDue(billId, Number(amount), method, reference), "Payment recorded", () => setOpen(false))
            }}
          >
            <label className="block space-y-1 text-xs">
              Amount (due ₹ {due.toLocaleString("en-IN")})
              <Input type="number" min="0.01" max={due} step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
            </label>
            <MethodFields method={method} setMethod={setMethod} reference={reference} setReference={setReference} />
            <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving..." : "Collect"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function GenerateInvoiceButton({ organisation, from, to }: { organisation: string; from: string; to: string }) {
  const { busy, run } = useRun()
  return (
    <Button type="button" size="sm" disabled={busy} onClick={() => run(() => generateInvoice(organisation, from, to), "Invoice generated")}>
      {busy ? "Generating..." : "Generate invoice"}
    </Button>
  )
}

export function InvoiceActions({ id, invoiceNo, status }: { id: string; invoiceNo: string; status: string }) {
  const [open, setOpen] = useState(false)
  const [method, setMethod] = useState<PayMethod>("NET_BANKING")
  const [reference, setReference] = useState("")
  const { busy, run } = useRun()
  if (status === "Paid") return null
  return (
    <>
      <Button type="button" size="xs" onClick={() => setOpen(true)}>Mark paid</Button>
      <Button
        type="button"
        size="xs"
        variant="destructive"
        disabled={busy}
        onClick={() => window.confirm(`Delete invoice ${invoiceNo}? Its orders become unbilled again.`) && run(() => deleteInvoice(id), "Invoice deleted")}
      >
        Delete
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark {invoiceNo} paid</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3 text-left"
            onSubmit={(e) => {
              e.preventDefault()
              run(() => markInvoicePaid(id, method, reference), "Invoice marked paid", () => setOpen(false))
            }}
          >
            <p className="text-xs text-muted-foreground">The outstanding amount of every bill on this invoice is recorded as received.</p>
            <MethodFields method={method} setMethod={setMethod} reference={reference} setReference={setReference} />
            <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving..." : "Confirm payment"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
