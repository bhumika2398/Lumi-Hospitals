"use client"

import { useTransition } from "react"
import { toast } from "sonner"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { changePassword } from "@/actions/auth"

const FIELDS = [
  ["current", "Current password", "current-password"],
  ["next", "New password (min 8 characters)", "new-password"],
  ["confirm", "Type the new password again", "new-password"],
] as const

export function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [pending, startTransition] = useTransition()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change password</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget)
            const value = (k: string) => String(fd.get(k) || "")
            if (value("next") !== value("confirm")) return void toast.error("The new passwords do not match")
            startTransition(async () => {
              const res = await changePassword(value("current"), value("next"))
              if (res.error) return void toast.error(res.error)
              toast.success("Password changed")
              onOpenChange(false)
            })
          }}
        >
          {FIELDS.map(([name, label, autoComplete]) => (
            <div key={name} className="space-y-1.5">
              <Label htmlFor={`pw-${name}`}>{label}</Label>
              <Input id={`pw-${name}`} name={name} type="password" required minLength={name === "current" ? 1 : 8} autoComplete={autoComplete} />
            </div>
          ))}
          <Button type="submit" disabled={pending} className="w-full">
            {pending ? "Saving…" : "Change password"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
