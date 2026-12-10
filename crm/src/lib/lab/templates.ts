// Lab report formats, transcribed from Lumi Hospital's blank report documents
// (Haematology, Paediatric CBC, Biochemistry, Serology, Urine routine).
// Reference ranges come from those documents only. Where the hospital gave no range, none is shown.

export type SampleGroup = "MALE" | "FEMALE" | "CHILD"
export type Flag = "NORMAL" | "LOW" | "HIGH" | "CRITICAL"

/** One string = same range for everyone. Missing key = hospital gave no range for that group. */
type Ref = string | Partial<Record<SampleGroup, string>>

export interface LabRow {
  name: string
  unit?: string
  ref?: Ref
  /** sub-heading printed above this row */
  heading?: string
  options?: string[]
  /** pre-filled value for qualitative rows */
  initial?: string
}

export interface LabPanel {
  key: string
  department: string
  title: string
  method?: string
  rows: LabRow[]
}

const REACT = ["NON-REACTIVE", "REACTIVE"]
const POSNEG = ["Negative", "Positive"]
const ABSENT = ["Absent", "Present +", "Present ++", "Present +++"]
const TITRE = ["< 1:20", "1:20", "1:40", "1:80", "1:160", "1:320"]

export const LAB_PANELS: LabPanel[] = [
  {
    key: "cbc",
    department: "HAEMATOLOGY",
    title: "Complete Blood Count",
    method: "Automated blood cell counter",
    rows: [
      { name: "Hemoglobin (Hb)", unit: "g/dL", ref: { MALE: "13 - 18", FEMALE: "12 - 16", CHILD: "11.0 - 14.0" } },
      { name: "WBC Count / TC (Total Count)", unit: "Cells/cu mm", ref: { MALE: "4,000 - 11,000", FEMALE: "4,000 - 11,000", CHILD: "4,000 - 13,500" } },
      { heading: "Differential Count (DC)", name: "Neutrophils", unit: "%", ref: { MALE: "40 - 70", FEMALE: "40 - 70", CHILD: "40 - 45" } },
      { name: "Lymphocytes", unit: "%", ref: { MALE: "20 - 45", FEMALE: "20 - 45", CHILD: "25 - 50" } },
      { name: "Eosinophils", unit: "%", ref: "0 - 6" },
      { name: "Monocytes", unit: "%", ref: "2 - 10" },
      { name: "Basophils", unit: "%" },
      { name: "RBC Count (Red Blood Cells)", unit: "millions/cu mm", ref: { MALE: "4.6 - 6.4", FEMALE: "4.3 - 5.7", CHILD: "4.2 - 6.2" } },
      { name: "Platelet Count", unit: "Lakh/cu mm", ref: "1.5 - 4.5" },
      { name: "Haematocrit (PCV)", unit: "%", ref: { MALE: "39 - 54", FEMALE: "36 - 48", CHILD: "36 - 46" } },
      { name: "MCV (Mean Corpuscular Volume)", unit: "fL", ref: "76 - 97" },
      { name: "MCH (Mean Corpuscular Hemoglobin)", unit: "pg", ref: { MALE: "26 - 34", FEMALE: "26 - 34", CHILD: "26 - 36" } },
      { name: "MCHC (Mean Corpuscular Hb Concentration)", unit: "g/dL", ref: "31 - 37" },
    ],
  },
  { key: "esr", department: "HAEMATOLOGY", title: "Erythrocyte Sedimentation Rate", rows: [{ name: "ESR", unit: "mm/hr", ref: "0 - 20" }] },
  {
    key: "blood-group",
    department: "HAEMATOLOGY",
    title: "Blood Grouping",
    rows: [
      { name: "Blood Group", options: ["A", "B", "AB", "O"] },
      { name: "Rh Type", options: ["Positive", "Negative"] },
    ],
  },
  {
    key: "rft",
    department: "BIOCHEMISTRY",
    title: "Renal Function Tests [RFT]",
    rows: [
      { name: "Blood Urea", unit: "mg/dL", ref: { MALE: "18 - 55", FEMALE: "15 - 40" } },
      { name: "Creatinine", unit: "mg/dL", ref: { MALE: "0.6 - 1.5", FEMALE: "0.6 - 1.4" } },
      { name: "Uric Acid", unit: "mg/dL", ref: { MALE: "3.5 - 7.2", FEMALE: "2.6 - 6.0" } },
    ],
  },
  {
    key: "sugar",
    department: "BIOCHEMISTRY",
    title: "Blood Sugar",
    rows: [
      { name: "Random Blood Sugar", unit: "mg/dL", ref: "70 - 140" },
      { name: "Fasting Blood Sugar", unit: "mg/dL", ref: "70 - 110" },
      { name: "Post Prandial Sugar", unit: "mg/dL", ref: "70 - 140" },
    ],
  },
  {
    key: "electrolytes",
    department: "BIOCHEMISTRY",
    title: "Electrolytes",
    rows: [
      { name: "Sodium", unit: "mEq/L", ref: "135 - 145" },
      { name: "Potassium", unit: "mEq/L", ref: "3.5 - 5.5" },
      { name: "Chloride", unit: "mEq/L", ref: "98 - 107" },
    ],
  },
  {
    key: "lft",
    department: "BIOCHEMISTRY",
    title: "Liver Function Tests",
    rows: [
      // The blank format prints "gm/dL" for bilirubin; these ranges are mg/dL values.
      { name: "Total Bilirubin", unit: "mg/dL", ref: "0.1 - 1.2" },
      { name: "Direct Bilirubin", unit: "mg/dL", ref: "0.1 - 0.4" },
      { name: "Indirect Bilirubin", unit: "mg/dL", ref: "0.1 - 1.0" },
      { name: "SGOT / AST", unit: "U/L", ref: "Up to 45" },
      { name: "SGPT / ALT", unit: "U/L", ref: "Up to 45" },
      { name: "Alkaline Phosphatase", unit: "U/L", ref: "35 - 290" },
      { name: "Total Protein", unit: "g/dL", ref: "6.4 - 8.3" },
      { name: "Serum Albumin", unit: "g/dL", ref: "3.4 - 5.0" },
      { name: "Globulin", unit: "g/dL", ref: "2.5 - 3.8" },
      { name: "A/G Ratio", ref: "1.0 - 2.1" },
    ],
  },
  {
    key: "hba1c",
    department: "BIOCHEMISTRY",
    title: "HbA1c",
    rows: [
      { name: "HbA1c", unit: "%", ref: "< 6.5" },
      { name: "Estimated Average Glucose", unit: "mg/dL" },
    ],
  },
  {
    key: "viral",
    department: "SEROLOGY",
    title: "Viral Markers",
    method: "Rapid method",
    rows: [
      { name: "Hepatitis B Surface Antigen (HBsAg)", options: REACT, ref: "NON-REACTIVE" },
      { name: "HIV 1 & 2", options: REACT, ref: "NON-REACTIVE" },
      { name: "Hepatitis C Virus (HCV, Rapid Dot)", options: REACT, ref: "NON-REACTIVE" },
    ],
  },
  { key: "crp", department: "SEROLOGY", title: "C-Reactive Protein", rows: [{ name: "C-Reactive Protein (CRP)", unit: "mg/dL", ref: "< 6.00" }] },
  {
    key: "widal",
    department: "SEROLOGY",
    title: "Widal Test",
    rows: ["S. Typhi Antigen O", "S. Typhi Antigen H", "S. Paratyphi AH", "S. Paratyphi BH"].map((name) => ({ name, options: TITRE, ref: "< 1:80" })),
  },
  {
    key: "dengue",
    department: "SEROLOGY",
    title: "Dengue Test",
    rows: ["Dengue NS1 (Antigen)", "Dengue IgG", "Dengue IgM"].map((name) => ({ name, options: POSNEG, ref: "Negative" })),
  },
  {
    key: "urine",
    department: "CLINICAL PATHOLOGY",
    title: "Urine Routine",
    rows: [
      { heading: "Physical Examination", name: "Volume", unit: "ml" },
      { name: "Colour", ref: "Pale yellow" },
      { name: "Appearance", ref: "Clear" },
      { name: "pH", ref: "4.7 - 7.5" },
      { name: "Specific Gravity", ref: "1.005 - 1.030" },
      { heading: "Chemical Examination", name: "Sugar", options: ABSENT, ref: "Absent" },
      { name: "Albumin", options: ABSENT, ref: "Absent" },
      { name: "Ketone Bodies", options: ABSENT, ref: "Absent" },
      { name: "Bilirubin", options: ABSENT, ref: "Absent" },
      { name: "Urobilinogen", ref: "Normal" },
      { name: "Nitrite", options: ABSENT, ref: "Absent" },
      { heading: "Microscopic Examination", name: "Pus Cells", unit: "/hpf", ref: "< 5" },
      { name: "Leucocytes", unit: "/hpf", ref: "< 5" },
      { name: "Epithelial Cells", unit: "/hpf", ref: "< 5" },
      { name: "RBCs", unit: "/hpf", ref: "< 3" },
      { name: "Casts", initial: "Not seen" },
      { name: "Crystals", initial: "Not seen" },
      { name: "Bacteria", initial: "Absent" },
      { name: "Other", initial: "-" },
    ],
  },
]

