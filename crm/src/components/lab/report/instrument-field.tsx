"use client"

import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { setInstrument } from "@/actions/lab-report"
import { useLabAction } from "./use-lab-action"

export function InstrumentField({ testId, value }: { testId: string; value: string }) {
  const [text, setText] = useState(value)
  const { pending, run } = useLabAction()
  return (
    <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); run(() => setInstrument(testId, text), "Instrument saved") }}>
      <Input value={text} onChange={(e) => setText(e.target.value)} aria-label="Interfaced on" placeholder="Instrument" list="lab-instruments" className="h-7 text-xs" />
      <datalist id="lab-instruments">
        {["Mindray BS 240E", "Mindray BC 5000", "Dirui BF 6500", "Manual"].map((i) => <option key={i} value={i} />)}
      </datalist>
      {text !== value && <Button type="submit" size="sm" disabled={pending} className="h-7">Set</Button>}
    </form>
  )
}
