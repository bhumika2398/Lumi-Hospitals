import { type LucideIcon } from "lucide-react"
import Link from "next/link"
import { cn } from "@/lib/utils"

type Tone = "default" | "info" | "accent" | "warning" | "danger" | "success"

/** Soft clinical colours, one per kind of figure. Defined in globals.css. */
const tones: Record<Tone, string> = {
  default: "tint-blue",
  info: "tint-teal",
  accent: "tint-violet",
  success: "tint-green",
  warning: "tint-amber",
  danger: "tint-rose",
}

/** KPI tile: the label wraps instead of truncating, and it can link through. */
export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "default",
  hint,
  href,
}: {
  label: string
  value: number | string
  icon: LucideIcon
  tone?: Tone
  hint?: string
  href?: string
}) {
  const body = (
    <div
      data-slot="card"
      className={cn(
        "tint flex h-full flex-col justify-between gap-2 rounded-xl p-3 transition-transform",
        tones[tone],
        href && "hover:-translate-y-0.5"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium leading-snug text-muted-foreground">{label}</p>
        <span className="tint-icon rounded-lg p-1.5">
          <Icon className="h-4 w-4" aria-hidden />
        </span>
      </div>
      <div>
        <p className="text-2xl font-semibold leading-none tracking-tight tabular-nums">{value}</p>
        {hint && <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  )
  return href ? (
    <Link href={href} className="block h-full">
      {body}
    </Link>
  ) : (
    body
  )
}
