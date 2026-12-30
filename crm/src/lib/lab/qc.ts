// Quality Control logic. Pure rules + derived status. Nothing here stores a status label:
// the status of an analyte is always computed from results, configured rules, reviews and holds.

export const DEFAULT_RULES = ["1-3s", "2-2s", "R-4s", "4-1s", "10x"]
export const DEFAULT_WARN = ["1-2s"]

export const sdiOf = (observed: number, mean: number, sd: number) => (sd > 0 ? (observed - mean) / sd : 0)

export type SeriesPoint = { sdi: number; runLabel?: string }

/** Evaluate the newest point against earlier points (oldest→newest, newest last). */
export function evaluateWestgard(series: SeriesPoint[], rules: string[], warn: string[]) {
  const z = series.map((p) => p.sdi)
  const n = z.length
  const last = z[n - 1] ?? 0
  const sameSide = (k: number, min: number) => n >= k && z.slice(n - k).every((v) => (last >= 0 ? v > min : v < -min))
  const test: Record<string, () => boolean> = {
    "1-3s": () => Math.abs(last) > 3,
    "1-2s": () => Math.abs(last) > 2,
    "2-2s": () => sameSide(2, 2),
    "4-1s": () => sameSide(4, 1),
    "10x": () => n >= 10 && z.slice(n - 10).every((v) => (last >= 0 ? v > 0 : v < 0)),
    "R-4s": () => {
      const run = series[n - 1]?.runLabel
      if (!run) return false
      const peers = series.filter((p) => p.runLabel === run).map((p) => p.sdi)
      return peers.length > 1 && Math.max(...peers) - Math.min(...peers) > 4
    },
  }
  const hit = (list: string[]) => list.filter((r) => test[r]?.())
  const violations = hit(rules)
  return { violations, warnings: violations.length ? [] : hit(warn) }
}

export type QcStatus = "IN_CONTROL" | "WARNING" | "PENDING_REVIEW" | "FAILED" | "ON_HOLD" | "DUE" | "NO_DATA"

export type StatusInput = {
  latest: { id: string; violations: string; warnings: string; createdAt: Date } | null
  decision: "ACCEPT" | "REJECT" | "OVERRIDE" | null // newest review of the latest result
  activeHold: boolean
  frequencyHours: number
  now?: Date
}

/** Derived QC status — a function of data, never a stored/editable label. */
export function deriveQcStatus(i: StatusInput): QcStatus {
  if (i.activeHold) return "ON_HOLD"
  if (!i.latest) return "NO_DATA"
  const failed = !!i.latest.violations
  if (failed && i.decision !== "OVERRIDE") return "FAILED"
  if (i.decision === "REJECT") return "FAILED"
  const ageH = ((i.now ?? new Date()).getTime() - i.latest.createdAt.getTime()) / 36e5
  if (!i.decision) return "PENDING_REVIEW"
  if (ageH > i.frequencyHours) return "DUE"
  return i.latest.warnings ? "WARNING" : "IN_CONTROL"
}

export const STATUS_LABEL: Record<QcStatus, string> = {
  IN_CONTROL: "In control", WARNING: "Warning", PENDING_REVIEW: "Awaiting review", FAILED: "Failed",
  ON_HOLD: "On hold", DUE: "QC due", NO_DATA: "No data",
}
export const RULE_TEXT: Record<string, string> = {
  "1-3s": "One result beyond ±3 SD (random error)",
  "1-2s": "One result beyond ±2 SD (warning only)",
  "2-2s": "Two consecutive results beyond 2 SD on the same side (systematic error)",
  "R-4s": "Two results in one run differ by more than 4 SD (random error)",
  "4-1s": "Four consecutive results beyond 1 SD on the same side (systematic error)",
  "10x": "Ten consecutive results on the same side of the mean (systematic error)",
}
