// Lab report formats, transcribed from Lumi Hospital's blank report documents
// (Haematology, Paediatric CBC, Biochemistry, Serology, Urine routine).
// Reference ranges come from those documents only. Where the hospital gave no range, none is shown.

export type SampleGroup = "MALE" | "FEMALE" | "CHILD" | "NEWBORN" | "INFANT"
export type Flag = "NORMAL" | "LOW" | "HIGH" | "CRITICAL"

/** One string = same range for everyone. Missing key = hospital gave no range for that group. */
type Ref = string | Partial<Record<SampleGroup, string>>

export interface Band {
  from: number
  to: number
  male?: string
  female?: string
}
/** age in whole years to days */
const yrs = (y: number) => Math.round(y * 365.25)
const both2 = (from: number, to: number, range: string): Band => ({ from, to, male: range, female: range })

export interface LabRow {
  name: string
  unit?: string
  ref?: Ref
  /** sub-heading printed above this row */
  heading?: string
  options?: string[]
  method?: string
  /** pre-filled value for qualitative rows */
  initial?: string
  /** age-banded ranges (age in days, from inclusive, to exclusive); used when the patient's age and sex are known */
  bands?: Band[]
  /** the test name (not the value) is printed in bold on the report, e.g. WBC and platelets in the blood count */
  bold?: boolean
  /** printed under the reference column instead of the plain range (one line per category, e.g. normal / borderline) */
  refNote?: string | { MALE: string; FEMALE: string }
  /** a drop-down that also accepts typed text */
  editable?: boolean
}

export interface LabPanel {
  key: string
  department: string
  title: string
  method?: string
  rows: LabRow[]
  sample?: string
  /** test menu group, e.g. Liver Function */
  group?: string
  /** interpretation text printed under the results */
  notes?: string
  /** paragraph reports (smear, culture, histopathology): pick a format, then edit the text */
  narrative?: Record<string, string>
}

const REACT = ["Non-reactive", "Reactive"]
const POSNEG = ["Negative", "Positive"]
const ABSENT = ["Absent", "Present +", "Present ++", "Present +++"]
const CHEM = ["Negative", "Trace", ...ABSENT]
const HPF = ["Nil", "0-1", "1-2", "2-3", "3-4", "4-5", "5-6", "6-8", "8-10", "10-15", "Plenty"]
const SEEN = ["Nil", "Not seen"]
const TITRE = ["< 1:20", "1:20", "1:40", "1:80", "1:160", "1:320"]

// ALP, Mayo Clinic Laboratories (children); adults from the hospital's list (40 - 130 male, 35 - 105 female)
const ALP_BANDS: Band[] = [
  { from: 0, to: 15, male: "83 - 248", female: "83 - 248" },
  { from: 15, to: yrs(1), male: "122 - 469", female: "122 - 469" },
  { from: yrs(1), to: yrs(10), male: "142 - 335", female: "142 - 335" },
  { from: yrs(10), to: yrs(13), male: "129 - 417", female: "129 - 417" },
  { from: yrs(13), to: yrs(15), male: "116 - 468", female: "57 - 254" },
  { from: yrs(15), to: yrs(17), male: "82 - 331", female: "50 - 117" },
  { from: yrs(17), to: yrs(19), male: "55 - 149", female: "35 - 105" },
  { from: yrs(19), to: Infinity, male: "40 - 130", female: "35 - 105" },
]
// Bilirubin, Mayo Clinic Laboratories
const BILI_TOTAL_BANDS: Band[] = [
  both2(0, 7, "See bilitool.org (age in hours)"),
  both2(7, 15, "0.0 - 14.9"),
  both2(15, yrs(18), "0.0 - 1.0"),
  both2(yrs(18), Infinity, "0.0 - 1.2"),
]
const BILI_DIRECT_BANDS: Band[] = [both2(0, yrs(1), "Not established under 12 months"), both2(yrs(1), Infinity, "0.0 - 0.3")]

// Mayo Clinic Laboratories age bands (used for haemoglobin only; every other blood count range is the hospital's own list)
// Mayo Clinic Laboratories age bands (age tokens: d days, w weeks, m months, y years), male and female
const AGE = (t: string) => { const n = Number(t.slice(0, -1)); const u = t.slice(-1); return u === "d" ? n : u === "w" ? n * 7 : u === "m" ? Math.round(n * 30.4375) : yrs(n) }
function mayo(m: [string, string][], f: [string, string][]): Band[] {
  const pts = [...new Set([...m, ...f].map(([t]) => AGE(t)))].sort((a, b) => a - b)
  const at = (list: [string, string][], day: number) => [...list].reverse().find(([t]) => AGE(t) <= day)?.[1]
  return pts.map((from, i) => ({ from, to: pts[i + 1] ?? Infinity, male: at(m, from), female: at(f, from) }))
}
const HB_BANDS = kids(
  [["0d", "13.9 - 19.1"], ["15d", "10.0 - 15.3"], ["5w", "8.9 - 12.7"], ["8w", "9.6 - 12.4"], ["6m", "10.1 - 12.5"], ["24m", "10.2 - 12.7"], ["3y", "11.4 - 14.3"]],
  [["0d", "13.4 - 20.0"], ["15d", "10.8 - 14.6"], ["5w", "9.2 - 11.4"], ["8w", "9.9 - 12.4"], ["6m", "10.2 - 12.7"], ["3y", "11.4 - 14.3"]],
  "13.2 - 16.6", "11.6 - 15.0",
)

/** Mayo ranges for young children only (birth to 5 years); from 6 years the hospital's own (adult) range applies. */
function kids(m: [string, string][], f: [string, string][], adultM: string, adultF: string): Band[] {
  const young = (l: [string, string][]) => l.filter(([t]) => AGE(t) < yrs(6))
  return mayo([...young(m), ["6y", adultM]], [...young(f), ["6y", adultF]])
}
const RBC_KIDS = kids(
  [["0d", "4.10 - 5.55"], ["15d", "3.16 - 4.63"], ["5w", "3.02 - 4.22"], ["8w", "3.43 - 4.80"], ["6m", "4.03 - 5.07"], ["24m", "3.89 - 4.97"], ["3y", "4.00 - 5.10"], ["6y", "4.10 - 5.20"], ["11y", "4.20 - 5.30"], ["15y", "4.30 - 5.70"]],
  [["0d", "4.12 - 5.74"], ["15d", "3.32 - 4.80"], ["5w", "2.93 - 3.87"], ["8w", "3.45 - 4.75"], ["6m", "3.97 - 5.01"], ["24m", "3.84 - 4.92"], ["3y", "4.00 - 5.10"], ["6y", "4.10 - 5.20"], ["11y", "4.10 - 5.10"], ["15y", "3.80 - 5.00"]],
  "4.6 - 6.4", "4.3 - 5.7",
)
const HCT_KIDS = kids(
  [["0d", "39.8 - 53.6"], ["15d", "30.5 - 45.0"], ["5w", "26.8 - 37.5"], ["8w", "28.6 - 37.2"], ["6m", "30.8 - 37.8"], ["24m", "31.0 - 37.7"], ["3y", "34 - 42"], ["8y", "35 - 43"], ["12y", "38 - 47"], ["16y", "40 - 50"]],
  [["0d", "39.6 - 57.2"], ["15d", "32.0 - 44.5"], ["5w", "27.7 - 35.1"], ["8w", "29.5 - 37.1"], ["6m", "30.9 - 37.9"], ["24m", "31.2 - 37.8"], ["3y", "34 - 42"], ["8y", "35 - 43"]],
  "40 - 52", "36 - 47",
)
const MCV_KIDS = kids(
  [["0d", "91.3 - 103.1"], ["15d", "89.4 - 99.7"], ["5w", "84.3 - 94.2"], ["8w", "74.1 - 87.5"], ["6m", "69.5 - 81.7"], ["24m", "71.3 - 84.0"], ["3y", "77.2 - 89.5"], ["6y", "77.8 - 91.1"], ["12y", "79.9 - 93.0"], ["15y", "82.5 - 98.0"]],
  [["0d", "92.7 - 106.4"], ["15d", "90.1 - 103.0"], ["5w", "83.4 - 96.4"], ["8w", "74.8 - 88.3"], ["6m", "71.3 - 82.6"], ["24m", "72.3 - 85.0"], ["3y", "77.2 - 89.5"], ["6y", "77.8 - 91.1"], ["12y", "79.9 - 93.0"], ["15y", "82.5 - 98.0"]],
  "80 - 100", "80 - 100",
)
// WBC in cells/cu mm (Mayo gives x10(9)/L)
const WBC_KIDS = kids(
  [["0d", "8,000 - 15,400"], ["15d", "7,800 - 15,900"], ["5w", "8,100 - 15,000"], ["8w", "6,500 - 13,300"], ["6m", "6,000 - 13,500"], ["24m", "5,100 - 13,400"], ["3y", "4,400 - 12,900"], ["6y", "3,800 - 10,400"]],
  [["0d", "8,200 - 14,600"], ["15d", "8,400 - 14,400"], ["5w", "7,100 - 14,700"], ["8w", "6,000 - 13,300"], ["6m", "6,500 - 13,000"], ["24m", "4,900 - 13,200"], ["3y", "4,400 - 12,900"], ["6y", "3,800 - 10,400"]],
  "4,000 - 11,000", "4,000 - 11,000",
)
// platelets in lakhs/cu mm
const PLT_KIDS = kids(
  [["0d", "2.18 - 4.19"], ["15d", "2.48 - 5.86"], ["5w", "2.29 - 5.62"], ["8w", "2.44 - 5.29"], ["6m", "2.06 - 4.45"], ["24m", "2.02 - 4.03"], ["3y", "1.87 - 4.45"], ["6y", "1.87 - 4.00"], ["10y", "1.77 - 3.81"], ["14y", "1.39 - 3.20"]],
  [["0d", "1.44 - 4.49"], ["15d", "2.79 - 5.71"], ["5w", "3.31 - 5.97"], ["8w", "2.47 - 5.80"], ["6m", "2.14 - 4.59"], ["24m", "1.89 - 3.94"], ["3y", "1.87 - 4.45"], ["6y", "1.87 - 4.00"], ["10y", "1.77 - 3.81"], ["14y", "1.58 - 3.62"]],
  "1.5 - 4.5", "1.5 - 4.5",
)

