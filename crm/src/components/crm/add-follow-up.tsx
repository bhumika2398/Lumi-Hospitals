"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { EntityDialog } from "@/components/shared/entity-dialog"
import { addFollowUp } from "@/actions/crm"

type Option = { id: string; label: string }
const selectCls = "h-8 w-full rounded-md border bg-background px-2 text-sm"

export function AddFollowUp({ patients, staff }: { patients: Option[]; staff: Option[] }) {
  return (
    <EntityDialog title="Add follow-up" triggerLabel="Add follow-up" triggerVariant="default">
      {(close) => <Form patients={patients} staff={staff} close={close} />}
    </EntityDialog>
  )
}

function Form({ patients, staff, close }: { patients: Option[]; staff: Option[]; close: () => void }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        const text = (k: string) => String(fd.get(k) || "").trim()
        startTransition(async () => {
          try {
            await addFollowUp(text("patientId"), {
              dueDate: new Date(text("dueDate")),
              reason: text("reason"),
              assignedToId: text("assignedToId") || undefined,
              notes: text("notes") || undefined,
            })
            toast.success("Follow-up added")
            router.refresh()
            close()
          } catch {
            toast.error("Could not add the follow-up. Check the details.")
          }
        })
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="fu-patient">Patient</Label>
        <select id="fu-patient" name="patientId" required className={selectCls} defaultValue="">
          <option value="" disabled>Choose a patient</option>
          {patients.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="fu-date">Due date</Label>
        <Input id="fu-date" name="dueDate" type="date" required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="fu-reason">Reason</Label>
        <Input id="fu-reason" name="reason" required placeholder="e.g. Review blood report" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="fu-staff">Assign to</Label>
        <select id="fu-staff" name="assignedToId" className={selectCls} defaultValue="">
          <option value="">No one yet</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>
      <div className="col-span-full space-y-1.5">
        <Label htmlFor="fu-notes">Notes (optional)</Label>
        <Textarea id="fu-notes" name="notes" />
      </div>
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Save follow-up"}
      </Button>
    </form>
  )
}
