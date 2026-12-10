"use client"

import { Download, Eye, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { code128Svg } from "@/lib/barcode"

/** Prints the label PDF through a hidden iframe so the user stays on the current page. */
export function printLabel(patientId: string, copies = 1) {
  document.getElementById("uhid-label-frame")?.remove()
  const frame = document.createElement("iframe")
  frame.id = "uhid-label-frame"
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden"
  frame.onload = () => frame.contentWindow?.print()
  frame.src = `/api/labels/${patientId}?copies=${copies}`
  document.body.appendChild(frame)
}

export function UhidBarcode({ patientId, uhid }: { patientId: string; uhid: string }) {
  const url = `/api/labels/${patientId}`
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="rounded-md border bg-white p-1.5 text-center">
        <div
          role="img"
          aria-label={`Barcode for ${uhid}`}
          className="[&>svg]:h-12 [&>svg]:w-52"
          dangerouslySetInnerHTML={{ __html: code128Svg(uhid) }}
        />
        <p className="font-mono text-xs tracking-widest text-black">{uhid}</p>
      </div>
      <div className="flex flex-wrap gap-2 print:hidden">
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          nativeButton={false}
          render={
            <a href={url} target="_blank" rel="noopener noreferrer">
              <Eye className="h-3.5 w-3.5" />
              View label
            </a>
          }
        />
        <Button variant="outline" size="sm" className="gap-1.5" onClick={() => printLabel(patientId)}>
          <Printer className="h-3.5 w-3.5" />
          Print
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          nativeButton={false}
          render={
            <a href={`${url}?download=1`} download>
              <Download className="h-3.5 w-3.5" />
              Download
            </a>
          }
        />
      </div>
    </div>
  )
}