const LIPID_NOTE = {
  total: "Desirable: < 200\nBorderline high: 200 - 239\nHigh: >= 240",
  tg: "Normal: < 150\nBorderline high: 150 - 199\nHigh: 200 - 499\nVery high: >= 500",
  hdl: { MALE: "Low: < 40\nOptimal: >= 60", FEMALE: "Low: < 50\nOptimal: >= 60" },
  ldl: "Optimal: < 100\nNear optimal: 100 - 129\nBorderline high: 130 - 159\nHigh: 160 - 189\nVery high: >= 190",
  nonHdl: "Optimal: < 130\nNear optimal: 130 - 159\nBorderline high: 160 - 189\nHigh: 190 - 219\nVery high: >= 220",
}

const both = (male: string, female: string): Ref => ({ MALE: male, FEMALE: female })
const one = (key: string, department: string, title: string, row: Omit<LabRow, "name"> & { name?: string }, sample?: string): LabPanel => ({ key, department, title, sample, rows: [{ name: title, ...row }] })
const many = (key: string, department: string, title: string, rows: LabRow[], sample?: string): LabPanel => ({ key, department, title, rows, sample })
const BIO = "BIOCHEMISTRY"
const HAEM = "HAEMATOLOGY"
const SERO = "SEROLOGY"
const PATH = "CLINICAL PATHOLOGY"

