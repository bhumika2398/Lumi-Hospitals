"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { sampleAction, type SampleAction } from "@/actions/lab-flow"

/** A button that runs one workflow step on one or more tests. */
export function TestAction({ ids, action, label, ask, variant = "outline" }: { ids: string[]; action: SampleAction; label: string; ask?: string; variant?: "outline" | "default" | "ghost" }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <Button
      type="button"
      size="sm"
      variant={variant}
      disabled={pending || !ids.length}
      onClick={() => {
        const reason = ask ? window.prompt(ask) : ""
        if (reason === null) return
        start(async () => {
          const res = await sampleAction(ids, action, reason)
          if (res.error) toast.error(res.error)
          else {
            window.dispatchEvent(new Event("lab-changed"))
            router.refresh()
          }
        })
      }}
    >
      {label}
    </Button>
  )
}
