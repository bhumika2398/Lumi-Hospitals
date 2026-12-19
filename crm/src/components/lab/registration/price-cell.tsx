"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { setTestPrice } from "@/actions/lab-billing"

export function PriceCell({ name, department, price }: { name: string; department: string; price: number | null }) {
  const router = useRouter()
  const [value, setValue] = useState(price === null ? "" : String(price))
  const [pending, start] = useTransition()

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const res = await setTestPrice(name, Number(value), department)
          if (res.error) return void toast.error(res.error)
          toast.success(`Price saved for ${name}`)
          router.refresh()
        })
      }}
    >
      <Input type="number" min={0} step="0.01" required placeholder="Not set" aria-label={`Price of ${name}`} className="w-28" value={value} onChange={(e) => setValue(e.target.value)} />
      <Button type="submit" size="sm" variant="outline" disabled={pending || value === (price === null ? "" : String(price))}>Save</Button>
    </form>
  )
}
