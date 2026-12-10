"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { EntityDialog } from "@/components/shared/entity-dialog"
import { saveRate, saveStaffMember } from "@/actions/catalog"

type Field = { name: string; label: string; options?: string[]; type?: string; required?: boolean }

const FORMS = {
  rate: {
    title: "Add or update a rate",
    action: saveRate,
    fields: [
      { name: "category", label: "Category", options: ["LAB", "WARD", "CONSULTATION", "PROCEDURE"] },
      { name: "name", label: "Name (use an existing name to change its price)", required: true },
      { name: "price", label: "Price (Rs.)", type: "number", required: true },
      { name: "note", label: "Note" },
    ] as Field[],
  },
  staff: {
    title: "Add or update staff",
    action: saveStaffMember,
    fields: [
      { name: "name", label: "Name", required: true },
      { name: "department", label: "Department", options: ["Doctors", "Nursing", "Reception", "Housekeeping", "Pharmacy"] },
      { name: "designation", label: "Designation" },
      { name: "phone", label: "Phone", type: "tel", required: true },
    ] as Field[],
  },
}

export function AddEntry({ kind }: { kind: keyof typeof FORMS }) {
  const form = FORMS[kind]
  return (
    <EntityDialog title={form.title} triggerVariant="default">
      {(close) => <Body kind={kind} onDone={close} />}
    </EntityDialog>
  )
}

function Body({ kind, onDone }: { kind: keyof typeof FORMS; onDone: () => void }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const form = FORMS[kind]
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        const data = Object.fromEntries(new FormData(e.currentTarget))
        startTransition(async () => {
          const res = await form.action(data)
          if (res.error) {
            toast.error(res.error)
            return
          }
          toast.success("Saved")
          router.refresh()
          onDone()
        })
      }}
    >
      {form.fields.map((f) => (
        <div key={f.name} className="space-y-1.5">
          <Label htmlFor={`f-${f.name}`}>{f.label}</Label>
          {f.options ? (
            <select id={`f-${f.name}`} name={f.name} className="h-8 w-full rounded-md border bg-background px-2 text-sm">
              {f.options.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          ) : (
            <Input id={`f-${f.name}`} name={f.name} type={f.type} required={f.required} />
          )}
        </div>
      ))}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  )
}
