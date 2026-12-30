// The laboratory's left-hand menu. `count` is a key of labMenuState().counts; `head` = lab head only.
export interface LabItem {
  label: string
  href: string
  count?: string
  head?: boolean
  section?: string
}
export interface LabGroup {
  label: string
  head?: boolean
  items: LabItem[]
}

const wl = (label: string, key: string): LabItem => ({ label, href: `/lab/worklist?status=${key}`, count: key })

const reg = (label: string, slug: string): LabItem => ({ label, href: `/lab/m/${slug}` })
const under = (section: string, items: LabItem[]): LabItem[] => items.map((i) => ({ ...i, section }))

export const LAB_MENU: LabGroup[] = [
  {
    label: "Registration",
    items: [
      ...under("Front desk", [
        { label: "Registration / Billing", href: "/lab/register" },
        { label: "Bill Patient", href: "/lab/bill-patient" },
        { label: "Patient Search", href: "/lab/search" },
      ]),
      ...under("Bookings", [
        reg("Appointments", "appointments"),
        reg("Home Collection", "home-collection"),
        reg("B2B Collection", "b2b-collection"),
      ]),
      ...under("Money", [
        { label: "Billing History", href: "/lab/billing-history" },
        reg("Cash Transfer", "cash-transfer"),
        { label: "Collection Reports", href: "/lab/collection-reports" },
      ]),
      ...under("Records", [
        { label: "Tests List", href: "/lab/tests-list" },
      ]),
    ],
  },
  {
    label: "Accession",
    items: [
      ...under("Samples (step 1: receive)", [
        { label: "Pending Accession", href: "/lab/accession?tab=pending", count: "accession" },
        { label: "Pending Collection", href: "/lab/accession?tab=collection", count: "collection" },
        { label: "Accessed", href: "/lab/accession?tab=accessed" },
        { label: "Rejected Samples", href: "/lab/accession?tab=rejected", count: "rejected" },
      ]),
      ...under("Tools", [
        reg("Accession Settings", "accession-settings"),
        { label: "Advanced Search", href: "/lab/advanced-search" },
      ]),
    ],
  },
  {
    label: "Waiting List",
    items: [
      ...under("Step 2: enter values", [
        wl("Pending Reports", "pending"),
        wl("All Tests", "all"),
        wl("Incomplete", "incomplete"),
        wl("Partially Completed", "partial"),
        wl("Assigned to Me", "mine"),
        wl("Active Reruns", "rerun"),
        wl("Rerun Completed", "rerun-done"),
      ]),
      ...under("Step 3: review, sign, release", [
        wl("Pending Approvals", "completed"),
        wl("Partially Approved / Signed", "partially-signed"),
        wl("Approved / Signed", "signed"),
        wl("Completed", "done"),
        wl("Preliminary Released", "preliminary"),
        wl("Auto Approval Queue", "auto"),
      ]),
      ...under("Needs attention", [
        wl("Emergency Reports", "emergency"),
        wl("Critical Reports", "critical"),
        wl("TAT Exceeded", "tat"),
        wl("Outsourced", "outsourced"),
        wl("Cancelled Reports", "cancelled"),
      ]),
      ...under("Setup", [
        reg("Settings", "waiting-list-settings"),
      ]),
    ],
  },
  {
    label: "Reports & Trends",
    items: [
      ...under("Study and trends", [
        { label: "Peripheral Smear Study", href: "/lab/smear" },
        { label: "Patient Trends", href: "/lab/trends" },
      ]),
      ...under("Reports", [
        { label: "Lab Reports", href: "/lab?view=reports" },
        { label: "Report Prints", href: "/lab/report-prints" },
        { label: "Archives / Dispatched", href: "/lab/archives", count: "dispatched" },
        { label: "Signature", href: "/lab/signature", head: true },
      ]),
    ],
  },
  {
    label: "Operation",
    items: [
      ...under("", [
        { label: "Operations Dashboard", href: "/lab/operations" },
      ]),
    ],
  },
  {
    label: "Worklists & Operations",
    items: [
      ...under("Worklists", [
        { label: "Test-wise Waiting List", href: "/lab/worklist?status=all&view=test" },
        { label: "Critical Callout Worklist", href: "/lab/critical" },
      ]),
      ...under("Tracking", [
        { label: "Operation / Test Status", href: "/lab/test-status" },
        { label: "Sample Tracking", href: "/lab/sample-tracking" },
        { label: "TAT Analytics", href: "/lab/tat" },
        { label: "Operational Export", href: "/lab/export" },
        reg("RT-PCR Plating", "rtpcr"),
      ]),
      ...under("Lab management", [
        reg("Proficiency Testing", "proficiency"),
        reg("Drug Master / Panel Master", "panel-master"),
        reg("Instrument Management", "instruments"),
      ]),
    ],
  },
  {
    label: "Laboratory",
    items: [
      ...under("", [
        { label: "Inventory Management", href: "/lab/inventory" },
        { label: "Quality Control", href: "/lab/qc" },
        { label: "Outsourced Lab Reports", href: "/lab/referral" },
        reg("Miscellaneous Tests", "misc-tests"),
        { label: "Miscellaneous Billing History", href: "/lab/billing-history?org=Miscellaneous+Test" },
        { label: "Critical Value Data", href: "/lab/critical?tab=log" },
      ]),
    ],
  },
  {
    label: "Finance",
    head: true,
    items: [
      ...under("Money", [
        { label: "Finance Dashboard", href: "/lab/finance" },
        { label: "Export", href: "/lab/finance/export" },
        { label: "Bill List", href: "/lab/finance/bills" },
        { label: "Invoicing", href: "/lab/finance/invoicing" },
        { label: "MIS Reports", href: "/lab/finance/mis" },
        { label: "Financial Reports", href: "/lab/finance/reports" },
      ]),
      ...under("Management", [
        reg("Referral Management", "referrals"),
        reg("Branch Management", "branches"),
        reg("Insurance Management", "insurance"),
        reg("Expense Management", "expenses"),
        reg("Marketing Management", "marketing"),
      ]),
    ],
  },
]