/** Tests on the Lumi test menu that are booked on their own. */
const SINGLE_TESTS: LabPanel[] = [
  one("aec", HAEM, "AEC", { name: "Absolute Eosinophil Count", method: "Automated cell counter", unit: "Cells/cu mm", ref: "40 - 440" }),
  one("albumin", BIO, "Albumin", { name: "Serum Albumin", method: "Bromocresol green", unit: "g/dL", ref: "3.4 - 5.0" }),
  one("alp", BIO, "ALP", { name: "Alkaline Phosphatase", method: "pNPP-AMP Buffer", unit: "U/L", ref: both("40 - 130", "35 - 105"), bands: ALP_BANDS }),
  one("alt", BIO, "ALT", { name: "SGPT / ALT", method: "IFCC", unit: "U/L", ref: both("7 - 40", "7 - 35") }),
  one("aso", SERO, "ASO", { name: "Anti Streptolysin O (ASO)", method: "Latex agglutination", unit: "IU/mL", ref: "< 200" }),
  one("ast", BIO, "AST", { name: "SGOT / AST", method: "IFCC", unit: "U/L", ref: both("10 - 40", "10 - 35") }),
  one("bili-total", BIO, "Bilirubin Total", { name: "Total Bilirubin", method: "DCA", unit: "mg/dL", ref: { MALE: "0.0 - 1.2", FEMALE: "0.0 - 1.2", CHILD: "0.0 - 1.0" }, bands: BILI_TOTAL_BANDS }),
  one("bili-direct", BIO, "Bilirubin Direct", { name: "Direct Bilirubin", method: "DCA", unit: "mg/dL", ref: { MALE: "0.0 - 0.3", FEMALE: "0.0 - 0.3", CHILD: "0.0 - 0.3" }, bands: BILI_DIRECT_BANDS }),
  one("bt", HAEM, "Bleeding Time", { method: "Duke / Ivy", unit: "minutes/seconds", ref: "2 - 7" }),
  one("chikungunya", SERO, "Chikungunya", { name: "Chikungunya IgM", options: POSNEG, ref: "Negative" }),
  one("cholesterol", BIO, "Total Cholesterol", { name: "Total Cholesterol", method: "CHOD-PAP", unit: "mg/dL", ref: "< 200", refNote: LIPID_NOTE.total }),
  one("ct", HAEM, "Clotting Time", { method: "Capillary tube", unit: "minutes/seconds", ref: "4 - 9" }),
  one("creatinine", BIO, "Creatinine", { method: "Mod.Jaffe", unit: "mg/dL", ref: both("0.6 - 1.3", "0.6 - 1.1") }),
  many("dc", HAEM, "DC", [
    { name: "Neutrophils", method: "Calculated", unit: "%", ref: { MALE: "40 - 70", FEMALE: "40 - 70", CHILD: "40 - 45", NEWBORN: "40 - 80", INFANT: "20 - 45" } },
    { name: "Lymphocytes", method: "Calculated", unit: "%", ref: { MALE: "20 - 40", FEMALE: "20 - 40", CHILD: "25 - 50", NEWBORN: "20 - 40", INFANT: "45 - 75" } },
    { name: "Eosinophils", method: "Calculated", unit: "%", ref: { MALE: "1 - 6", FEMALE: "1 - 6", CHILD: "0 - 6", NEWBORN: "0 - 6", INFANT: "0 - 6" } },
    { name: "Monocytes", method: "Calculated", unit: "%", ref: { MALE: "2 - 8", FEMALE: "2 - 8", CHILD: "2 - 10", NEWBORN: "2 - 12", INFANT: "2 - 10" } },
    { name: "Basophils", method: "Calculated", unit: "%", ref: "0 - 1" },
  ]),
  one("fbs", BIO, "FBS", { name: "Fasting Blood Sugar", method: "GOD-PAP", unit: "mg/dL", ref: "70 - 99" }, "Plasma"),
  one("hdl", BIO, "HDL", { name: "HDL Cholesterol", method: "Phosphotungstate precipitation", unit: "mg/dL", ref: both(">= 40", ">= 50"), refNote: LIPID_NOTE.hdl }),
  one("hb", HAEM, "Hemoglobin", { method: "Colorimetric", unit: "g/dL", bands: HB_BANDS, ref: { MALE: "13.2 - 16.6", FEMALE: "11.6 - 15.0", CHILD: "11.0 - 14.0", NEWBORN: "14 - 22", INFANT: "9.5 - 14.0" } }),
  one("ldl", BIO, "LDL", { name: "LDL Cholesterol", method: "Friedewald (calculated)", unit: "mg/dL", ref: "< 100", refNote: LIPID_NOTE.ldl }),
  many("lipid", BIO, "Lipid Profile", [
    { name: "Total Cholesterol", method: "CHOD-PAP", unit: "mg/dL", ref: "< 200", refNote: LIPID_NOTE.total },
    { name: "Triglycerides", method: "GPO-PAP", unit: "mg/dL", ref: "< 150", refNote: LIPID_NOTE.tg },
    { name: "HDL Cholesterol", method: "Phosphotungstate precipitation", unit: "mg/dL", ref: both(">= 40", ">= 50"), refNote: LIPID_NOTE.hdl },
    { name: "LDL Cholesterol", method: "Friedewald (calculated)", unit: "mg/dL", ref: "< 100", refNote: LIPID_NOTE.ldl },
    { name: "VLDL Cholesterol", method: "Calculated", unit: "mg/dL", ref: "5 - 40" },
    { name: "Non-HDL Cholesterol", method: "Calculated", unit: "mg/dL", ref: "< 130", refNote: LIPID_NOTE.nonHdl },
    { name: "Total Cholesterol / HDL Ratio", method: "Calculated", ref: "< 5.0" },
  ]),
  one("malaria-rapid", SERO, "Malaria Rapid", { name: "Malaria Antigen", options: ["Negative", "Positive P. vivax", "Positive P. falciparum", "Positive mixed"], ref: "Negative" }, "Whole blood"),
  one("malaria-smear", HAEM, "Malaria Smear", { name: "Malarial Parasite", options: ["Not seen", "Seen P. vivax", "Seen P. falciparum", "Seen mixed"], ref: "Not seen" }),
  one("platelet", HAEM, "Platelet Count", { bold: true, method: "Electrical impedance", unit: "Lakhs/cu mm", bands: PLT_KIDS, ref: "1.5 - 4.5" }),
  one("ppbs", BIO, "PPBS", { name: "Post Prandial Sugar", method: "GOD-PAP", unit: "mg/dL", ref: "< 140" }, "Plasma"),
  one("ra", SERO, "RA", { name: "Rheumatoid Factor (RA)", method: "Latex agglutination", unit: "IU/mL", ref: "< 20" }),
  one("wbc", HAEM, "WBC Count", { bold: true, name: "WBC Count (Total Leucocyte Count)", method: "Flow cytometry", unit: "Cells/cu mm", bands: WBC_KIDS, ref: { MALE: "4,000 - 11,000", FEMALE: "4,000 - 11,000", CHILD: "4,000 - 13,500", NEWBORN: "9,000 - 30,000", INFANT: "6,000 - 17,500" } }),
  one("rbc", HAEM, "RBC Count", { method: "Electrical impedance", unit: "millions/cu mm", bands: RBC_KIDS, ref: { MALE: "4.6 - 6.4", FEMALE: "4.3 - 5.7", CHILD: "4.2 - 6.2", NEWBORN: "4.0 - 6.6", INFANT: "3.1 - 5.5" } }),
  one("rbs", BIO, "RBS", { name: "Random Blood Sugar", method: "GOD-PAP", unit: "mg/dL", ref: "70 - 140" }, "Plasma"),
  one("stool-ob", PATH, "Stool Occult Blood", { options: POSNEG, ref: "Negative" }, "Stool"),
  one("t3", BIO, "T3", { name: "T3 (Triiodothyronine)", method: "Chemiluminescence immunoassay (CLIA)", unit: "ng/mL", ref: "0.8 - 2.0" }),
  one("t4", BIO, "T4", { name: "T4 (Thyroxine)", method: "Chemiluminescence immunoassay (CLIA)", unit: "ug/dL", ref: "5.2 - 12.7" }),
  one("tc", HAEM, "TC", { name: "Total Leucocyte Count", method: "Flow cytometry", unit: "Cells/cu mm", bands: WBC_KIDS, ref: { MALE: "4,000 - 11,000", FEMALE: "4,000 - 11,000", CHILD: "4,000 - 13,500", NEWBORN: "9,000 - 30,000", INFANT: "6,000 - 17,500" } }),
  one("protein", BIO, "Total Protein", { method: "Biuret", unit: "g/dL", ref: "6.4 - 8.3" }),
  one("tg", BIO, "Triglycerides", { method: "GPO-PAP", unit: "mg/dL", ref: "< 150", refNote: LIPID_NOTE.tg }),
  one("troponin", SERO, "Troponin I", { options: POSNEG, ref: "Negative" }),
  one("tsh", BIO, "TSH", { method: "Chemiluminescence immunoassay (CLIA)", unit: "mIU/L", ref: "0.4 - 4.5" }),
  many("typhidot", SERO, "Typhidot IgG and IgM", [{ name: "Typhidot IgG", options: POSNEG, ref: "Negative" }, { name: "Typhidot IgM", options: POSNEG, ref: "Negative" }]),
  one("urea", BIO, "Urea", { name: "Blood Urea", method: "Urease/GLDH", unit: "mg/dL", ref: both("18 - 55", "15 - 40") }),
  one("uric-acid", BIO, "Uric Acid", { method: "Uricase/PAP", unit: "mg/dL", ref: both("3.4 - 7.0", "2.4 - 6.0") }),
  one("urine-albumin", PATH, "Urine Albumin", { options: CHEM, ref: "Absent" }, "Urine"),
  one("urine-ketones", PATH, "Urine Ketones", { name: "Urine Ketone Bodies", options: CHEM, ref: "Absent" }, "Urine"),
  one("upt", PATH, "Urine Pregnancy Test", { options: POSNEG, ref: "Negative" }, "Urine"),
  one("urine-sugar", PATH, "Urine Sugar", { options: CHEM, ref: "Absent" }, "Urine"),
  many("csf", PATH, "CSF Analysis", [
    { heading: "Physical Examination", name: "Volume", unit: "ml" },
    { name: "Colour", editable: true, options: ["Colourless", "Straw", "Pale yellow", "Yellow", "Xanthochromic", "Red", "Pink", "Blood tinged"], ref: "Colourless" },
    { name: "Appearance", options: ["Clear", "Hazy", "Turbid", "Bloody"], ref: "Clear" },
    { name: "Clot / Cobweb", options: ["Absent", "Present"], ref: "Absent" },
    { heading: "Chemical Examination", name: "Protein", method: "Pyrogallol red", unit: "mg/dL", ref: "15 - 45" },
    { name: "Glucose", method: "GOD-PAP", unit: "mg/dL", ref: "40 - 70" },
    { name: "Chloride", method: "ISE", unit: "mmol/L", ref: "120 - 130" },
    { heading: "Microscopic Examination", name: "Total Cell Count", method: "Manual microscopy (counting chamber)", unit: "cells/cu mm", ref: "0 - 5" },
    { name: "Neutrophils", method: "Manual microscopy (counting chamber)", unit: "%", ref: "0" },
    { name: "Lymphocytes", method: "Manual microscopy (counting chamber)", unit: "%" },
    { name: "RBCs", method: "Manual microscopy (counting chamber)", unit: "cells/cu mm", ref: "Nil" },
    { name: "Other", initial: "-" },
  ], "CSF"),
  many("semen", PATH, "Semen Analysis", [
    { name: "Place of Collection", editable: true, options: ["At lab", "At home"] },
    { name: "Time of Collection" },
    { name: "Abstinence", unit: "days" },
    { heading: "Physical Examination", name: "Quantity", unit: "mL", ref: "1.3 - 1.5" },
    { name: "Appearance", options: ["Clear", "Opaque", "Opalescent", "Turbid"], ref: "Clear" },
    { name: "Liquefaction Time", unit: "minutes", ref: "20 - 30" },
    { name: "Viscosity", options: ["Normal", "Increased"], ref: "Normal" },
    { name: "pH", ref: "7.2 - 8.0" },
    { name: "Fructose", options: ["Positive", "Negative"], ref: "Positive" },
    { heading: "Microscopy", name: "Total Sperm Count", method: "Measured", unit: "million/ml", ref: "> 15" },
    { name: "Sperm Concentration", method: "Calculated", unit: "million/ejaculate", ref: ">= 39" },
    { name: "Total Motility", method: "Manual microscopy (WHO 6th edition)", unit: "%", ref: "40 - 43" },
    { name: "Progressive Motility", method: "Manual microscopy (WHO 6th edition)", unit: "%", ref: "29 - 31" },
    { name: "Non-progressive Motility", method: "Manual microscopy (WHO 6th edition)", unit: "%", ref: "1" },
    { name: "Immotile", method: "Manual microscopy (WHO 6th edition)", unit: "%" },
    { name: "Sperm Agglutination", options: ["Absent", "Present"], ref: "Absent" },
    { name: "Pus Cells" },
    { name: "RBCs", options: ["Nil", "Occasional", "Few", "Plenty"], initial: "Nil" },
    { heading: "Morphology", name: "Normal Forms", method: "Manual microscopy (WHO 6th edition)", unit: "%", ref: "> 4" },
    { name: "Abnormal Forms", method: "Manual microscopy (WHO 6th edition)", unit: "%" },
    { name: "Other", initial: "-" },
  ], "Semen"),
  many("body-fluid", PATH, "Body Fluid Analysis", [
    { name: "Specimen Type", options: ["Pleural fluid", "Ascitic fluid", "Pericardial fluid", "Synovial fluid", "Other"] },
    { heading: "Physical Examination", name: "Volume", unit: "ml" },
    { name: "Colour", editable: true, options: ["Colourless", "Straw", "Pale yellow", "Yellow", "Blood tinged", "Milky", "Green"] },
    { name: "Appearance", options: ["Clear", "Hazy", "Turbid", "Bloody"] },
    { name: "Clot", options: ["Absent", "Present"] },
    { heading: "Chemical Examination", name: "Protein", method: "Biuret", unit: "g/dL" },
    { name: "Glucose", method: "GOD-PAP", unit: "mg/dL" },
    { name: "LDH", method: "IFCC", unit: "U/L" },
    { name: "ADA", method: "Enzymatic colorimetric", unit: "U/L" },
    { heading: "Microscopic Examination", name: "Total Cell Count", method: "Manual microscopy (counting chamber)", unit: "cells/cu mm" },
    { name: "Neutrophils", method: "Manual microscopy (counting chamber)", unit: "%" },
    { name: "Lymphocytes", method: "Manual microscopy (counting chamber)", unit: "%" },
    { name: "Mesothelial Cells", method: "Manual microscopy", unit: "%" },
    { name: "RBCs", method: "Manual microscopy (counting chamber)", unit: "cells/cu mm" },
    { name: "Other", initial: "-" },
  ], "Body fluid"),
  one("vdrl", SERO, "VDRL", { options: ["Non-reactive", "Reactive"], ref: "Non-reactive" }),
]

