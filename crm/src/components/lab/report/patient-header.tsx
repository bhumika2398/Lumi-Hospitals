"use client"

import { useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"

/** Patient details strip with a Hide / Show toggle. */
export function PatientHeader({ name, fields, actions }: { name: string; fields: [string, ReactNode][]; actions: ReactNode }) {
  const [hidden, setHidden] = useState(false)
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h1 className="text-lg font-semibold">{name}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          <Button size="sm" variant="ghost" onClick={() => setHidden(!hidden)}>{hidden ? "Show" : "Hide"}</Button>
        </div>
      </div>
      {!hidden && (
        <div className="mt-2 grid gap-x-4 gap-y-2 text-sm font-semibold sm:grid-cols-3 xl:grid-cols-4">
          {fields.map(([k, v]) => (
            <div key={k} className="min-w-0 break-words"><span className="block text-xs font-medium text-foreground/75">{k}</span>{v}</div>
          ))}
        </div>
      )}
    </div>
  )
}
