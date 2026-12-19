import { getLabUser } from "@/lib/lab/session"
import { isLabHead } from "@/lib/lab/workflow"
import { SignatureManager } from "@/components/emr/signature-manager"

export default async function LabSignaturePage() {
  const user = await getLabUser()
  if (!isLabHead(user.role)) return <p className="rounded-lg border p-4 text-sm">Only the lab head signs reports.</p>
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Signature</h1>
        <p className="text-sm text-muted-foreground">Stamped on every lab report you review and sign.</p>
      </div>
      <SignatureManager allowUpload doctors={[{ id: user.id, name: user.name, specialization: user.specialization }]} />
    </div>
  )
}