/** Interpretation printed under each test unless the doctor rewrites it on the report. */
const PANELS: LabPanel[] = [
  {
    key: "cbc",
    department: "HAEMATOLOGY",
    title: "Complete Blood Count",
    method: "Automated blood cell counter",
    rows: [
      { name: "Hemoglobin (Hb)", method: "Colorimetric", unit: "g/dL", bands: HB_BANDS, ref: { MALE: "13.2 - 16.6", FEMALE: "11.6 - 15.0", CHILD: "11.0 - 14.0", NEWBORN: "14 - 22", INFANT: "9.5 - 14.0" } },
      { name: "RBC Count (Red Blood Cells)", method: "Electrical impedance", unit: "millions/cu mm", bands: RBC_KIDS, ref: { MALE: "4.6 - 6.4", FEMALE: "4.3 - 5.7", CHILD: "4.2 - 6.2", NEWBORN: "4.0 - 6.6", INFANT: "3.1 - 5.5" } },
      { name: "Haematocrit (PCV)", method: "Calculated", unit: "%", bands: HCT_KIDS, ref: { MALE: "40 - 52", FEMALE: "36 - 47", CHILD: "36 - 46", NEWBORN: "42 - 65", INFANT: "29 - 43" } },
      { name: "MCV (Mean Corpuscular Volume)", method: "Calculated", unit: "fL", bands: MCV_KIDS, ref: { MALE: "80 - 100", FEMALE: "80 - 100", CHILD: "76 - 97", NEWBORN: "95 - 121", INFANT: "72 - 110" } },
      { name: "MCH (Mean Corpuscular Hemoglobin)", method: "Calculated", unit: "pg", ref: { MALE: "27 - 33", FEMALE: "27 - 33", CHILD: "26 - 36", NEWBORN: "31 - 37", INFANT: "25 - 35" } },
      { name: "MCHC (Mean Corpuscular Hb Concentration)", method: "Calculated", unit: "g/dL", ref: { MALE: "32 - 36", FEMALE: "32 - 36", CHILD: "31 - 37", NEWBORN: "30 - 36", INFANT: "30 - 36" } },
      { name: "WBC Count / TC (Total Count)", method: "Flow cytometry", unit: "Cells/cu mm", bold: true, bands: WBC_KIDS, ref: { MALE: "4,000 - 11,000", FEMALE: "4,000 - 11,000", CHILD: "4,000 - 13,500", NEWBORN: "9,000 - 30,000", INFANT: "6,000 - 17,500" } },
      { heading: "Differential Count (DC)", name: "Neutrophils", method: "Calculated", unit: "%", ref: { MALE: "40 - 70", FEMALE: "40 - 70", CHILD: "40 - 45", NEWBORN: "40 - 80", INFANT: "20 - 45" } },
      { name: "Eosinophils", method: "Calculated", unit: "%", ref: { MALE: "1 - 6", FEMALE: "1 - 6", CHILD: "0 - 6", NEWBORN: "0 - 6", INFANT: "0 - 6" } },
      { name: "Monocytes", method: "Calculated", unit: "%", ref: { MALE: "2 - 8", FEMALE: "2 - 8", CHILD: "2 - 10", NEWBORN: "2 - 12", INFANT: "2 - 10" } },
      { name: "Basophils", method: "Calculated", unit: "%", ref: "0 - 1" },
      { name: "Lymphocytes", method: "Calculated", unit: "%", ref: { MALE: "20 - 40", FEMALE: "20 - 40", CHILD: "25 - 50", NEWBORN: "20 - 40", INFANT: "45 - 75" } },
      { name: "Others", unit: "%" },
      { name: "Platelet Count", method: "Electrical impedance", unit: "Lakhs/cu mm", bold: true, bands: PLT_KIDS, ref: { MALE: "1.5 - 4.5", FEMALE: "1.5 - 4.5", CHILD: "1.5 - 4.5", NEWBORN: "1.5 - 4.5", INFANT: "1.5 - 5.0" } },
    ],
  },
  { key: "esr", department: "HAEMATOLOGY", title: "Erythrocyte Sedimentation Rate", rows: [{ name: "ESR", method: "Westergren", unit: "mm/hr", ref: both("0 - 15", "0 - 20") }] },
  {
    key: "blood-group",
    department: "HAEMATOLOGY",
    title: "Blood Grouping",
    notes: "Blood typing determines whether a person is blood group A, B, AB or O and Rh positive or Rh negative.\nNewborns do not produce ABO antibodies until 3 to 6 months of age, so only forward grouping is done for them.",
    rows: [
      { name: "Blood Group", method: "Slide agglutination", options: ["A", "B", "AB", "O"] },
      { name: "Rh Type", method: "Slide agglutination / tube", options: ["Positive", "Negative"] },
    ],
  },
  {
    key: "rft",
    department: "BIOCHEMISTRY",
    title: "Renal Function Tests [RFT]",
    rows: [
      { name: "Blood Urea", method: "Urease/GLDH", unit: "mg/dL", ref: { MALE: "18 - 55", FEMALE: "15 - 40" } },
      { name: "Creatinine", method: "Mod.Jaffe", unit: "mg/dL", ref: { MALE: "0.6 - 1.3", FEMALE: "0.6 - 1.1" } },
      { name: "Uric Acid", method: "Uricase/PAP", unit: "mg/dL", ref: { MALE: "3.4 - 7.0", FEMALE: "2.4 - 6.0" } },
    ],
  },
  {
    key: "sugar",
    department: "BIOCHEMISTRY",
    title: "Blood Sugar",
    rows: [
      { name: "Random Blood Sugar", method: "GOD-PAP", unit: "mg/dL", ref: "70 - 140" },
      { name: "Fasting Blood Sugar", method: "GOD-PAP", unit: "mg/dL", ref: "70 - 99" },
      { name: "Post Prandial Sugar", method: "GOD-PAP", unit: "mg/dL", ref: "< 140" },
    ],
  },
  {
    key: "electrolytes",
    department: "BIOCHEMISTRY",
    title: "Electrolytes",
    rows: [
      { name: "Sodium (Na+)", method: "ISE", unit: "mmol/L", ref: "135 - 145" },
      { name: "Potassium (K+)", method: "ISE", unit: "mmol/L", ref: "3.5 - 5.0" },
      { name: "Chloride (Cl-)", method: "ISE", unit: "mmol/L", ref: "98 - 106" },
    ],
  },
  {
    key: "lft",
    department: "BIOCHEMISTRY",
    title: "Liver Function Tests",
    rows: [
      // The blank format prints "gm/dL" for bilirubin; these ranges are mg/dL values.
      { name: "Total Bilirubin", method: "DCA", unit: "mg/dL", ref: { MALE: "0.0 - 1.2", FEMALE: "0.0 - 1.2", CHILD: "0.0 - 1.0" }, bands: BILI_TOTAL_BANDS },
      { name: "Direct Bilirubin", method: "DCA", unit: "mg/dL", ref: { MALE: "0.0 - 0.3", FEMALE: "0.0 - 0.3", CHILD: "0.0 - 0.3" }, bands: BILI_DIRECT_BANDS },
      { name: "Indirect Bilirubin", method: "Calculated", unit: "mg/dL", ref: "0.1 - 1.0" },
      { name: "SGOT / AST", method: "IFCC", unit: "U/L", ref: { MALE: "10 - 40", FEMALE: "10 - 35" } },
      { name: "SGPT / ALT", method: "IFCC", unit: "U/L", ref: { MALE: "7 - 40", FEMALE: "7 - 35" } },
      { name: "Alkaline Phosphatase", method: "pNPP-AMP Buffer", unit: "U/L", ref: { MALE: "40 - 130", FEMALE: "35 - 105" }, bands: ALP_BANDS },
      { name: "Total Protein", method: "Biuret", unit: "g/dL", ref: "6.4 - 8.3" },
      { name: "Serum Albumin", method: "Bromocresol green", unit: "g/dL", ref: "3.4 - 5.0" },
      { name: "Globulin", method: "Calculated", unit: "g/dL", ref: "2.5 - 3.8" },
      { name: "A/G Ratio", method: "Calculated", ref: "1.0 - 2.1" },
    ],
  },
  {
    key: "hba1c",
    department: "BIOCHEMISTRY",
    title: "HbA1c",
    rows: [
      { name: "HbA1c", method: "HPLC / immunoassay", unit: "%", ref: "4.0 - 5.6", refNote: "Adult Reference Range\nNormal: < 5.6\nPre-Diabetes: 5.7 - 6.4\nDiabetes: > 6.5" },
      { name: "Estimated Average Glucose", method: "Calculated", unit: "mg/dL" },
    ],
  },
  {
    key: "viral",
    department: "SEROLOGY",
    title: "Viral Markers",
    method: "Rapid method",
    rows: [
      { name: "Hepatitis B Surface Antigen (HBsAg)", options: REACT, ref: "Non-reactive" },
      { name: "HIV 1 & 2", options: REACT, ref: "Non-reactive" },
      { name: "Hepatitis C Virus (HCV, Rapid Dot)", options: REACT, ref: "Non-reactive" },
    ],
  },
  { key: "crp", department: "SEROLOGY", title: "C-Reactive Protein", rows: [{ name: "C-Reactive Protein (CRP)", method: "Immunoturbidimetry", unit: "mg/dL", ref: "< 6.00" }] },
  {
    key: "widal",
    department: "SEROLOGY",
    title: "Widal Test",
    method: "Slide method",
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
    method: "Dipstick and Microscopy",
    rows: [
      { heading: "Physical Examination", name: "Volume", unit: "ml" },
      { name: "Colour", ref: "Pale yellow", options: ["Yellow", "Light Yellow", "Dark Yellow", "Amber", "Reddish Yellow", "Reddish", "Pale Yellow"] },
      { name: "Appearance", ref: "Clear", options: ["Clear", "Slightly Turbid", "Turbid"] },
      { name: "pH", options: ["5.0", "5.5", "6.0", "6.5", "7.0", "7.5", "8.0"], ref: "4.7 - 7.5" },
      { name: "Specific Gravity", options: ["1.005", "1.010", "1.015", "1.020", "1.025", "1.030"], ref: "1.005 - 1.030" },
      { heading: "Chemical Examination", name: "Sugar", options: CHEM, ref: "Absent" },
      { name: "Albumin", options: CHEM, ref: "Absent" },
      { name: "Ketone Bodies", options: CHEM, ref: "Absent" },
      { name: "Bilirubin", options: CHEM, ref: "Absent" },
      { name: "Urobilinogen", options: ["Normal", "Increased"], ref: "Normal" },
      { name: "Nitrite", options: CHEM, ref: "Absent" },
      { heading: "Microscopic Examination", name: "RBCs", options: HPF, unit: "/hpf", ref: "< 3" },
      { name: "Leucocytes", options: HPF, unit: "/hpf", ref: "< 5" },
      { name: "Epithelial Cells", options: HPF, unit: "/hpf", ref: "< 5" },
      { name: "Crystals", options: [...SEEN, "Calcium oxalate", "Uric acid", "Triple phosphate"], initial: "Not seen" },
      { name: "Casts", options: [...SEEN, "Hyaline casts", "Granular casts"], initial: "Not seen" },
      { name: "Bacteria", options: ["Absent", "Few", "Moderate", "Plenty"], initial: "Absent" },
      { name: "Other", initial: "-" },
    ],
  },
  {
    key: "pt",
    department: "HAEMATOLOGY",
    title: "Prothrombin Time (PT / INR)",
    rows: [
      { name: "PT Test", method: "Clot detection", unit: "Seconds" },
      { name: "PT Control", method: "Clot detection", unit: "Seconds" },
      { name: "INR", method: "Calculated", ref: "0.8 - 1.2" },
    ],
    notes: "PT and INR measure the extrinsic pathway of coagulation. INR is meant for patients on stable oral anticoagulant therapy.\nPT may be prolonged in factor II, V, X or fibrinogen deficiency, warfarin therapy, liver disease, DIC, malabsorption and vitamin K deficiency.",
  },
  {
    key: "aptt",
    department: "HAEMATOLOGY",
    title: "Activated Partial Thromboplastin Time (aPTT)",
    rows: [
      { name: "aPTT Test", method: "Clot detection", unit: "Seconds" },
      { name: "aPTT Control", method: "Clot detection", unit: "Seconds" },
    ],
    notes: "Reference values are as established by the laboratory. A falsely prolonged aPTT can follow an insufficient or clotted sample, a high haematocrit, or heparin contamination from IV lines.",
  },
  {
    key: "hiv",
    department: "SEROLOGY",
    title: "HIV 1 & 2 Antibody (Rapid)",
    method: "Flow through qualitative assay",
    rows: [{ name: "HIV 1 & 2", options: REACT, ref: "Non-reactive" }],
    notes: "Rapid screening test. Reactive samples must be confirmed as per NACO guidelines. A non-reactive result does not exclude early infection.",
  },
  {
    key: "hbsag",
    department: "SEROLOGY",
    title: "HBsAg (Rapid)",
    method: "Immunochromatography",
    rows: [{ name: "Hepatitis B Surface Antigen (HBsAg)", options: REACT, ref: "Non-reactive" }],
    notes: "A non-reactive result does not exclude Hepatitis B infection. Reactive results should be confirmed by ELISA, ECLIA or PCR.",
  },
  {
    key: "hcv",
    department: "SEROLOGY",
    title: "HCV Antibody (Rapid)",
    method: "Immunochromatography",
    rows: [{ name: "Hepatitis C Virus (HCV)", options: REACT, ref: "Non-reactive" }],
    notes: "Rapid screening test. Reactive samples should be confirmed by immunoassay or PCR. A non-reactive result does not exclude infection.",
  },
  {
    key: "thyroid",
    department: "BIOCHEMISTRY",
    title: "Thyroid Profile",
    // no hospital reference ranges supplied yet
    rows: [{ name: "T3 (Triiodothyronine)", method: "Chemiluminescence immunoassay (CLIA)", unit: "ng/mL", ref: "0.8 - 2.0" }, { name: "T4 (Thyroxine)", method: "Chemiluminescence immunoassay (CLIA)", unit: "ug/dL", ref: "5.2 - 12.7" }, { name: "TSH", method: "Chemiluminescence immunoassay (CLIA)", unit: "mIU/L", ref: "0.4 - 4.5" }],
  },
  {
    key: "smear",
    department: "HAEMATOLOGY",
    title: "Peripheral Smear Study",
    rows: [],
    narrative: Object.fromEntries(
      (
        [
          ["NHA with thrombocytopenia", "Normocytic hypochromic", "normal in number", "reduced in number", "Normocytic hypochromic anemia with thrombocytopenia"],
          ["NNBP with relative neutrophilia and thrombocytopenia", "Normocytic normochromic", "showing relative neutrophilia", "reduced in number", "Normocytic normochromic blood picture with relative neutrophilia and thrombocytopenia"],
          ["MHA with neutrophilia", "Microcytic hypochromic", "showing neutrophilia", "adequate in number", "Microcytic hypochromic anemia with neutrophilia"],
          ["NHA with eosinophilia", "Normocytic hypochromic", "showing eosinophilia", "adequate in number", "Normocytic hypochromic anemia with eosinophilia"],
          ["MHA with relative eosinophilia", "Microcytic hypochromic", "showing relative eosinophilia", "adequate in number", "Microcytic hypochromic anemia with relative eosinophilia"],
          ["NHA with leucocytosis", "Normocytic hypochromic", "increased in number", "adequate in number", "Normocytic hypochromic anemia with leucocytosis"],
          ["NHA", "Normocytic hypochromic", "normal in number", "normal in number", "Normocytic hypochromic anemia"],
          ["NHA with relative neutrophilia", "Normocytic hypochromic", "showing relative neutrophilia", "adequate in number", "Normocytic hypochromic anemia with relative neutrophilia"],
        ] as const
      ).map(([name, rbc, wbc, platelets, impression]) => [
        name,
        `Erythrocytes are ${rbc.toLowerCase()}. Normoblasts are not seen.\n\nLeucocytes are ${wbc}. Abnormal cells and blasts are not seen.\n\nPlatelets are ${platelets}.\n\nHemoparasites are not seen.\n\nImpression: ${impression}`,
      ]),
    ),
  },
  {
    key: "stool",
    department: "CLINICAL PATHOLOGY",
    title: "Stool Examination",
    sample: "Stool",
    rows: [
      { heading: "Physical Examination", name: "Colour", options: ["Brown", "Yellow", "Green", "Black", "Red", "Clay coloured"], ref: "Brown" },
      { name: "Consistency", options: ["Formed", "Semi-formed", "Loose", "Watery", "Hard"], ref: "Formed" },
      { name: "Mucus", options: ["Absent", "Present"], ref: "Absent" },
      { name: "Visible Blood", options: ["Absent", "Present"], ref: "Absent" },
      { name: "Adult Worms / Segments", options: ["Not seen", "Seen"], ref: "Not seen" },
      { heading: "Chemical Examination", name: "Reaction (pH)", options: ["5.0", "5.5", "6.0", "6.5", "7.0", "7.5", "8.0"], ref: "6.0 - 7.5" },
      { name: "Occult Blood", options: POSNEG, ref: "Negative" },
      { name: "Reducing Substances", options: ["Absent", "Present"], ref: "Absent" },
      { heading: "Microscopic Examination", name: "RBCs", options: HPF, unit: "/hpf", ref: "Nil" },
      { name: "Pus Cells", options: HPF, unit: "/hpf", ref: "< 5" },
      { name: "Epithelial Cells", options: HPF, unit: "/hpf" },
      { name: "Ova", options: ["Not seen", "Ascaris lumbricoides", "Hookworm", "Trichuris trichiura", "Enterobius vermicularis", "Hymenolepis nana", "Taenia"], ref: "Not seen", initial: "Not seen" },
      { name: "Cysts", options: ["Not seen", "Entamoeba histolytica", "Entamoeba coli", "Giardia lamblia"], ref: "Not seen", initial: "Not seen" },
      { name: "Trophozoites", options: ["Not seen", "Entamoeba histolytica", "Giardia lamblia"], ref: "Not seen", initial: "Not seen" },
      { name: "Larvae", options: ["Not seen", "Strongyloides stercoralis"], ref: "Not seen", initial: "Not seen" },
      { name: "Fat Globules", options: ["Absent", "Few", "Plenty"] },
      { name: "Undigested Food", options: ["Absent", "Few", "Plenty"] },
      { name: "Yeast Cells", options: ["Absent", "Few", "Plenty"] },
      { name: "Other", initial: "-" },
    ],
  },
  { key: "culture", department: "MICROBIOLOGY", title: "Culture and Sensitivity", sample: "Culture", rows: [], narrative: {
      "No growth": "Specimen: \n\nNo growth obtained after 48 hours of aerobic incubation.\n\nImpression: Sterile culture",
      "Growth with sensitivity": "Specimen: \n\nOrganism isolated: \nColony count: \n\nSensitive to: \nResistant to: \n\nImpression: ",
    } },
  { key: "histopathology", department: "HISTOPATHOLOGY", title: "Histopathology / Biopsy", sample: "Tissue", rows: [], narrative: {
      "Biopsy report": "Specimen: \n\nGross: \n\nMicroscopy: \n\nImpression: ",
    } },
]

