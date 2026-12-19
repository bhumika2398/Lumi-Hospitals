"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"

/**
 * No sideways scrolling: any laboratory table too wide for its space is shown as one labelled block per
 * row instead. It keeps every column, and goes back to a table when there is room. Only data-* attributes
 * are touched, so React's own rendering is left alone.
 */
export function FitTables() {
  const path = usePathname()
  useEffect(() => {
    const root = document.querySelector(".lab-ui")
    if (!root) return
    const fit = () => {
      for (const table of root.querySelectorAll<HTMLTableElement>("table")) {
        const box = table.parentElement
        if (!box || !box.clientWidth) continue
        const heads = [...table.querySelectorAll("thead th")].map((th) => th.textContent?.trim() ?? "")
        if (!heads.length) continue
        // measure as a table first, then decide
        const wasStacked = table.hasAttribute("data-stack")
        table.removeAttribute("data-stack")
        const tooWide = table.scrollWidth > box.clientWidth + 2
        if (tooWide) table.setAttribute("data-stack", "")
        if (tooWide || wasStacked) {
          for (const row of table.querySelectorAll<HTMLTableRowElement>("tbody tr, tfoot tr")) {
            ;[...row.cells].forEach((cell, i) => cell.setAttribute("data-label", cell.colSpan > 1 ? "" : (heads[i] ?? "")))
          }
        }
      }
    }
    let frame = 0
    const later = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(fit)
    }
    const changes = new MutationObserver(later)
    changes.observe(root, { childList: true, subtree: true, characterData: true })
    const size = new ResizeObserver(later)
    size.observe(root)
    later()
    return () => {
      cancelAnimationFrame(frame)
      changes.disconnect()
      size.disconnect()
    }
  }, [path])
  return null
}
