"use client"

import { Suspense, useState, useTransition } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Check, ChevronDown, CircleUserRound, FlaskConical, Stethoscope } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { labSignIn } from "@/actions/lab-session"
import { cn } from "@/lib/utils"

const PORTALS = [
  { role: "LAB_HEAD", title: "Lab Head", sub: "Doctor: review, sign and finance", icon: Stethoscope },
  { role: "LAB_TECHNICIAN", title: "Lab Technician", sub: "Registration, samples and results", icon: FlaskConical },
] as const

export function LabSignIn() {
  return (
    <Suspense fallback={null}>
      <SignIn />
    </Suspense>
  )
}

/** Pick a portal (profile button top right, or the toggle), then sign into it. */
function SignIn() {
  const asked = useSearchParams().get("portal")
  const [role, setRole] = useState<(typeof PORTALS)[number]["role"]>(asked === "LAB_TECHNICIAN" ? "LAB_TECHNICIAN" : "LAB_HEAD")
  const portal = PORTALS.find((p) => p.role === role)!

  return (
    <div data-lab-signin className="space-y-4">
      <div className="flex justify-end">
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" aria-label="Choose portal" />}>
            <CircleUserRound className="h-5 w-5 text-primary" /> {portal.title} <ChevronDown className="h-4 w-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-52">
            {PORTALS.map((p) => (
              <DropdownMenuItem key={p.role} onClick={() => setRole(p.role)}>
                <p.icon className="h-4 w-4" /> {p.title} {p.role === role && <Check className="ml-auto h-4 w-4" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="mx-auto max-w-sm space-y-4 py-4">
        <h1 className="text-center text-2xl tracking-tight">Lumi Hospital Laboratory</h1>
        <div role="tablist" aria-label="Portal" className="grid grid-cols-2 gap-1 rounded-full border bg-card p-1">
          {PORTALS.map((p) => (
            <button key={p.role} type="button" role="tab" aria-selected={p.role === role} onClick={() => setRole(p.role)} className={cn("flex items-center justify-center gap-2 rounded-full px-3 py-2 text-sm font-semibold", p.role === role ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-primary/8")}>
              <p.icon className="h-4 w-4" /> {p.title}
            </button>
          ))}
        </div>
        <Portal key={role} {...portal} />
      </div>
    </div>
  )
}

function Portal({ role, title, sub, icon: Icon }: (typeof PORTALS)[number]) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState("")
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Icon className="h-5 w-5 text-primary" />{title} sign in</CardTitle>
        <p className="text-xs text-muted-foreground">{sub}</p>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget)
            start(async () => {
              const res = await labSignIn(role, String(fd.get("email")), String(fd.get("password")))
              if (res.error) return setError(res.error)
              setError("")
              router.refresh()
              window.dispatchEvent(new Event("lab-changed"))
            })
          }}
        >
          <div className="space-y-1.5"><Label htmlFor={`${role}-email`}>Email</Label><Input id={`${role}-email`} name="email" type="email" required autoComplete="username" /></div>
          <div className="space-y-1.5"><Label htmlFor={`${role}-password`}>Password</Label><Input id={`${role}-password`} name="password" type="password" required autoComplete="current-password" /></div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={pending}>{pending ? "Signing in…" : `Sign in to ${title} portal`}</Button>
        </form>
      </CardContent>
    </Card>
  )
}