export const panelByKey = (key: string | null | undefined) => LAB_PANELS.find((p) => p.key === key)

export function refFor(row: LabRow, group: SampleGroup): string {
  if (!row.ref) return ""
  return typeof row.ref === "string" ? row.ref : (row.ref[group] ?? "")
}

export const GROUP_LABEL: Record<SampleGroup, string> = { MALE: "Male", FEMALE: "Female", CHILD: "Child" }
export const CHILD_AGE_LIMIT = 13

export function defaultGroup(gender: string | null | undefined, age: number | null): SampleGroup {
  if (age !== null && age < CHILD_AGE_LIMIT) return "CHILD"
  return gender === "FEMALE" ? "FEMALE" : "MALE"
}

const num = (s: string) => Number(s.replace(/,/g, "").trim())

/** Compares a typed value with a printed range. Anything it cannot judge is NORMAL. */
export function flagFor(value: string, ref: string): Flag {
  const v = value.trim()
  if (!v || !ref) return "NORMAL"

  const titre = ref.match(/^<\s*1:(\d+)$/)
  if (titre) {
    const m = v.match(/^1:(\d+)$/)
    return m && Number(m[1]) >= Number(titre[1]) ? "HIGH" : "NORMAL"
  }
  // qualitative results: only a positive finding is abnormal
  if (/^(reactive|positive|present)/i.test(v)) return "HIGH"

  const n = num(v)
  if (!Number.isFinite(n)) return "NORMAL"
  const range = ref.match(/^([\d.,]+)\s*-\s*([\d.,]+)$/)
  if (range) return n < num(range[1]) ? "LOW" : n > num(range[2]) ? "HIGH" : "NORMAL"
  const below = ref.match(/^<\s*([\d.,]+)$/)
  if (below) return n >= num(below[1]) ? "HIGH" : "NORMAL"
  const upTo = ref.match(/^up to\s*([\d.,]+)$/i)
  if (upTo) return n > num(upTo[1]) ? "HIGH" : "NORMAL"
  return "NORMAL"
}

const r1 = (n: number) => String(Math.round(n * 10) / 10)

/** Values that follow arithmetically from others. Only fills rows the technician left empty. */
export function derivedValues(panelKey: string, values: Record<string, string>): Record<string, string> {
  const get = (k: string) => (values[k]?.trim() ? num(values[k]) : NaN)
  const out: Record<string, string> = {}
  if (panelKey === "lft") {
    const indirect = get("Total Bilirubin") - get("Direct Bilirubin")
    if (indirect >= 0) out["Indirect Bilirubin"] = r1(indirect)
    const alb = get("Serum Albumin")
    const glob = get("Total Protein") - alb
    if (glob > 0) {
      out["Globulin"] = r1(glob)
      out["A/G Ratio"] = r1(alb / glob)
    }
  }
  if (panelKey === "hba1c") {
    const a = get("HbA1c")
    // ADAG study formula
    if (a > 0) out["Estimated Average Glucose"] = String(Math.round(28.7 * a - 46.7))
  }
  return out
}
