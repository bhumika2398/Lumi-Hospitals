import "server-only"
import { createHash } from "crypto"
import { prisma } from "@/lib/prisma"

type Db = Pick<typeof prisma, "labAudit">

/** Append one row to the tamper-evident trail. Each row's hash covers the previous row's hash. */
export async function writeAudit(db: Db, e: { module: "INVENTORY" | "QC"; action: string; entity: string; entityId: string; actor: string; detail?: string }) {
  const prev = await db.labAudit.findFirst({ orderBy: { seq: "desc" }, select: { hash: true } })
  const prevHash = prev?.hash ?? ""
  const createdAt = new Date()
  const detail = e.detail ?? ""
  const hash = createHash("sha256").update([prevHash, e.module, e.action, e.entity, e.entityId, e.actor, detail, createdAt.toISOString()].join("|")).digest("hex")
  await db.labAudit.create({ data: { ...e, detail, prevHash, hash, createdAt } })
}

/** Re-walks the chain; returns the first broken sequence number, or null if intact. */
export async function verifyAuditChain() {
  const rows = await prisma.labAudit.findMany({ orderBy: { seq: "asc" } })
  let prev = ""
  for (const r of rows) {
    const h = createHash("sha256").update([prev, r.module, r.action, r.entity, r.entityId, r.actor, r.detail, r.createdAt.toISOString()].join("|")).digest("hex")
    if (r.prevHash !== prev || r.hash !== h) return { ok: false as const, brokenAt: r.seq, total: rows.length }
    prev = r.hash
  }
  return { ok: true as const, brokenAt: null, total: rows.length }
}
