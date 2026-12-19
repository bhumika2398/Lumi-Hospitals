// The Lumi test menu and its rates. Safe to re-run: it sets each listed test to the menu price.
import "dotenv/config"
import { PrismaClient } from "../src/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"
import { LAB_PANELS } from "../src/lib/lab/templates"

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })

// [format key, rate], in the order of the printed menu
const MENU: [string, number][] = [
  ["aec", 220], ["albumin", 150], ["alp", 150], ["alt", 175], ["aso", 800], ["ast", 175], ["bili-total", 175], ["bili-direct", 175], ["bt", 125], ["blood-group", 125],
  ["cbc", 350], ["chikungunya", 600], ["cholesterol", 200], ["ct", 125], ["creatinine", 200], ["crp", 600], ["dc", 150], ["dengue", 700], ["esr", 150], ["electrolytes", 600],
  ["fbs", 50], ["hba1c", 550], ["hbsag", 300], ["hcv", 600], ["hdl", 300], ["hb", 100], ["hiv", 300], ["ldl", 200], ["lft", 700], ["lipid", 700],
  ["malaria-rapid", 450], ["malaria-smear", 200], ["smear", 220], ["platelet", 150], ["ppbs", 50], ["ra", 650], ["rbs", 50], ["rft", 650], ["t3", 250], ["t4", 250],
  ["tc", 150], ["protein", 150], ["tg", 300], ["troponin", 500], ["tsh", 350], ["typhidot", 650], ["urea", 200], ["uric-acid", 250], ["urine-albumin", 100], ["urine-ketones", 100],
  ["upt", 150], ["urine", 150], ["urine-sugar", 50], ["vdrl", 450], ["widal", 150],
]
// replaced by the menu entries above
const RETIRED = ["Absolute Eosinophil Count", "Troponin - I Quantitative"]

async function main() {
  for (const [key, price] of MENU) {
    const panel = LAB_PANELS.find((p) => p.key === key)
    if (!panel) throw new Error(`No report format for ${key}`)
    const where = { category_name: { category: "LAB", name: panel.title } }
    await prisma.rateItem.upsert({ where, create: { category: "LAB", name: panel.title, group: panel.department, price }, update: { price, active: true, group: panel.department } })
  }
  await prisma.rateItem.updateMany({ where: { category: "LAB", name: { in: RETIRED } }, data: { active: false } })
  console.log(`${MENU.length} tests priced from the Lumi menu`)
}

main().catch((e) => { console.error(e); process.exit(1) }).finally(() => prisma.$disconnect())
