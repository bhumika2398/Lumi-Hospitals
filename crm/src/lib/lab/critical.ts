// The hospital's critical (panic) values. Only these limits are ever critical; they are checked automatically
// whenever results are saved and again when the report is printed.
// Source: the laboratory's "Critical Values" policy sheet (haematology, biochemistry, CSF), reported to the doctor immediately.

export interface CriticalLimit {
  /** the result row this applies to, as named in the report formats (first match wins) */
  name: RegExp
  /** only these report formats; blank means any */
  panels?: string[]
  /** not these report formats */
  not?: string[]
  analyte: string
  unit: string
  department: "HAEMATOLOGY" | "BIOCHEMISTRY" | "CSF ANALYSIS"
  low?: number
  high?: number
  /** inclusive limits (the sheet says ">= 13") */
  inclusive?: boolean
  /** age in days (from, to), for age-dependent limits */
  age?: { from: number; to: number }
  /** the rule as printed on the sheet */
  text: string
}

const BLOOD_SUGAR = /^(random blood sugar|fasting blood sugar|post prandial sugar|glucose)/i

export const CRITICAL_LIMITS: CriticalLimit[] = [
  { name: /^hemoglobin/i, analyte: "Hb", unit: "gm/dL", department: "HAEMATOLOGY", low: 5.5, text: "Less than 5.5" },
  { name: /^(wbc count|total leucocyte count)/i, analyte: "WBC", unit: "cells/cu mm", department: "HAEMATOLOGY", low: 2000, high: 80000, text: "Below 2000 / Above 80000" },
  // the report counts platelets in lakhs/cu mm: 20,000/cu mm is 0.2 lakhs
  { name: /^platelet count/i, analyte: "Platelet count", unit: "Lakhs/cu mm", department: "HAEMATOLOGY", low: 0.2, text: "< 20,000 cells/cu mm (0.2 lakhs)" },
  { name: /^aptt test/i, analyte: "PTT", unit: "Seconds", department: "HAEMATOLOGY", high: 100, text: "> 100" },
  { name: /^inr/i, analyte: "PT/INR", unit: "", department: "HAEMATOLOGY", high: 5, text: "> 5" },
  { name: BLOOD_SUGAR, not: ["csf", "body-fluid"], analyte: "Glucose", unit: "mg/dL", department: "BIOCHEMISTRY", low: 40, high: 500, text: "< 40 or > 500" },
  { name: /^total bilirubin/i, analyte: "Total Bilirubin (1 day)", unit: "mg/dL", department: "BIOCHEMISTRY", high: 8, age: { from: 0, to: 1 }, text: "1 day: > 8" },
  { name: /^total bilirubin/i, analyte: "Total Bilirubin (>1 to 3 days)", unit: "mg/dL", department: "BIOCHEMISTRY", high: 13, inclusive: true, age: { from: 1, to: 3 }, text: ">1 day to 3 days: >= 13" },
  { name: /^total bilirubin/i, analyte: "Total Bilirubin (>3 to <30 days)", unit: "mg/dL", department: "BIOCHEMISTRY", high: 15, inclusive: true, age: { from: 3, to: 30 }, text: ">3 days to <30 days: >= 15" },
  { name: /^(serum )?creatinine/i, analyte: "Serum Creatinine", unit: "mg/dL", department: "BIOCHEMISTRY", high: 8, text: "> 8" },
  { name: /^sodium/i, analyte: "Serum Sodium", unit: "mmol/L", department: "BIOCHEMISTRY", low: 125, high: 160, text: "< 125 or > 160" },
  { name: /^potassium/i, analyte: "Serum Potassium", unit: "mmol/L", department: "BIOCHEMISTRY", low: 2.8, high: 6.8, text: "< 2.8 or > 6.8" },
  { name: /^(serum )?calcium/i, analyte: "Serum Calcium", unit: "mg/dL", department: "BIOCHEMISTRY", low: 6.5, high: 13, text: "< 6.5 or > 13.0" },
  { name: /^blood urea/i, analyte: "Blood Urea", unit: "mg/dL", department: "BIOCHEMISTRY", high: 100, text: "> 100" },
  { name: /^total cell count/i, panels: ["csf"], analyte: "CSF Cell Count (WBC)", unit: "cells/cu mm", department: "CSF ANALYSIS", high: 30, text: "WBC count > 30 (excluding peripheral blood contamination)" },
]

/** Microbiology alert values: these are findings, not numbers, so the lab marks them by hand ("Critical" on the test). */
export const MICROBIOLOGY_ALERTS: [string, string][] = [
  ["Blood cultures", "Positive"],
  ["Stain / culture (joint / sterile fluid)", "Positive (source dependent). Positive (CSF)"],
  ["N. meningitidis", "Positive (sterile body sites)"],
  ["Eye / ocular", "Positive"],
  ["Culture / gram stain (spinal fluids)", "Positive"],
  ["Tissue", "Positive"],
  ["Negative stain", "Positive"],
  ["ZN / acid fast stain", "Acid Fast Bacillus (AFB) positive"],
  ["Hanging drop", "Darting motility"],
  ["Albert stain / culture", "Corynebacterium diphtheriae"],
  ["Positive culture: highly pathogenic organisms", "Bacillus anthracis, Brucella spp., Burkholderia mallei, Burkholderia pseudomallei, Coccidioides immitis, Francisella tularensis, Yersinia pestis, C. diphtheriae, Salmonella typhi, Vibrio cholera, etc."],
]

const num = (v: string) => Number(v.replace(/,/g, "").replace(/^[<>=\s]+/, ""))

export interface CriticalHit { analyte: string; limitText: string; department: string; unit: string }

/** Is this result critical? `ageDays` is the patient's age on the day of the test (null when the date of birth is unknown). */
export function criticalFor(panelKey: string, testName: string, value: string, ageDays: number | null): CriticalHit | null {
  const v = value.trim()
  if (!v || !/^[<>=\s]*[\d.,]+$/.test(v)) return null
  const n = num(v)
  if (!Number.isFinite(n)) return null
  for (const l of CRITICAL_LIMITS) {
    if (!l.name.test(testName)) continue
    if (l.panels && !l.panels.includes(panelKey)) continue
    if (l.not?.includes(panelKey)) continue
    if (l.age) {
      if (ageDays === null) continue
      if (!(ageDays >= l.age.from && (l.age.from === 0 ? ageDays <= l.age.to : ageDays > l.age.from) && ageDays <= l.age.to && (l.age.to < 30 || ageDays < l.age.to))) continue
    }
    const hi = l.high !== undefined && (l.inclusive ? n >= l.high : n > l.high)
    const lo = l.low !== undefined && n < l.low
    if (hi || lo) return { analyte: l.analyte, limitText: l.text, department: l.department, unit: l.unit }
  }
  return null
}
