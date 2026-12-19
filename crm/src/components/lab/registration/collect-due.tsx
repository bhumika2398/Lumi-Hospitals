"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { collectDue, type DueMethod } from "@/actions/lab-billing"
import { rupees, selectCls } from "./shared"

export function CollectDueButton({ billId, billNumber, due }: { billId: string; billNumber: string; due: number }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState(String(due))
  const [method, setMethod] = useState<DueMethod>("CASH")
  const [reference, setReference] = useState("")
  const [pending, start] = useTransition()

  function submit(e: React.FormEvent) {
    e.preventDefault()
    start(async () => {
      const res = await collectDue(billId, Number(amount), method, reference)
      if (res.error) return void toast.error(res.error)
      toast.success("Payment collected")
      setOpen(false)
      window.dispatchEvent(new Event("lab-changed"))
      router.refresh()
    })
  }

  return (
    <>
      <Button size="sm" onClick={() => { setAmount(String(due)); setOpen(true) }}>Collect due</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Collect due</DialogTitle><DialogDescription>{billNumber}, due {rupees(due)}</DialogDescription></DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <label className="block space-y-1"><span>Amount</span><Input type="number" min={0.01} max={due} step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
            <label className="block space-y-1"><span>Payment mode</span>
              <select className={selectCls} value={method} onChange={(e) => setMethod(e.target.value as DueMethod)}>
                <option value="CASH">Cash</option><option value="UPI">UPI</option><option value="CARD">Card</option><option value="NET_BANKING">Net banking</option>
              </select>
            </label>
            {method !== "CASH" && <label className="block space-y-1"><span>Reference no</span><Input maxLength={40} value={reference} onChange={(e) => setReference(e.target.value)} /></label>}
            <Button type="submit" className="w-full" disabled={pending}>{pending ? "Saving…" : "Collect"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
