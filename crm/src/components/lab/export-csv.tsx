"use client"

import { Button } from "@/components/ui/button"

export function ExportCsvButton({ rows, name }: { rows: string[][]; name: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => {
        // quote every cell and defuse spreadsheet formulas
        const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`
        const url = URL.createObjectURL(new Blob([rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }))
        const a = Object.assign(document.createElement("a"), { href: url, download: name })
        a.click()
        URL.revokeObjectURL(url)
      }}
    >
      Export
    </Button>
  )
}