const INTERPRETATION: Record<string, string> = {
  "cbc": "The blood count is read together: haemoglobin, RBC count and indices for anaemia or polycythaemia; total and differential count for infection, inflammation or allergy; platelets for bleeding or clotting risk. Correlate clinically.",
  "esr": "ESR is a non-specific marker of inflammation. It rises in infection, autoimmune disease, anaemia and pregnancy. A normal value does not exclude disease.",
  "rft": "Raised urea and creatinine suggest reduced kidney function or dehydration. Uric acid rises in gout and renal impairment. Sodium, potassium and chloride reflect fluid and electrolyte balance; abnormal potassium needs prompt attention.",
  "sugar": "Raised values suggest impaired glucose tolerance or diabetes; low values suggest hypoglycaemia. Confirm with fasting sugar or HbA1c and correlate with meals and medication.",
  "electrolytes": "Disturbances occur with vomiting, diarrhoea, kidney disease, diuretics and endocrine disorders. Abnormal potassium needs prompt clinical attention. Haemolysed samples can falsely raise potassium.",
  "lft": "Raised bilirubin indicates jaundice. Raised ALT and AST suggest liver cell injury; raised alkaline phosphatase suggests obstruction or bone activity. Low albumin suggests chronic liver disease, kidney loss or poor nutrition.",
  "hba1c": "HbA1c reflects average glucose over about 3 months. Normal 4.0 - 5.6%. Aged 18 years or more: 5.7 - 6.4% increased risk for diabetes (prediabetes); 6.5% or above diabetes. Under 18 years the criteria for diagnosing diabetes have not been established. Source: Mayo Clinic Laboratories. Clinical categories: 6.5% or above diabetes (6.5 - 6.9% diabetes range; 7.0 - 7.9% above the usual target for many adults with diabetes; 8.0 - 9.9% poor control; 10.0% or above markedly elevated). Anaemia, haemoglobin variants and recent transfusion can alter the result.",
  "viral": "Screening tests only. A reactive result needs confirmation by a second method. A non-reactive result does not exclude infection in the window period.",
  "crp": "CRP rises quickly in bacterial infection, inflammation and tissue injury and falls with recovery. It does not identify the cause.",
  "widal": "A titre of 1:80 or more may suggest enteric fever. A rising titre in paired samples is more reliable than a single value. Past infection or vaccination can give positive results.",
  "dengue": "NS1 antigen is usually positive in the first 5 days. IgM appears after about day 4 to 5 and indicates recent infection; IgG suggests past or secondary infection. A negative result does not exclude dengue.",
  "urine": "Protein or casts may indicate kidney disease; sugar and ketones suggest poor glucose control; pus cells, nitrite and bacteria suggest urinary infection; red cells need further evaluation. A midstream sample gives the most reliable result.",
  "smear": "Peripheral smear findings describe red cell, white cell and platelet morphology. Correlate with the blood count and clinical features.",
  "stool": "Pus cells and red cells suggest intestinal infection or inflammation. Ova, cysts or trophozoites indicate parasitic infestation. Positive occult blood needs further evaluation. A single negative sample does not exclude parasites.",
  "culture": "Read the sensitivity pattern with the clinical picture. A sterile culture does not exclude infection, especially after antibiotics have been started.",
  "histopathology": "The histopathological diagnosis should be read together with clinical and imaging findings.",
  "csf": "Raised protein with low glucose and raised cells suggests bacterial meningitis; raised lymphocytes suggest viral or tuberculous meningitis. Correlate clinically.",
  "semen": "Reference limits are the WHO laboratory manual (6th edition, 2021) lower reference limits. One abnormal sample should be repeated after 2 to 3 months.",
  "body-fluid": "Interpret with the clinical picture and paired serum values (Light criteria for pleural fluid; SAAG for ascitic fluid).",
  "wbc": "Raised counts suggest infection or inflammation; low counts occur in viral infection, drugs and marrow disorders.",
  "thyroid": "High TSH with low T4 suggests hypothyroidism; low TSH with high T3 or T4 suggests hyperthyroidism. Illness, pregnancy and medicines can alter values.",
  "aec": "Raised counts occur in allergy, asthma, parasitic infestation and some drug reactions.",
  "albumin": "Low albumin occurs in liver disease, kidney protein loss, malnutrition and inflammation. High values usually reflect dehydration.",
  "alp": "Raised in bile duct obstruction and bone disease, and normally higher in growing children and pregnancy.",
  "alt": "ALT is a fairly specific marker of liver cell injury, for example hepatitis, fatty liver or drug toxicity.",
  "aso": "A raised or rising titre suggests recent streptococcal infection. Read with symptoms of rheumatic fever or glomerulonephritis.",
  "ast": "Raised in liver, muscle and heart injury. Interpret with ALT.",
  "bili-total": "Raised bilirubin indicates jaundice from haemolysis, liver disease or bile duct obstruction.",
  "bili-direct": "A raised direct fraction points to liver disease or bile duct obstruction.",
  "bt": "Prolonged bleeding time suggests low platelets, platelet function defect or antiplatelet medicines.",
  "chikungunya": "IgM suggests recent infection and is usually detectable after 5 days of fever. A negative early sample may need repeating.",
  "cholesterol": "Raised total cholesterol increases cardiovascular risk. Read together with HDL, LDL and triglycerides in the lipid profile.",
  "ct": "Prolonged clotting time suggests a coagulation factor deficiency or anticoagulant effect. Confirm with PT and aPTT.",
  "creatinine": "Raised creatinine suggests reduced kidney function. Muscle mass, age and hydration affect the value.",
  "dc": "Neutrophils rise in bacterial infection, lymphocytes in viral infection, eosinophils in allergy and parasites. Correlate with the total count.",
  "fbs": "Fasting of 8 to 12 hours is needed. 100 to 125 mg/dL suggests prediabetes; 126 mg/dL or above on two occasions suggests diabetes.",
  "hdl": "HDL is protective; low values increase cardiovascular risk.",
  "hb": "Low haemoglobin indicates anaemia; high values occur with dehydration, smoking or polycythaemia.",
  "ldl": "LDL is the main target for lowering cardiovascular risk. The goal depends on the patient's overall risk.",
  "lipid": "Raised LDL and triglycerides and low HDL increase cardiovascular risk. A fasting sample is preferred, especially for triglycerides.\nLDL = Total cholesterol - (VLDL + HDL), VLDL = Triglycerides / 5 (Friedewald equation; not valid when triglycerides are 400 mg/dL or more). Non-HDL = Total cholesterol - HDL.\nSource: NCEP ATP III-based classification and international laboratory guidance.",
  "malaria-rapid": "Antigen test. It can remain positive after treatment and can miss very low parasite loads. Confirm with a smear.",
  "malaria-smear": "A single negative smear does not exclude malaria. Repeat during fever if suspicion remains.",
  "platelet": "Low platelets raise bleeding risk and are common in dengue. Confirm very low counts on a smear.",
  "ppbs": "Taken 2 hours after a meal. 140 to 199 mg/dL suggests impaired tolerance; 200 mg/dL or above suggests diabetes.",
  "ra": "Raised in rheumatoid arthritis and some other autoimmune and chronic infections. A normal value does not exclude arthritis.",
  "rbc": "Low counts occur in anaemia and blood loss; high counts in dehydration, smoking or polycythaemia.",
  "stool-ob": "A positive result suggests bleeding in the digestive tract and needs further evaluation.",
  "rbs": "A random value of 200 mg/dL or above with symptoms suggests diabetes. Confirm with fasting sugar or HbA1c.",
  "t3": "Read with TSH and T4. Illness and medicines can alter values.",
  "t4": "Read with TSH. Pregnancy and binding protein changes alter total T4.",
  "tc": "Raised counts suggest infection or inflammation; low counts occur in viral infection, drugs and marrow disorders.",
  "protein": "Low values suggest liver, kidney or nutritional causes; high values occur with dehydration or raised globulins.",
  "tg": "High triglycerides increase cardiovascular and pancreatitis risk. A fasting sample is preferred.",
  "troponin": "A positive result indicates heart muscle injury and needs urgent clinical attention. A negative early sample should be repeated after 3 to 6 hours.",
  "tsh": "High TSH suggests hypothyroidism; low TSH suggests hyperthyroidism. Confirm with T3 and T4.",
  "typhidot": "IgM suggests current or recent typhoid fever; IgG may persist from past infection. Blood culture is the confirmatory test.",
  "urea": "Raised in reduced kidney function, dehydration, high protein intake and gastrointestinal bleeding.",
  "uric-acid": "Raised in gout, kidney impairment and high cell turnover.",
  "urine-albumin": "Persistent albumin in urine suggests kidney disease. Fever and exercise can cause a passing rise.",
  "urine-ketones": "Ketones appear in uncontrolled diabetes, fasting and vomiting. With high sugar this needs urgent attention.",
  "upt": "A positive result indicates hCG in urine. A negative early test should be repeated after a few days if periods are delayed.",
  "urine-sugar": "Sugar in urine suggests high blood glucose or a low renal threshold. Confirm with blood sugar.",
  "vdrl": "Screening test for syphilis. Reactive results need confirmation with a treponemal test."
}

