"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

/** Runs a server action, reports the outcome and refreshes the counts. */
export function useLabAction() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const run = (job: () => Promise<{ error?: string }>, ok?: string, after?: () => void) =>
    start(async () => {
      const res = await job()
      if (res.error) return void toast.error(res.error)
      if (ok) toast.success(ok)
      window.dispatchEvent(new Event("lab-changed"))
      router.refresh()
      after?.()
    })
  return { pending, run, router }
}
