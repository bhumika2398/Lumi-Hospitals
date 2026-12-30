// Config for the generic laboratory registers at /lab/m/<slug>. Safe to import on the client.
// Records are LabRecord rows: kind = slug, data = { <field key>: value }.
// Dates are "YYYY-MM-DD", times "HH:mm", numbers are numbers, everything else strings.

export interface LabField {
  key: string
  label: string
  type: "text" | "textarea" | "number" | "date" | "time" | "tel" | "email" | "select"
  options?: string[]
  required?: boolean
}

export interface LabModule {
  slug: string
  title: string
  description: string
  head?: boolean // lab head only
  fields: LabField[]
  columns: string[] // field keys shown in the list
  filters: string[] // select field keys offered as list filters
  dateKey?: string // field the from/to filter applies to
  defaults?: Record<string, string> // filter values preselected on opening
}

const f = (key: string, label: string, type: LabField["type"] = "text", required = false): LabField => ({ key, label, type, required })
const pick = (key: string, label: string, options: string[], required = false): LabField => ({ key, label, type: "select", options, required })
/** Every register has a `status`; the first option is what a new record starts with. */
const status = (...options: string[]) => pick("status", "Status", options, true)

const DEPARTMENTS = ["HAEMATOLOGY", "BIOCHEMISTRY", "SEROLOGY", "CLINICAL PATHOLOGY", "MICROBIOLOGY", "HISTOPATHOLOGY", "MOLECULAR BIOLOGY", "OTHER"]

