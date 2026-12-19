// Creates the two laboratory logins. Safe to re-run: existing accounts and passwords are kept.
// Passwords come from LUMI_LAB_HEAD_PASSWORD / LUMI_LAB_TECH_PASSWORD, otherwise generated and printed once.
import "dotenv/config"
import { randomBytes, scryptSync } from "node:crypto"
import { PrismaClient } from "../src/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
const DOMAIN = (process.env.LUMI_EMAIL_DOMAIN || "lumihospital.in").trim()

async function main() {
  const accounts = [
    { name: "Dr. Mubeen Ahmed M", email: `labhead@${DOMAIN}`, role: "LAB_HEAD" as const, env: "LUMI_LAB_HEAD_PASSWORD" },
    { name: "Lab Technician", email: `labtech@${DOMAIN}`, role: "LAB_TECHNICIAN" as const, env: "LUMI_LAB_TECH_PASSWORD" },
  ]
  for (const a of accounts) {
    if (await prisma.user.findUnique({ where: { email: a.email } })) {
      console.log(`${a.email}: already exists, password unchanged`)
      continue
    }
    const password = process.env[a.env]?.trim() || randomBytes(9).toString("base64url")
    const salt = randomBytes(16).toString("hex")
    await prisma.user.create({ data: { name: a.name, email: a.email, role: a.role, passwordHash: `${salt}:${scryptSync(password, salt, 64).toString("hex")}` } })
    console.log(`${a.name}: ${a.email}  ${password}`)
  }
}

main().catch((e) => { console.error(e); process.exit(1) }).finally(() => prisma.$disconnect())
