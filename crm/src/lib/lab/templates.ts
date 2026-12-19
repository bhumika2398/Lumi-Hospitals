// Lab report formats, transcribed from Lumi Hospital's blank report documents
// (Haematology, Paediatric CBC, Biochemistry, Serology, Urine routine).
// Reference ranges come from those documents only. Where the hospital gave no range, none is shown.

export type SampleGroup = "MALE" | "FEMALE" | "CHILD" | "NEWBORN" | "INFANT"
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
  method?: string
  /** pre-filled value for qualitative rows */
  initial?: string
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

const REACT = ["NON-REACTIVE", "REACTIVE"]
const POSNEG = ["Negative", "Positive"]
const ABSENT = ["Absent", "Present +", "Present ++", "Present +++"]
const CHEM = ["Negative", "Trace", ...ABSENT]
const HPF = ["Nil", "0-1", "1-2", "2-3", "3-4", "4-5", "5-6", "6-8", "8-10", "10-15", "Plenty"]
const SEEN = ["Nil", "Not seen"]
const TITRE = ["< 1:20", "1:20", "1:40", "1:80", "1:160", "1:320"]

const both = (male: string, female: string): Ref => ({ MALE: male, FEMALE: female })
const one = (key: string, department: string, title: string, row: Omit<LabRow, "name"> & { name?: string }, sample?: string): LabPanel => ({ key, department, title, sample, rows: [{ name: title, ...row }] })
const many = (key: string, department: string, title: string, rows: LabRow[], sample?: string): LabPanel => ({ key, department, title, rows, sample })
const BIO = "BIOCHEMISTRY"
const HAEM = "HAEMATOLOGY"
const SERO = "SEROLOGY"
const PATH = "CLINICAL PATHOLOGY"

