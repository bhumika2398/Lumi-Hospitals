// The Lumi test menu and its rates. Safe to re-run: it sets each listed test to the menu price.
import "dotenv/config"
import { PrismaClient } from "../src/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"
import { LAB_PANELS } from "../src/lib/lab/templates"

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })

// [format key, rate], in the order of the printed menu
const MENU: [string, number][] = [
  ["aec", 250], ["albumin", 150], ["alp", 150], ["alt", 150], ["aso", 150], ["ast", 150], ["bili-total", 150], ["bili-direct", 150], ["bt", 150], ["blood-group", 150],
  ["cbc", 350], ["chikungunya", 1000], ["cholesterol", 200], ["ct", 125], ["creatinine", 200], ["crp", 600], ["dc", 150], ["dengue", 1200], ["esr", 150], ["electrolytes", 600],
  ["fbs", 50], ["hba1c", 600], ["hbsag", 400], ["hcv", 700], ["hdl", 300], ["hb", 100], ["hiv", 600], ["ldl", 350], ["lft", 750], ["lipid", 700],
  ["malaria-rapid", 450], ["malaria-smear", 200], ["smear", 250], ["platelet", 150], ["ppbs", 50], ["ra", 650], ["rbs", 50], ["rft", 900], ["t3", 250], ["t4", 250],
  ["tc", 150], ["protein", 150], ["tg", 300], ["troponin", 1000], ["tsh", 350], ["typhidot", 650], ["urea", 200], ["uric-acid", 250], ["urine-albumin", 100], ["urine-ketones", 100],
  ["upt", 150], ["urine", 150], ["urine-sugar", 50], ["vdrl", 450], ["widal", 200], ["wbc", 100], ["rbc", 100], ["stool-ob", 200],
]
// replaced by the menu entries above
const RETIRED = ["Absolute Eosinophil Count", "Troponin - I Quantitative", "Cholesterol", "HDL Cholesterol"]

// The outsourced tests (sent to outside labs) and their MRP, exactly as on the hospital's list. They live in their own rate category.
const OUTSOURCED: [string, number][] = [
  ["ABG", 1200], ["Ammonia", 1000], ["Amylase", 400], ["APTT", 550], ["Biopsy Extra Large", 4500], ["Biopsy Large", 2400], ["Biopsy Medium", 1400], ["Biopsy Small", 700],
  ["CA - 125", 1400], ["Calcium", 250], ["Estradiol", 900], ["Folic Acid", 650], ["FSH", 750], ["FT3", 550], ["FT4", 550], ["Hb Electrophoresis", 1200], ["HbA1c", 600],
  ["Iron Profile", 1700], ["Iron Serum + TIBC", 600], ["LDH", 550], ["LH", 600], ["Lipase", 500], ["Magnesium", 700], ["Prolactin", 600], ["PT INR", 500],
  ["Pus Culture", 600], ["Sputum Culture", 650], ["Stool Examination", 200], ["T3", 250], ["T4", 250], ["Thyroid Profile", 550], ["TSH", 350], ["Urine Culture", 550], ["Vitamin B12", 1000], ["Vitamin D", 1450],
]

async function main() {
  for (const [key, price] of MENU) {
    const panel = LAB_PANELS.find((p) => p.key === key)
    if (!panel) throw new Error(`No report format for ${key}`)
    const where = { category_name: { category: "LAB", name: panel.title } }
    await prisma.rateItem.upsert({ where, create: { category: "LAB", name: panel.title, group: panel.department, price }, update: { price, active: true, group: panel.department } })
  }
  // earlier versions kept these inside the LAB category
  await prisma.rateItem.deleteMany({ where: { category: "LAB", group: "OUTSOURCED" } })
  for (const [name, price] of OUTSOURCED) {
    await prisma.rateItem.upsert({ where: { category_name: { category: "OUTSOURCED", name } }, create: { category: "OUTSOURCED", name, group: "OUTSOURCED", price }, update: { price, active: true } })
  }
  console.log(`${OUTSOURCED.length} outsourced tests priced`)
  await prisma.rateItem.updateMany({ where: { category: "LAB", name: { in: RETIRED } }, data: { active: false } })
  console.log(`${MENU.length} tests priced from the Lumi menu`)
}

main().catch((e) => { console.error(e); process.exit(1) }).finally(() => prisma.$disconnect())
