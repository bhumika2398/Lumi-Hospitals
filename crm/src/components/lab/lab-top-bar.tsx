"use client"

import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import { ArrowLeftRight, ChevronDown, ChevronRight, CircleUserRound, LogOut, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PatientHistoryButtons } from "@/components/patients/history-buttons"
import { addLabTest } from "@/actions/lab-add"
import { labSignOut } from "@/actions/lab-session"
import { LAB_MENU } from "@/lib/lab/menu"
import { LAB_MODULES } from "@/lib/lab/modules"

/** On every laboratory screen: an Add menu, and the portal profile button at the top right. */
export function LabTopBar({ name, head }: { name: string; head: boolean }) {
  const path = usePathname()
  const router = useRouter()
  const [adding, setAdding] = useState(false)
  const [busy, start] = useTransition()
  const patientId = path.startsWith("/lab/patient/") ? path.split("/")[3] : null
  const registers = LAB_MODULES.filter((m) => head || !m.head)
  const current = registers.find((m) => path === `/lab/m/${m.slug}`)
  const query = useSearchParams().toString()
  const full = query ? `${path}?${query}` : path
  const all = LAB_MENU.flatMap((g) => g.items.map((i) => ({ g, i })))
  const match = all.find(({ i }) => i.href === full) ?? all.find(({ i }) => i.href === path) ?? all.find(({ i }) => i.href.split("?")[0] === path)
  const group = path === "/lab" && !query ? undefined : match?.g
  const here = path === "/lab" && !query ? undefined : match?.i

  const items = [
    ...(current ? [{ label: `Add to ${current.title}`, href: `/lab/m/${current.slug}?new=1` }] : []),
    ...(patientId ? [{ label: "Add test for this patient", href: `/lab/register?patientId=${patientId}` }] : []),
    { label: "New patient registration", href: "/lab/register" },
    { label: "Add tests / bill a patient", href: "/lab/bill-patient" },
    { label: "Add appointment", href: "/lab/m/appointments?new=1" },
    { label: "Add home collection", href: "/lab/m/home-collection?new=1" },
    ...(head ? [{ label: "Add expense", href: "/lab/m/expenses?new=1" }] : []),
  ].filter((item, i, all) => all.findIndex((x) => x.href === item.href) === i)

  const leave = (portal?: string) =>
    start(async () => {
      await labSignOut()
      router.push(portal ? `/lab?portal=${portal}` : "/lab")
      router.refresh()
      window.dispatchEvent(new Event("lab-changed"))
    })

  return (
    <div className="lab-head mb-4 flex flex-wrap items-center justify-end gap-2 print:hidden">
      <nav aria-label="Where you are" className="mr-auto flex items-center gap-1.5 text-sm">
        <Link href="/lab" className="font-semibold text-primary hover:underline">Laboratory</Link>
        {group && <><ChevronRight className="h-3.5 w-3.5 text-muted-foreground" /><span className="text-muted-foreground">{group.label}</span></>}
        {here && <><ChevronRight className="h-3.5 w-3.5 text-muted-foreground" /><span className="font-semibold">{here.label}</span></>}
      </nav>
      {patientId && <PatientHistoryButtons patientId={patientId} />}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button />}>
          <Plus className="h-4 w-4" /> Add <ChevronDown className="h-4 w-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-60">
          {items.map((i) => (
            <DropdownMenuItem key={i.href} render={<Link href={i.href} />}>{i.label}</DropdownMenuItem>
          ))}
          {head && <DropdownMenuItem onClick={() => setAdding(true)}>Add new test and price</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" disabled={busy} aria-label="Portal profile" />}>
          <CircleUserRound className="h-5 w-5 text-primary" />
          <span className="font-semibold">{head ? "Lab Head" : "Lab Technician"}</span>
          <ChevronDown className="h-4 w-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-60">
          <p className="px-2 py-1.5 text-sm font-semibold">{name}</p>
          <DropdownMenuItem onClick={() => leave(head ? "LAB_TECHNICIAN" : "LAB_HEAD")}>
            <ArrowLeftRight className="h-4 w-4" /> Switch to {head ? "Lab Technician" : "Lab Head"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => leave()}>
            <LogOut className="h-4 w-4" /> Lab sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add new test and price</DialogTitle></DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              const fd = new FormData(e.currentTarget)
              start(async () => {
                const res = await addLabTest(String(fd.get("name")), Number(fd.get("price")))
                if (res.error) return void toast.error(res.error)
                toast.success("Test added")
                setAdding(false)
                router.refresh()
              })
            }}
          >
            <div className="space-y-1.5"><Label htmlFor="new-test-name">Test name</Label><Input id="new-test-name" name="name" required /></div>
            <div className="space-y-1.5"><Label htmlFor="new-test-price">Price (₹)</Label><Input id="new-test-price" name="price" type="number" min={0} required /></div>
            <Button type="submit" disabled={busy}>Save test</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
