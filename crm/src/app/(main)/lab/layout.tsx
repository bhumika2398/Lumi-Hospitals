import { getLabUserOrNull } from "@/lib/lab/session"
import { LabSignIn } from "@/components/lab/lab-sign-in"
import { FitTables } from "@/components/lab/fit-tables"
import { LabTopBar } from "@/components/lab/lab-top-bar"

export default async function LabLayout({ children }: { children: React.ReactNode }) {
  // second sign-in: nothing under /lab is rendered until a lab portal is signed into
  const user = await getLabUserOrNull()
  return (
    <div className="lab-ui">
      {user ? (
        <>
          <LabTopBar name={user.name} head={user.role === "LAB_HEAD"} />
          {children}
          <FitTables />
        </>
      ) : (
        <LabSignIn />
      )}
    </div>
  )
}