/** Tests on the Lumi test menu that are booked on their own. */
const SINGLE_TESTS: LabPanel[] = [
  one("aec", HAEM, "AEC", { name: "Absolute Eosinophil Count", unit: "Cells/cu mm", ref: "40 - 440" }),
  one("albumin", BIO, "Albumin", { name: "Serum Albumin", unit: "g/dL", ref: "3.4 - 5.0" }),
  one("alp", BIO, "ALP", { name: "Alkaline Phosphatase", unit: "U/L", ref: "35 - 290" }),
  one("alt", BIO, "ALT", { name: "SGPT / ALT", unit: "U/L", ref: "Up to 45" }),
  one("aso", SERO, "ASO", { name: "Anti Streptolysin O (ASO)", unit: "IU/mL", ref: "< 200" }),
  one("ast", BIO, "AST", { name: "SGOT / AST", unit: "U/L", ref: "Up to 45" }),
  one("bili-total", BIO, "Bilirubin Total", { name: "Total Bilirubin", unit: "mg/dL", ref: "0.1 - 1.2" }),
  one("bili-direct", BIO, "Bilirubin Direct", { name: "Direct Bilirubin", unit: "mg/dL", ref: "0.1 - 0.4" }),
  one("bt", HAEM, "Bleeding Time", { method: "Duke", unit: "min", ref: "1 - 5" }),
  one("chikungunya", SERO, "Chikungunya", { name: "Chikungunya IgM", options: POSNEG, ref: "Negative" }),
  one("cholesterol", BIO, "Cholesterol", { name: "Total Cholesterol", unit: "mg/dL", ref: "< 200" }),
  one("ct", HAEM, "Clotting Time", { method: "Capillary tube", unit: "min", ref: "3 - 8" }),
  one("creatinine", BIO, "Creatinine", { unit: "mg/dL", ref: both("0.6 - 1.5", "0.6 - 1.4") }),
  many("dc", HAEM, "DC", [
    { name: "Neutrophils", unit: "%", ref: { MALE: "40 - 70", FEMALE: "40 - 70", CHILD: "40 - 45", NEWBORN: "40 - 80", INFANT: "20 - 45" } },
    { name: "Lymphocytes", unit: "%", ref: { MALE: "20 - 45", FEMALE: "20 - 45", CHILD: "25 - 50", NEWBORN: "20 - 40", INFANT: "45 - 75" } },
    { name: "Eosinophils", unit: "%", ref: "0 - 6" },
    { name: "Monocytes", unit: "%", ref: "2 - 10" },
    { name: "Basophils", unit: "%" },
  ]),
  one("fbs", BIO, "FBS", { name: "Fasting Blood Sugar", unit: "mg/dL", ref: "70 - 110" }, "Plasma"),
  one("hdl", BIO, "HDL", { name: "HDL Cholesterol", unit: "mg/dL", ref: both("> 40", "> 50") }),
  one("hb", HAEM, "Hemoglobin", { unit: "g/dL", ref: { MALE: "13 - 18", FEMALE: "12 - 16", CHILD: "11.0 - 14.0", NEWBORN: "14 - 22", INFANT: "9.5 - 14.0" } }),
  one("ldl", BIO, "LDL", { name: "LDL Cholesterol", unit: "mg/dL", ref: "< 100" }),
  many("lipid", BIO, "Lipid Profile", [
    { name: "Total Cholesterol", unit: "mg/dL", ref: "< 200" },
    { name: "Triglycerides", unit: "mg/dL", ref: "< 150" },
    { name: "HDL Cholesterol", unit: "mg/dL", ref: both("> 40", "> 50") },
    { name: "LDL Cholesterol", method: "Calculated", unit: "mg/dL", ref: "< 100" },
    { name: "VLDL Cholesterol", method: "Calculated", unit: "mg/dL", ref: "< 30" },
    { name: "Total Cholesterol / HDL Ratio", method: "Calculated", ref: "< 5.0" },
  ]),
  one("malaria-rapid", SERO, "Malaria Rapid", { name: "Malaria Antigen (Pv / Pf)", options: ["Negative", "Positive P. vivax", "Positive P. falciparum", "Positive mixed"], ref: "Negative" }, "Whole blood"),
  one("malaria-smear", HAEM, "Malaria Smear", { name: "Malarial Parasite", options: ["Not seen", "Seen P. vivax", "Seen P. falciparum", "Seen mixed"], ref: "Not seen" }),
  one("platelet", HAEM, "Platelet Count", { unit: "Lakh/cu mm", ref: "1.5 - 4.5" }),
  one("ppbs", BIO, "PPBS", { name: "Post Prandial Sugar", unit: "mg/dL", ref: "70 - 140" }, "Plasma"),
  one("ra", SERO, "RA", { name: "Rheumatoid Factor (RA)", unit: "IU/mL", ref: "< 20" }),
  one("rbs", BIO, "RBS", { name: "Random Blood Sugar", unit: "mg/dL", ref: "70 - 140" }, "Plasma"),
  one("t3", BIO, "T3", { name: "T3 (Triiodothyronine)", unit: "ng/dL", ref: "80 - 200" }),
  one("t4", BIO, "T4", { name: "T4 (Thyroxine)", unit: "ug/dL", ref: "5.1 - 14.1" }),
  one("tc", HAEM, "TC", { name: "Total Leucocyte Count", unit: "Cells/cu mm", ref: { MALE: "4,000 - 11,000", FEMALE: "4,000 - 11,000", CHILD: "4,000 - 13,500", NEWBORN: "9,000 - 30,000", INFANT: "6,000 - 17,500" } }),
  one("protein", BIO, "Total Protein", { unit: "g/dL", ref: "6.4 - 8.3" }),
  one("tg", BIO, "Triglycerides", { unit: "mg/dL", ref: "< 150" }),
  one("troponin", SERO, "Troponin I", { options: POSNEG, ref: "Negative" }),
  one("tsh", BIO, "TSH", { unit: "uIU/mL", ref: "0.27 - 4.2" }),
  many("typhidot", SERO, "Typhidot IgG and IgM", [{ name: "Typhidot IgG", options: POSNEG, ref: "Negative" }, { name: "Typhidot IgM", options: POSNEG, ref: "Negative" }]),
  one("urea", BIO, "Urea", { name: "Blood Urea", unit: "mg/dL", ref: both("18 - 55", "15 - 40") }),
  one("uric-acid", BIO, "Uric Acid", { unit: "mg/dL", ref: both("3.5 - 7.2", "2.6 - 6.0") }),
  one("urine-albumin", PATH, "Urine Albumin", { options: CHEM, ref: "Absent" }, "Urine"),
  one("urine-ketones", PATH, "Urine Ketones", { name: "Urine Ketone Bodies", options: CHEM, ref: "Absent" }, "Urine"),
  one("upt", PATH, "Urine Pregnancy Test", { options: POSNEG }, "Urine"),
  one("urine-sugar", PATH, "Urine Sugar", { options: CHEM, ref: "Absent" }, "Urine"),
  one("vdrl", SERO, "VDRL", { options: ["NON-REACTIVE", "REACTIVE"], ref: "NON-REACTIVE" }),
]

