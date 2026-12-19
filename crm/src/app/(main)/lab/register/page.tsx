import { getLabUser } from "@/lib/lab/session"
import { RegisterBill } from "@/components/lab/register-bill"
import { nextUhidPreview, patientInfo, priceLists, testCatalog } from "@/components/lab/registration/server"
import { COLLECTION_TYPES } from "@/components/lab/registration/shared"

export default async function LabRegisterPage({ searchParams }: { searchParams: Promise<{ patientId?: string; edit?: string; collectionType?: string }> }) {
  await getLabUser()
  const sp = await searchParams
  const [billing, editing, nextUhid, tests, lists] = await Promise.all([
    sp.patientId ? patientInfo(sp.patientId) : null,
    sp.edit ? patientInfo(sp.edit) : null,
    nextUhidPreview(),
    testCatalog(),
    priceLists(),
  ])
  const type = COLLECTION_TYPES.some((c) => c.value === sp.collectionType) ? sp.collectionType! : "WALKIN"

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Registration / Billing</h1>
      <RegisterBill key={`${sp.patientId}-${sp.edit}`} billing={billing} editing={editing} nextUhid={nextUhid} tests={tests} lists={lists} collectionType={type} />
    </div>
  )
}