/** The test menu, group by group, in the order it is shown. */
const GROUPS: [string, string[]][] = [
  ["Blood Count (Haematology)", ["cbc", "hb", "rbc", "wbc", "tc", "dc", "platelet", "aec", "esr", "smear"]],
  ["Blood Grouping", ["blood-group"]],
  ["Coagulation", ["bt", "ct", "pt", "aptt"]],
  ["Diabetes (Blood Sugar)", ["fbs", "ppbs", "rbs", "sugar", "hba1c"]],
  ["Liver Function", ["lft", "bili-total", "bili-direct", "ast", "alt", "alp", "protein", "albumin"]],
  ["Kidney Function", ["rft", "urea", "creatinine", "uric-acid"]],
  ["Electrolytes", ["electrolytes"]],
  ["Lipids", ["lipid", "cholesterol", "tg", "hdl", "ldl"]],
  ["Thyroid", ["t3", "t4", "tsh", "thyroid"]],
  ["Cardiac", ["troponin"]],
  ["Infection & Immunology", ["crp", "aso", "ra", "widal", "typhidot", "dengue", "chikungunya", "malaria-rapid", "malaria-smear", "hbsag", "hcv", "hiv", "vdrl", "viral"]],
  ["Urine", ["urine", "urine-albumin", "urine-sugar", "urine-ketones", "upt"]],
  ["Body Fluids", ["csf", "semen", "body-fluid"]],
  ["Other Tests", ["stool", "stool-ob", "culture", "histopathology"]],
]
export const TEST_GROUPS = GROUPS.map(([name]) => name)
const MENU_ORDER = GROUPS.flatMap(([, keys]) => keys)

