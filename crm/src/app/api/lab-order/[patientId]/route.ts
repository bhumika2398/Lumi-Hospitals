import { randomUUID } from "node:crypto"
import { format } from "date-fns"
import { NextResponse } from "next/server"
import { getCurrentUserOrNull } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const ESCAPES: Record<string, string> = { "\\": "\\E\\", "|": "\\F\\", "^": "\\S\\", "~": "\\R\\", "&": "\\T\\" }
const esc = (value: string) => value.replace(/[\r\n]+/g, " ").replace(/[\\|^~&]/g, (c) => ESCAPES[c])

/** HL7 v2.5 ORM^O01 order file for lab analyzers / LIS. The UHID doubles as the sample barcode id. */
export async function GET(req: Request, { params }: { params: Promise<{ patientId: string }> }) {
  const user = await getCurrentUserOrNull()
  if (!user) return new NextResponse("Unauthorized", { status: 401 })

  const { patientId } = await params
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    select: { uhid: true, firstName: true, lastName: true, dob: true, gender: true },
  })
  if (!patient) return new NextResponse("Not found", { status: 404 })

  const requested = (new URL(req.url).searchParams.get("tests") ?? "")
    .split(",")
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean)
  const tests = [...new Set(requested.length ? requested : ["CBC"])].slice(0, 20)

  const now = format(new Date(), "yyyyMMddHHmmss")
  const uhid = esc(patient.uhid)
  const name = `${esc(patient.lastName ?? "")}^${esc(patient.firstName)}`
  // dob is a date-only value stored at UTC midnight
  const dob = patient.dob ? patient.dob.toISOString().slice(0, 10).replace(/-/g, "") : ""
  const sex = patient.gender ? patient.gender[0] : "U"
  const messageId = randomUUID().replace(/-/g, "").slice(0, 20)

  const segments = [
    `MSH|^~\\&|LUMI_CRM|LUMI|LIS|LAB|${now}||ORM^O01^ORM_O01|${messageId}|P|2.5||||||8859/1`,
    `PID|1||${uhid}^^^LUMI^MR||${name}||${dob}|${sex}`,
    ...tests.flatMap((test, i) => [
      `ORC|NW|${uhid}|||||||${now}`,
      `OBR|${i + 1}|${uhid}||${esc(test)}^${esc(test)}^L|||${now}`,
    ]),
  ]
  // HL7 segments are terminated by carriage returns; the header declares Latin-1.
  const body = Buffer.from(segments.join("\r") + "\r", "latin1")

  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/plain; charset=iso-8859-1",
      "Content-Disposition": `attachment; filename="order-${patient.uhid.replace(/[^A-Za-z0-9._-]+/g, "_")}.hl7"`,
      "Cache-Control": "private, no-store",
    },
  })
}
