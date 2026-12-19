"use client"

import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Fragment, Suspense, useEffect, useRef, useState } from "react"
import { ChevronDown, ChevronRight, LogOut, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { LAB_MENU } from "@/lib/lab/menu"
import { labMenuState, labSignOut } from "@/actions/lab-session"

type State = Awaited<ReturnType<typeof labMenuState>>

/** Laboratory sections, shown in the left sidebar under "Laboratory" once signed into a lab portal. */
export function LabMenu({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Suspense fallback={null}>
      <Menu onNavigate={onNavigate} />
    </Suspense>
  )
}

function Menu({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname()
  const query = useSearchParams().toString()
  const router = useRouter()
  const current = query ? `${path}?${query}` : path
  const [state, setState] = useState<State>(null)
  const [find, setFind] = useState("")
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let live = true
    const load = () => labMenuState().then((s) => live && setState(s)).catch(() => {})
    load()
    const timer = setInterval(load, 20000)
    window.addEventListener("lab-changed", load)
    return () => {
      live = false
      clearInterval(timer)
      window.removeEventListener("lab-changed", load)
    }
  }, [current])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && input.current) {
        e.preventDefault()
        input.current.focus()
      }
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [])

  if (!state) return null
  const head = state.role === "LAB_HEAD"
  const q = find.trim().toLowerCase()
  const active = (href: string) => (href.includes("?") ? current === href || current.startsWith(`${href}&`) : path === href)

  return (
    <div className="lab-menu ml-3 space-y-1 border-l pl-2">
      <div className="relative">
        <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <input ref={input} value={find} onChange={(e) => setFind(e.target.value)} placeholder="Navigation search" aria-label="Navigation search" className="h-8 w-full rounded-md border bg-background pl-7 pr-12 text-xs" />
        <kbd className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground">ctrl k</kbd>
      </div>
      <Link href="/lab" onClick={onNavigate} className={cn("block rounded-md px-2 py-1.5 text-[13px] font-semibold", current === "/lab" ? "bg-primary/12 text-primary" : "text-foreground hover:bg-primary/8")}>Laboratory Home</Link>
      {LAB_MENU.filter((g) => head || !g.head).map((group) => {
        const items = group.items.filter((i) => (head || !i.head) && (!q || i.label.toLowerCase().includes(q)))
        if (!items.length) return null
        const expanded = q ? true : (open[group.label] ?? (items.some((i) => active(i.href)) || (path === "/lab" && group.label === "Registration")))
        return (
          <div key={group.label}>
            <button type="button" aria-expanded={expanded} onClick={() => setOpen((o) => ({ ...o, [group.label]: !expanded }))} className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-[11px] font-bold uppercase tracking-wider text-primary hover:bg-primary/8">
              {group.label}
              {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
            {expanded &&
              items.map((i, n) => (
                <Fragment key={i.label}>
                {i.section && i.section !== items[n - 1]?.section && <hr className={cn("mx-2 my-1", n === 0 && "hidden")} />}
                <Link href={i.href} onClick={onNavigate} className={cn("flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-[13px]", active(i.href) ? "bg-primary/12 font-semibold text-primary" : "font-medium text-foreground hover:bg-primary/8")}>
                  <span className="truncate">{i.label}</span>
                  {i.count && <span className="rounded-full bg-primary/12 px-1.5 text-xs font-bold tabular-nums text-primary">{state.counts[i.count] ?? 0}</span>}
                </Link>
                </Fragment>
              ))}
          </div>
        )
      })}
      <button
        type="button"
        onClick={async () => {
          await labSignOut()
          setState(null)
          router.push("/lab")
          router.refresh()
        }}
        className="flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-xs font-medium hover:bg-primary/8"
      >
        <LogOut className="h-3.5 w-3.5" /> Lab sign out · {state.name}
      </button>
    </div>
  )
}