// specimen printed on the report and tube label; anything not listed here is serum
const SPECIMEN: Record<string, string[]> = {
  "EDTA Whole Blood": ["cbc", "hb", "rbc", "wbc", "tc", "dc", "platelet", "aec", "esr", "smear", "blood-group", "hba1c", "malaria-rapid", "malaria-smear"],
  "Fluoride Plasma": ["fbs", "ppbs", "rbs", "sugar"],
  "Citrate Plasma": ["pt", "aptt"],
  "Capillary Blood": ["bt", "ct"],
  Urine: ["urine", "urine-albumin", "urine-sugar", "urine-ketones", "upt"],
  Stool: ["stool", "stool-ob"],
  CSF: ["csf"],
  Semen: ["semen"],
  "Body Fluid": ["body-fluid"],
  Culture: ["culture"],
  Tissue: ["histopathology"],
}
const specimenOf = (key: string) => Object.keys(SPECIMEN).find((s) => SPECIMEN[s].includes(key)) ?? "Serum"

export const LAB_PANELS: LabPanel[] = [...PANELS, ...SINGLE_TESTS]
  .map((p) => ({ ...p, notes: p.notes ?? INTERPRETATION[p.key], sample: specimenOf(p.key), group: GROUPS.find(([, keys]) => keys.includes(p.key))?.[0] }))
  .sort((a, b) => MENU_ORDER.indexOf(a.key) - MENU_ORDER.indexOf(b.key))