/** Interpretation printed under each test unless the doctor rewrites it on the report. */
const PANELS: LabPanel[] = [
  {
    key: "cbc",
    department: "HAEMATOLOGY",
    title: "Complete Blood Count",
    method: "Automated blood cell counter",
    rows: [
      { name: "Hemoglobin (Hb)", method: "Colorimetric", unit: "g/dL", ref: { MALE: "13 - 18", FEMALE: "12 - 16", CHILD: "11.0 - 14.0", NEWBORN: "14 - 22", INFANT: "9.5 - 14.0" } },
      { name: "WBC Count / TC (Total Count)", method: "Flow cytometry", unit: "Cells/cu mm", ref: { MALE: "4,000 - 11,000", FEMALE: "4,000 - 11,000", CHILD: "4,000 - 13,500", NEWBORN: "9,000 - 30,000", INFANT: "6,000 - 17,500" } },
      { heading: "Differential Count (DC)", name: "Neutrophils", method: "Calculated", unit: "%", ref: { MALE: "40 - 70", FEMALE: "40 - 70", CHILD: "40 - 45", NEWBORN: "40 - 80", INFANT: "20 - 45" } },
      { name: "Lymphocytes", method: "Calculated", unit: "%", ref: { MALE: "20 - 45", FEMALE: "20 - 45", CHILD: "25 - 50", NEWBORN: "20 - 40", INFANT: "45 - 75" } },
      { name: "Eosinophils", method: "Calculated", unit: "%", ref: { MALE: "0 - 6", FEMALE: "0 - 6", CHILD: "0 - 6", NEWBORN: "0 - 6", INFANT: "0 - 6" } },
      { name: "Monocytes", method: "Calculated", unit: "%", ref: { MALE: "2 - 10", FEMALE: "2 - 10", CHILD: "2 - 10", NEWBORN: "2 - 12", INFANT: "2 - 10" } },
      { name: "Basophils", method: "Calculated", unit: "%" },
      { name: "RBC Count (Red Blood Cells)", method: "Electrical impedance", unit: "millions/cu mm", ref: { MALE: "4.6 - 6.4", FEMALE: "4.3 - 5.7", CHILD: "4.2 - 6.2", NEWBORN: "4.0 - 6.6", INFANT: "3.1 - 5.5" } },
      { name: "Platelet Count", method: "Electrical impedance", unit: "Lakh/cu mm", ref: { MALE: "1.5 - 4.5", FEMALE: "1.5 - 4.5", CHILD: "1.5 - 4.5", NEWBORN: "1.5 - 4.5", INFANT: "1.5 - 5.0" } },
      { name: "Haematocrit (PCV)", method: "Calculated", unit: "%", ref: { MALE: "39 - 54", FEMALE: "36 - 48", CHILD: "36 - 46", NEWBORN: "42 - 65", INFANT: "29 - 43" } },
      { name: "MCV (Mean Corpuscular Volume)", method: "Calculated", unit: "fL", ref: { MALE: "76 - 97", FEMALE: "76 - 97", CHILD: "76 - 97", NEWBORN: "95 - 121", INFANT: "72 - 110" } },
      { name: "MCH (Mean Corpuscular Hemoglobin)", method: "Calculated", unit: "pg", ref: { MALE: "26 - 34", FEMALE: "26 - 34", CHILD: "26 - 36", NEWBORN: "31 - 37", INFANT: "25 - 35" } },
      { name: "MCHC (Mean Corpuscular Hb Concentration)", method: "Calculated", unit: "g/dL", ref: { MALE: "31 - 37", FEMALE: "31 - 37", CHILD: "31 - 37", NEWBORN: "30 - 36", INFANT: "30 - 36" } },
    ],
  },
  { key: "esr", department: "HAEMATOLOGY", title: "Erythrocyte Sedimentation Rate", rows: [{ name: "ESR", unit: "mm/hr", ref: "0 - 20" }] },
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
      { name: "Creatinine", method: "Mod.Jaffe", unit: "mg/dL", ref: { MALE: "0.6 - 1.5", FEMALE: "0.6 - 1.4" } },
      { name: "Uric Acid", method: "Uricase/PAP", unit: "mg/dL", ref: { MALE: "3.5 - 7.2", FEMALE: "2.6 - 6.0" } },
      { heading: "Electrolytes", name: "Sodium", method: "ISE", unit: "mEq/L", ref: "135 - 145" },
      { name: "Potassium", method: "ISE", unit: "mEq/L", ref: "3.5 - 5.5" },
      { name: "Chloride", method: "ISE", unit: "mEq/L", ref: "98 - 107" },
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
      { name: "Sodium", method: "ISE", unit: "mEq/L", ref: "135 - 145" },
      { name: "Potassium", method: "ISE", unit: "mEq/L", ref: "3.5 - 5.5" },
      { name: "Chloride", method: "ISE", unit: "mEq/L", ref: "98 - 107" },
    ],
  },
  {
    key: "lft",
    department: "BIOCHEMISTRY",
    title: "Liver Function Tests",
    rows: [
      // The blank format prints "gm/dL" for bilirubin; these ranges are mg/dL values.
      { name: "Total Bilirubin", method: "DCA", unit: "mg/dL", ref: "0.1 - 1.2" },
      { name: "Direct Bilirubin", method: "DCA", unit: "mg/dL", ref: "0.1 - 0.4" },
      { name: "Indirect Bilirubin", unit: "mg/dL", ref: "0.1 - 1.0" },
      { name: "SGOT / AST", method: "IFCC", unit: "U/L", ref: "Up to 45" },
      { name: "SGPT / ALT", method: "IFCC", unit: "U/L", ref: "Up to 45" },
      { name: "Alkaline Phosphatase", method: "pNPP-AMP Buffer", unit: "U/L", ref: "35 - 290" },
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
    method: "Dipstick and Microscopy",
    rows: [
      { heading: "Physical Examination", name: "Volume", unit: "ml" },
      { name: "Colour", ref: "Pale yellow", options: ["Yellow", "Light Yellow", "Dark Yellow", "Reddish Yellow", "Reddish", "Pale Yellow"] },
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
      { name: "PT Test", unit: "Seconds" },
      { name: "PT Control", unit: "Seconds" },
      { name: "ISI", initial: "1.0" },
      { name: "INR", method: "Calculated", ref: "0.8 - 1.2" },
    ],
    notes: "PT and INR measure the extrinsic pathway of coagulation. INR is meant for patients on stable oral anticoagulant therapy.\nPT may be prolonged in factor II, V, X or fibrinogen deficiency, warfarin therapy, liver disease, DIC, malabsorption and vitamin K deficiency.",
  },
  {
    key: "aptt",
    department: "HAEMATOLOGY",
    title: "Activated Partial Thromboplastin Time (aPTT)",
    rows: [
      { name: "aPTT Test", unit: "sec" },
      { name: "aPTT Control", unit: "sec" },
    ],
    notes: "Reference values are as established by the laboratory. A falsely prolonged aPTT can follow an insufficient or clotted sample, a high haematocrit, or heparin contamination from IV lines.",
  },
  {
    key: "hiv",
    department: "SEROLOGY",
    title: "HIV 1 & 2 Antibody (Rapid)",
    method: "Flow through qualitative assay",
    rows: [{ name: "HIV 1 & 2", options: REACT, ref: "NON-REACTIVE" }],
    notes: "Rapid screening test. Reactive samples must be confirmed as per NACO guidelines. A non-reactive result does not exclude early infection.",
  },
  {
    key: "hbsag",
    department: "SEROLOGY",
    title: "HBsAg (Rapid)",
    method: "Immunochromatography",
    rows: [{ name: "Hepatitis B Surface Antigen (HBsAg)", options: REACT, ref: "NON-REACTIVE" }],
    notes: "A non-reactive result does not exclude Hepatitis B infection. Reactive results should be confirmed by ELISA, ECLIA or PCR.",
  },
  {
    key: "hcv",
    department: "SEROLOGY",
    title: "HCV Antibody (Rapid)",
    method: "Immunochromatography",
    rows: [{ name: "Hepatitis C Virus (HCV)", options: REACT, ref: "NON-REACTIVE" }],
    notes: "Rapid screening test. Reactive samples should be confirmed by immunoassay or PCR. A non-reactive result does not exclude infection.",
  },
  {
    key: "thyroid",
    department: "BIOCHEMISTRY",
    title: "Thyroid Profile",
    // no hospital reference ranges supplied yet
    rows: [{ name: "T3 (Triiodothyronine)", unit: "ng/dL" }, { name: "T4 (Thyroxine)", unit: "ug/dL" }, { name: "TSH", unit: "uIU/mL" }],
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
  "hba1c": "HbA1c reflects average glucose over about 3 months. Below 5.7% normal, 5.7 to 6.4% prediabetes, 6.5% or above consistent with diabetes. Anaemia, haemoglobin variants and recent transfusion can alter the result.",
  "viral": "Screening tests only. A reactive result needs confirmation by a second method. A non-reactive result does not exclude infection in the window period.",
  "crp": "CRP rises quickly in bacterial infection, inflammation and tissue injury and falls with recovery. It does not identify the cause.",
  "widal": "A titre of 1:80 or more may suggest enteric fever. A rising titre in paired samples is more reliable than a single value. Past infection or vaccination can give positive results.",
  "dengue": "NS1 antigen is usually positive in the first 5 days. IgM appears after about day 4 to 5 and indicates recent infection; IgG suggests past or secondary infection. A negative result does not exclude dengue.",
  "urine": "Protein or casts may indicate kidney disease; sugar and ketones suggest poor glucose control; pus cells, nitrite and bacteria suggest urinary infection; red cells need further evaluation. A midstream sample gives the most reliable result.",
  "smear": "Peripheral smear findings describe red cell, white cell and platelet morphology. Correlate with the blood count and clinical features.",
  "stool": "Pus cells and red cells suggest intestinal infection or inflammation. Ova, cysts or trophozoites indicate parasitic infestation. Positive occult blood needs further evaluation. A single negative sample does not exclude parasites.",
  "culture": "Read the sensitivity pattern with the clinical picture. A sterile culture does not exclude infection, especially after antibiotics have been started.",
  "histopathology": "The histopathological diagnosis should be read together with clinical and imaging findings.",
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
  "cholesterol": "Raised cholesterol increases heart and vascular risk. Assess with the full lipid profile.",
  "ct": "Prolonged clotting time suggests a coagulation factor deficiency or anticoagulant effect. Confirm with PT and aPTT.",
  "creatinine": "Raised creatinine suggests reduced kidney function. Muscle mass, age and hydration affect the value.",
  "dc": "Neutrophils rise in bacterial infection, lymphocytes in viral infection, eosinophils in allergy and parasites. Correlate with the total count.",
  "fbs": "Fasting of 8 to 12 hours is needed. 100 to 125 mg/dL suggests prediabetes; 126 mg/dL or above on two occasions suggests diabetes.",
  "hdl": "HDL is protective; low values increase cardiovascular risk.",
  "hb": "Low haemoglobin indicates anaemia; high values occur with dehydration, smoking or polycythaemia.",
  "ldl": "LDL is the main target for lowering cardiovascular risk. The goal depends on the patient's overall risk.",
  "lipid": "Raised LDL and triglycerides and low HDL increase cardiovascular risk. A fasting sample is preferred, especially for triglycerides.",
  "malaria-rapid": "Antigen test. It can remain positive after treatment and can miss very low parasite loads. Confirm with a smear.",
  "malaria-smear": "A single negative smear does not exclude malaria. Repeat during fever if suspicion remains.",
  "platelet": "Low platelets raise bleeding risk and are common in dengue. Confirm very low counts on a smear.",
  "ppbs": "Taken 2 hours after a meal. 140 to 199 mg/dL suggests impaired tolerance; 200 mg/dL or above suggests diabetes.",
  "ra": "Raised in rheumatoid arthritis and some other autoimmune and chronic infections. A normal value does not exclude arthritis.",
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
  ["Blood Count (Haematology)", ["cbc", "hb", "tc", "dc", "platelet", "aec", "esr", "smear"]],
  ["Blood Grouping", ["blood-group"]],
  ["Coagulation", ["bt", "ct", "pt", "aptt"]],
  ["Diabetes (Blood Sugar)", ["fbs", "ppbs", "rbs", "sugar", "hba1c"]],
  ["Liver Function", ["lft", "bili-total", "bili-direct", "ast", "alt", "alp", "protein", "albumin"]],
  ["Kidney Function & Electrolytes", ["rft", "urea", "creatinine", "uric-acid", "electrolytes"]],
  ["Lipids", ["lipid", "cholesterol", "tg", "hdl", "ldl"]],
  ["Thyroid", ["t3", "t4", "tsh", "thyroid"]],
  ["Cardiac", ["troponin"]],
  ["Infection & Immunology", ["crp", "aso", "ra", "widal", "typhidot", "dengue", "chikungunya", "malaria-rapid", "malaria-smear", "hbsag", "hcv", "hiv", "vdrl", "viral"]],
  ["Urine", ["urine", "urine-albumin", "urine-sugar", "urine-ketones", "upt"]],
  ["Other Tests", ["stool", "culture", "histopathology"]],
]
export const TEST_GROUPS = GROUPS.map(([name]) => name)
const MENU_ORDER = GROUPS.flatMap(([, keys]) => keys)

// specimen printed on the report and tube label; anything not listed here is serum
const SPECIMEN: Record<string, string[]> = {
  "EDTA Whole Blood": ["cbc", "hb", "tc", "dc", "platelet", "aec", "esr", "smear", "blood-group", "hba1c", "malaria-rapid", "malaria-smear"],
  "Fluoride Plasma": ["fbs", "ppbs", "rbs", "sugar"],
  "Citrate Plasma": ["pt", "aptt"],
  "Capillary Blood": ["bt", "ct"],
  Urine: ["urine", "urine-albumin", "urine-sugar", "urine-ketones", "upt"],
  Stool: ["stool"],
  Culture: ["culture"],
  Tissue: ["histopathology"],
}
const specimenOf = (key: string) => Object.keys(SPECIMEN).find((s) => SPECIMEN[s].includes(key)) ?? "Serum"

export const LAB_PANELS: LabPanel[] = [...PANELS, ...SINGLE_TESTS]
  .map((p) => ({ ...p, notes: p.notes ?? INTERPRETATION[p.key], sample: specimenOf(p.key), group: GROUPS.find(([, keys]) => keys.includes(p.key))?.[0] }))
  .sort((a, b) => MENU_ORDER.indexOf(a.key) - MENU_ORDER.indexOf(b.key))

export const panelByKey = (key: string | null | undefined) => LAB_PANELS.find((p) => p.key === key)

export function refFor(row: LabRow, group: SampleGroup): string {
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

  const n = num(v)
  if (!Number.isFinite(n)) return "NORMAL"
  const range = ref.match(/^([\d.,]+)\s*-\s*([\d.,]+)$/)
  if (range) return n < num(range[1]) ? "LOW" : n > num(range[2]) ? "HIGH" : "NORMAL"
  const below = ref.match(/^<\s*([\d.,]+)$/)
  if (below) return n >= num(below[1]) ? "HIGH" : "NORMAL"
  const above = ref.match(/^>\s*([\d.,]+)$/)
  if (above) return n <= num(above[1]) ? "LOW" : "NORMAL"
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
  if (panelKey === "pt") {
    const test = get("PT Test")
    const control = get("PT Control")
    const isi = values["ISI"]?.trim() ? get("ISI") : 1
    // INR = (patient PT / control PT) ^ ISI
    if (test > 0 && control > 0 && isi > 0) out["INR"] = (test / control) ** isi > 0 ? ((test / control) ** isi).toFixed(2) : ""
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
  }
  return out
}
