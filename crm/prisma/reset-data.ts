// DELETES all patient, billing, stock and activity records so the CRM starts clean.
// Kept: staff logins, doctors and their hours, services, rate card, staff directory, website content.
// Cannot be undone: take a database backup first.
//   LUMI_CONFIRM_RESET=yes npm run db:reset-data
import "dotenv/config"
import { PrismaClient } from "../src/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"

async function main() {
  const host = new URL(process.env.DATABASE_URL || "postgresql://unset").hostname
  if (process.env.LUMI_CONFIRM_RESET !== "yes") {
    console.error(`This deletes every patient, bill and stock record in the database on "${host}".`)
    console.error("Back it up, then run again with LUMI_CONFIRM_RESET=yes")
    process.exit(1)
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
  const tables = ["Patient", "Tag", "InventoryItem", "Expense", "CashSession", "AuditLog", "Announcement", "DoctorLeave", "DoctorTemplate", "Attachment", "Counter"]
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables.map((t) => `"${t}"`).join(", ")} CASCADE`)
  await prisma.$disconnect()
  console.log(`Cleared all records on "${host}". Next: npm run db:seed:lumi, then optionally npm run db:seed:demo`)
}

main().catch((e) => { console.error(e); process.exit(1) })