/** The multi-line range for a row, for this patient's sex only (never both sexes). */
export function refNoteFor(row: LabRow, group: SampleGroup, sex?: string | null): string | undefined {
  const n = row.refNote
  if (!n || typeof n === "string") return n
  return group === "FEMALE" || (group !== "MALE" && sex === "FEMALE") ? n.FEMALE : n.MALE
}

export const panelByKey = (key: string | null | undefined) => LAB_PANELS.find((p) => p.key === key)

/** The patient the range is for: age in days and sex. Without it only the sample group is used. */
export interface Who {
  ageDays: number | null
  sex: string | null
}

export function refFor(row: LabRow, group: SampleGroup, who?: Who | null): string {
  if (row.bands && who && who.ageDays !== null) {
    // the chosen sample group can override the sex; children follow the patient's own sex
    const sex = group === "MALE" ? "male" : group === "FEMALE" ? "female" : who.sex === "FEMALE" ? "female" : "male"
    const band = row.bands.find((b) => who.ageDays! >= b.from && who.ageDays! < b.to)
    const range = band?.[sex]
    if (range) return range
  }
  if (!row.ref) return ""
  if (typeof row.ref === "string") return row.ref
  // only CBC has separate 0-1 year ranges; other tests use the child range
  return row.ref[group] ?? (group === "NEWBORN" || group === "INFANT" ? (row.ref.CHILD ?? "") : "")
}

export const GROUP_LABEL: Record<SampleGroup, string> = { MALE: "Male", FEMALE: "Female", CHILD: "Child", NEWBORN: "0-1 mo", INFANT: "1-12 mo" }
export const CHILD_AGE_LIMIT = 13

export function defaultGroup(gender: string | null | undefined, age: number | null, dob?: Date | string | null): SampleGroup {
  if (age === 0) return dob && Date.now() - new Date(dob).getTime() < 31 * 86_400_000 ? "NEWBORN" : "INFANT"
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
  // a positive result is the normal finding when the reference says so (e.g. semen fructose)
  if (/^(positive|reactive|present)$/i.test(ref)) return v.toLowerCase() === ref.toLowerCase() ? "NORMAL" : "HIGH"
  // qualitative results: only a positive finding is abnormal
  if (/^(reactive|positive|present|seen)/i.test(v)) return "HIGH"
  const none = /^(absent|not seen|nil|negative|non-reactive|-)$/i
  if (/^(absent|not seen|nil|negative|non-reactive)$/i.test(ref)) {
    if (none.test(v)) return "NORMAL"
    return /^0(-1)?$/.test(v) ? "NORMAL" : "HIGH"
  }
  // microscopy counts are picked as bands ("8-10", "Plenty")
  const limit = ref.match(/^<\s*(\d+)$/)
  const band = v.match(/^(\d+)\s*-\s*(\d+)$/)
  if (limit && (/^plenty$/i.test(v) || (band && Number(band[2]) > Number(limit[1])))) return "HIGH"

  // clotting and bleeding times may be typed as minutes/seconds (3/30 or 3:30)
  const ms = v.match(/^(\d+)[:/]([0-5]\d)$/)
  const n = ms ? Number(ms[1]) + Number(ms[2]) / 60 : num(v)
  if (!Number.isFinite(n)) return "NORMAL"
  const range = ref.match(/^([\d.,]+)\s*-\s*([\d.,]+)$/)
  if (range) return n < num(range[1]) ? "LOW" : n > num(range[2]) ? "HIGH" : "NORMAL"
  const below = ref.match(/^<\s*([\d.,]+)$/)
  if (below) return n >= num(below[1]) ? "HIGH" : "NORMAL"
  const atLeast = ref.match(/^>=\s*([\d.,]+)$/)
  if (atLeast) return n < num(atLeast[1]) ? "LOW" : "NORMAL"
  const above = ref.match(/^>\s*([\d.,]+)$/)
  if (above) return n <= num(above[1]) ? "LOW" : "NORMAL"
  const upTo = ref.match(/^up to\s*([\d.,]+)$/i)
  if (upTo) return n > num(upTo[1]) ? "HIGH" : "NORMAL"
  return "NORMAL"
}

/** Percentages of one cell total (differential count, body fluid cells) can never add up to more than 100. */
const DIFFERENTIAL = ["Neutrophils", "Eosinophils", "Monocytes", "Basophils", "Lymphocytes", "Others"]
const FLUID_CELLS = ["Neutrophils", "Lymphocytes", "Mesothelial Cells"]
const groupFor = (panelKey: string, name: string): string[] | null =>
  (panelKey === "cbc" || panelKey === "dc") && DIFFERENTIAL.includes(name) ? DIFFERENTIAL
  : panelKey === "body-fluid" && FLUID_CELLS.includes(name) ? FLUID_CELLS
  : null
export const isDifferential = (panelKey: string, name: string) => !!groupFor(panelKey, name)

/** Cuts a typed differential value down to what is left of 100. */
export function limitDifferential(panelKey: string, values: Record<string, string>, name: string, typed: string): { value: string; capped: boolean } {
  const group = groupFor(panelKey, name)
  if (!group) return { value: typed, capped: false }
  const n = Number(typed.replace(/,/g, "").trim())
  if (!typed.trim() || !Number.isFinite(n)) return { value: typed, capped: false }
  const others = group.filter((k) => k !== name).reduce((s, k) => s + (Number(values[k]) || 0), 0)
  const room = Math.max(0, Math.round((100 - others) * 100) / 100)
  return n > room ? { value: String(room), capped: true } : { value: typed, capped: false }
}

/** An error message when the differential adds up to more than 100. */
export function differentialError(panelKey: string, values: Record<string, string>): string | null {
  for (const group of [DIFFERENTIAL, FLUID_CELLS]) {
    if (!group.some((k) => groupFor(panelKey, k) === group)) continue
    const sum = group.reduce((s, k) => s + (Number(values[k]) || 0), 0)
    if (sum > 100) return `${panelKey === "body-fluid" ? "The cell count percentages" : "The differential count"} add up to ${Math.round(sum * 100) / 100}. They cannot be more than 100.`
  }
  return null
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
  if (panelKey === "semen") {
    // sperm concentration per ejaculate = quantity (mL) x total sperm count (million/ml)
    const conc = get("Quantity") * get("Total Sperm Count")
    if (conc >= 0) out["Sperm Concentration"] = String(Math.round(conc * 10) / 10)
  }
  if (panelKey === "hba1c") {
    const a = get("HbA1c")
    // ADAG study formula
    if (a > 0) out["Estimated Average Glucose"] = String(Math.round(28.7 * a - 46.7))
  }
  if (panelKey === "pt") {
    const test = get("PT Test")
    const control = get("PT Control")
    // INR = (patient PT / control PT) ^ ISI, with the ISI taken as 1.0
    if (test > 0 && control > 0) out["INR"] = (test / control).toFixed(2)
  }
  if (panelKey === "lipid") {
    const total = get("Total Cholesterol")
    const tg = get("Triglycerides")
    const hdl = get("HDL Cholesterol")
    if (tg > 0) out["VLDL Cholesterol"] = r1(tg / 5)
    // Friedewald formula, not valid at triglycerides of 400 or more
    const ldl = total - hdl - tg / 5
    if (ldl > 0 && tg < 400) out["LDL Cholesterol"] = r1(ldl)
    if (total > 0 && hdl > 0) out["Total Cholesterol / HDL Ratio"] = r1(total / hdl)
    if (total > 0 && hdl > 0 && total > hdl) out["Non-HDL Cholesterol"] = r1(total - hdl)
  }
  return out
}