export const LAB_MODULES: LabModule[] = [
  {
    slug: "appointments",
    title: "Appointments",
    description: "Booked visits for sample collection and tests.",
    fields: [f("date", "Date", "date", true), f("time", "Time", "time", true), f("patientName", "Patient name", "text", true), f("uhid", "UHID"), f("phone", "Phone", "tel", true), f("tests", "Tests", "text", true), f("referrer", "Referred by"), f("branch", "Branch"), status("Booked", "Confirmed", "Arrived", "Completed", "Cancelled", "No show"), f("notes", "Notes", "textarea")],
    columns: ["date", "time", "patientName", "uhid", "phone", "tests", "referrer", "status"],
    filters: ["status"],
    dateKey: "date",
  },
  {
    slug: "home-collection",
    title: "Home Collection",
    description: "Home visits by phlebotomists.",
    fields: [f("date", "Visit date", "date", true), f("time", "Slot time", "time", true), f("patientName", "Patient name", "text", true), f("uhid", "UHID"), f("phone", "Phone", "tel", true), f("address", "Address", "textarea", true), f("area", "Area"), f("tests", "Tests", "text", true), f("phlebotomist", "Phlebotomist"), f("amount", "Amount (₹)", "number"), pick("paymentStatus", "Payment", ["Unpaid", "Paid", "Partially paid"]), status("Requested", "Assigned", "Collected", "Delivered to lab", "Cancelled")],
    columns: ["date", "time", "patientName", "phone", "area", "tests", "phlebotomist", "amount", "paymentStatus", "status"],
    filters: ["status", "paymentStatus"],
    dateKey: "date",
  },
  {
    slug: "b2b-collection",
    title: "B2B Collection",
    description: "Sample pickups from partner labs, clinics and hospitals.",
    fields: [f("date", "Pickup date", "date", true), f("client", "Client", "text", true), f("collectionCentre", "Collection centre"), f("contactPerson", "Contact person"), f("phone", "Phone", "tel"), f("samples", "No. of samples", "number", true), f("tests", "Tests", "textarea"), f("pickupBy", "Picked up by"), f("amount", "Amount (₹)", "number"), status("Scheduled", "Picked up", "Received at lab", "Billed", "Cancelled")],
    columns: ["date", "client", "collectionCentre", "samples", "tests", "pickupBy", "amount", "status"],
    filters: ["status"],
    dateKey: "date",
  },
  {
    slug: "cash-transfer",
    title: "Cash Transfer",
    description: "Cash handed over from counters to accounts or bank.",
    fields: [f("date", "Date", "date", true), f("fromCounter", "From", "text", true), f("toAccount", "To", "text", true), f("amount", "Amount (₹)", "number", true), pick("mode", "Mode", ["Cash", "Bank deposit", "UPI", "Cheque"], true), f("reference", "Reference no"), f("handedBy", "Handed over by", "text", true), f("receivedBy", "Received by"), status("Pending", "Received", "Rejected"), f("remarks", "Remarks", "textarea")],
    columns: ["date", "fromCounter", "toAccount", "amount", "mode", "reference", "handedBy", "receivedBy", "status"],
    filters: ["status", "mode"],
    dateKey: "date",
  },
  {
    slug: "accession-settings",
    title: "Accession Settings",
    description: "Rules for receiving samples: containers, volumes, stability and rejection reasons.",
    fields: [f("name", "Setting / rule", "text", true), pick("category", "Category", ["Sample container", "Minimum volume", "Rejection reason", "Stability", "Barcode", "Workflow"], true), pick("department", "Department", ["ALL", ...DEPARTMENTS]), f("value", "Value", "text", true), status("Enabled", "Disabled"), f("notes", "Notes", "textarea")],
    columns: ["name", "category", "department", "value", "status"],
    filters: ["category", "department", "status"],
  },
  {
    slug: "waiting-list-settings",
    title: "Waiting List Settings",
    description: "Turnaround targets, alerts and display rules for the waiting list.",
    fields: [f("name", "Setting", "text", true), pick("category", "Category", ["TAT target", "Alert", "Auto assignment", "Columns", "Workflow"], true), pick("department", "Department", ["ALL", ...DEPARTMENTS]), f("value", "Value", "text", true), status("Enabled", "Disabled"), f("notes", "Notes", "textarea")],
    columns: ["name", "category", "department", "value", "status"],
    filters: ["category", "department", "status"],
  },
  {
    slug: "rtpcr",
    title: "RT-PCR Plating",
    description: "Plate layout, runs and results for molecular tests.",
    fields: [f("date", "Run date", "date", true), f("plateNo", "Plate no", "text", true), f("well", "Well", "text", true), f("sampleId", "Sample ID", "text", true), f("patientName", "Patient name"), f("target", "Test / target", "text", true), f("kit", "Kit / lot"), f("instrument", "Instrument"), f("ctValue", "Ct value", "number"), pick("result", "Result", ["Pending", "Negative", "Positive", "Inconclusive", "Repeat"], true), f("technician", "Technician"), status("Plated", "Running", "Completed")],
    columns: ["date", "plateNo", "well", "sampleId", "patientName", "target", "ctValue", "result", "status"],
    filters: ["result", "status"],
    dateKey: "date",
  },
  {
    slug: "inventory",
    title: "Inventory Management",
    description: "Reagents, kits, controls and consumables.",
    fields: [f("name", "Item", "text", true), pick("category", "Category", ["Reagent", "Kit", "Consumable", "Control", "Calibrator", "Stationery"], true), pick("department", "Department", DEPARTMENTS), f("lotNo", "Lot no"), f("vendor", "Vendor"), f("quantity", "Quantity", "number", true), f("unit", "Unit", "text", true), f("reorderLevel", "Reorder level", "number"), f("unitCost", "Unit cost (₹)", "number"), f("expiry", "Expiry date", "date"), f("location", "Storage location"), status("In stock", "Low stock", "Out of stock", "Ordered", "Expired")],
    columns: ["name", "category", "lotNo", "vendor", "quantity", "unit", "reorderLevel", "expiry", "location", "status"],
    filters: ["category", "department", "status"],
  },
  {
    slug: "quality-control",
    title: "Quality Control",
    description: "Daily internal QC runs against target and SD.",
    fields: [f("date", "Run date", "date", true), pick("department", "Department", DEPARTMENTS, true), f("instrument", "Instrument", "text", true), f("analyte", "Analyte", "text", true), pick("level", "Control level", ["Level 1", "Level 2", "Level 3"], true), f("lotNo", "Control lot"), f("target", "Target mean", "number", true), f("sd", "SD", "number", true), f("observed", "Observed", "number", true), pick("result", "Result", ["Pass", "Warning", "Fail"], true), f("doneBy", "Done by"), status("Pending review", "Accepted", "Rejected"), f("action", "Corrective action", "textarea")],
    columns: ["date", "instrument", "analyte", "level", "target", "sd", "observed", "result", "doneBy", "status"],
    filters: ["department", "level", "result", "status"],
    dateKey: "date",
  },
  {
    slug: "proficiency",
    title: "Proficiency Testing",
    description: "External quality assessment (EQAS) cycles and scores.",
    fields: [f("date", "Due / report date", "date", true), f("provider", "EQAS provider", "text", true), f("cycle", "Cycle", "text", true), pick("department", "Department", DEPARTMENTS, true), f("analyte", "Analyte", "text", true), f("reported", "Our value"), f("peerMean", "Peer group mean"), f("zScore", "Z score", "number"), pick("result", "Result", ["Awaited", "Satisfactory", "Warning", "Unsatisfactory"]), status("Due", "Submitted", "Evaluated"), f("notes", "Notes", "textarea")],
    columns: ["date", "provider", "cycle", "analyte", "reported", "peerMean", "zScore", "result", "status"],
    filters: ["department", "result", "status"],
    dateKey: "date",
  },
  {
    slug: "panel-master",
    title: "Drug Master / Panel Master",
    description: "Test panels, profiles and antibiotic or drug panels.",
    fields: [f("name", "Panel / drug name", "text", true), f("code", "Code"), pick("type", "Type", ["Test panel", "Health profile", "Antibiotic panel", "Drug panel", "Drug"], true), pick("department", "Department", DEPARTMENTS, true), f("components", "Tests / drugs included", "textarea", true), f("sampleType", "Sample type"), f("price", "Price (₹)", "number"), f("tatHours", "TAT (hours)", "number"), status("Active", "Inactive")],
    columns: ["name", "code", "type", "department", "components", "price", "tatHours", "status"],
    filters: ["type", "department", "status"],
  },
  {
    slug: "instruments",
    title: "Instrument Management",
    description: "Analysers and equipment with service and calibration dates.",
    fields: [f("name", "Instrument", "text", true), f("model", "Model"), f("serialNo", "Serial no", "text", true), f("manufacturer", "Manufacturer"), pick("department", "Department", DEPARTMENTS, true), pick("interface", "Interfacing", ["Manual", "Unidirectional", "Bidirectional"]), f("installedOn", "Installed on", "date"), f("lastService", "Last service", "date"), f("nextCalibration", "Next calibration", "date"), f("vendor", "AMC vendor"), status("Active", "Under maintenance", "Out of service")],
    columns: ["name", "model", "serialNo", "department", "interface", "lastService", "nextCalibration", "vendor", "status"],
    filters: ["department", "status"],
  },
  {
    slug: "misc-tests",
    title: "Miscellaneous Tests",
    description: "Any test or service outside the standard menu: record, price and result it here.",
    fields: [f("date", "Date", "date", true), f("testName", "Test / service", "text", true), f("patientName", "Patient name", "text", true), f("uhid", "UHID"), f("phone", "Phone", "tel"), pick("department", "Department", DEPARTMENTS), f("sampleType", "Sample / specimen"), f("referrer", "Referred by"), f("price", "Price (₹)", "number"), f("result", "Result / findings", "textarea"), f("notes", "Notes", "textarea"), status("Booked", "Sample received", "In progress", "Reported", "Cancelled")],
    columns: ["date", "testName", "patientName", "uhid", "department", "referrer", "price", "result", "status"],
    filters: ["department", "status"],
    dateKey: "date",
  },
  {
    slug: "critical-values",
    title: "Critical Value Data",
    description: "Alert limits for each test. A result outside these limits is a critical value that must be called out.",
    fields: [f("analyte", "Test / analyte", "text", true), pick("department", "Department", DEPARTMENTS, true), f("unit", "Unit"), pick("ageGroup", "Applies to", ["All", "Adult male", "Adult female", "Child", "Newborn / infant"]), f("criticalLow", "Critical low", "number"), f("criticalHigh", "Critical high", "number"), f("callTo", "Call to (person / ward)"), f("action", "Action to take", "textarea"), f("source", "Source / reference"), status("Active", "Inactive")],
    columns: ["analyte", "department", "ageGroup", "criticalLow", "criticalHigh", "unit", "callTo", "status"],
    filters: ["department", "ageGroup", "status"],
  },
  {
    slug: "referrals",
    title: "Referral Management",
    description: "Referring doctors, hospitals and clinics.",
    head: true,
    fields: [f("name", "Referrer name", "text", true), pick("type", "Type", ["Doctor", "Hospital", "Clinic", "Lab", "Other"], true), f("speciality", "Speciality"), f("phone", "Phone", "tel"), f("email", "Email", "email"), f("area", "Area"), f("commission", "Commission %", "number"), status("Active", "Inactive")],
    columns: ["name", "type", "speciality", "phone", "area", "commission", "status"],
    filters: ["type", "status"],
  },
  {
    slug: "organisations",
    title: "Organisation Management",
    description: "Corporates and partners billed on credit.",
    head: true,
    fields: [f("name", "Organisation name", "text", true), pick("type", "Type", ["Corporate", "Hospital", "Clinic", "Insurance TPA", "Government", "Health camp"], true), f("contactPerson", "Contact person"), f("phone", "Phone", "tel"), f("email", "Email", "email"), f("address", "Address", "textarea"), pick("billingCycle", "Billing cycle", ["Monthly", "Fortnightly", "Weekly", "Per visit"]), f("creditLimit", "Credit limit (₹)", "number"), f("discount", "Discount %", "number"), status("Active", "On hold", "Inactive")],
    columns: ["name", "type", "contactPerson", "phone", "billingCycle", "creditLimit", "discount", "status"],
    filters: ["type", "status"],
  },
  {
    slug: "branches",
    title: "Branch Management",
    description: "Main lab and collection centres.",
    head: true,
    fields: [f("name", "Branch name", "text", true), f("code", "Code", "text", true), pick("type", "Type", ["Main lab", "Satellite lab", "Collection centre"], true), f("address", "Address", "textarea"), f("phone", "Phone", "tel"), f("inCharge", "In charge"), f("timings", "Timings"), status("Active", "Closed")],
    columns: ["name", "code", "type", "address", "phone", "inCharge", "timings", "status"],
    filters: ["type", "status"],
  },
  {
    slug: "insurance",
    title: "Insurance Management",
    description: "Insurers and TPAs accepted by the laboratory.",
    head: true,
    fields: [f("name", "Insurer", "text", true), f("tpa", "TPA"), f("contactPerson", "Contact person"), f("phone", "Phone", "tel"), f("email", "Email", "email"), f("discount", "Tariff discount %", "number"), f("creditDays", "Credit days", "number"), f("validTill", "Agreement valid till", "date"), status("Active", "Under renewal", "Inactive")],
    columns: ["name", "tpa", "contactPerson", "phone", "discount", "creditDays", "validTill", "status"],
    filters: ["status"],
  },
  {
    slug: "expenses",
    title: "Expense Management",
    description: "Laboratory expenses. These feed the finance dashboard and reports.",
    head: true,
    fields: [f("date", "Date", "date", true), pick("category", "Category", ["Reagents", "Consumables", "Outsourced tests", "Salary", "Rent", "Utilities", "Maintenance", "Equipment", "Marketing", "Other"], true), f("description", "Description", "text", true), f("amount", "Amount (₹)", "number", true), f("paidTo", "Paid to"), pick("method", "Mode", ["Cash", "Card", "UPI", "Net banking", "Cheque"], true), f("reference", "Reference no"), status("Paid", "Pending", "Cancelled")],
    columns: ["date", "category", "description", "amount", "paidTo", "method", "status"],
    filters: ["category", "method", "status"],
    dateKey: "date",
  },
  {
    slug: "marketing",
    title: "Marketing Management",
    description: "Campaigns, health camps and referral outreach.",
    head: true,
    fields: [f("date", "Start date", "date", true), f("name", "Campaign", "text", true), pick("channel", "Channel", ["Health camp", "Doctor visit", "Digital", "Print", "WhatsApp", "SMS", "Corporate tie-up"], true), f("area", "Area"), f("owner", "Owner"), f("budget", "Budget (₹)", "number"), f("spent", "Spent (₹)", "number"), f("leads", "Leads", "number"), f("conversions", "Conversions", "number"), status("Planned", "Running", "Completed", "Cancelled"), f("notes", "Notes", "textarea")],
    columns: ["date", "name", "channel", "area", "owner", "budget", "spent", "leads", "conversions", "status"],
    filters: ["channel", "status"],
    dateKey: "date",
  },
]

export const labModule = (slug: string) => LAB_MODULES.find((m) => m.slug === slug)

/** slug -> field keys, for anything that fills the registers. */
export const LAB_MODULE_FIELD_KEYS: Record<string, string[]> = Object.fromEntries(LAB_MODULES.map((m) => [m.slug, m.fields.map((x) => x.key)]))
