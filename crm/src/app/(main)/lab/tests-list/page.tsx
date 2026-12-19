import Link from "next/link"
import { Fragment } from "react"
import { getLabUser } from "@/lib/lab/session"
import { isLabHead } from "@/lib/lab/workflow"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { PriceCell } from "@/components/lab/registration/price-cell"
import { testCatalog } from "@/components/lab/registration/server"
import { rupees, selectCls } from "@/components/lab/registration/shared"

export default async function LabTestsListPage({ searchParams }: { searchParams: Promise<{ q?: string; department?: string }> }) {
  const user = await getLabUser()
  const head = isLabHead(user.role)
  const sp = await searchParams
  const q = (sp.q ?? "").trim().toLowerCase()
  const department = sp.department ?? ""
  const all = await testCatalog()
  const departments = [...new Set(all.map((t) => t.group))]
  const tests = all.filter((t) => (!department || t.group === department) && (!q || [t.name, t.code, t.group, ...t.parameters].some((v) => v.toLowerCase().includes(q))))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Tests List</h1>
        <ExportCsvButton
          name="lab-tests.csv"
          rows={[["Code", "Test name", "Group", "Sample type", "Price", "Parameters"], ...tests.map((t) => [t.code, t.name, t.group, t.sampleType, t.price === null ? "" : String(t.price), t.parameters.join("; ")])]}
        />
      </div>
      <form key={`${q}${department}`} className="lab-toolbar flex flex-wrap items-end gap-2 text-xs">
        <label className="min-w-56 flex-1">Search<Input name="q" defaultValue={sp.q ?? ""} placeholder="Test name, code or parameter" /></label>
        <label>Group<select name="department" defaultValue={department} className={selectCls}><option value="">All groups</option>{departments.map((d) => <option key={d}>{d}</option>)}</select></label>
        <Button type="submit">Filter</Button>
        <Button variant="ghost" nativeButton={false} render={<Link href="/lab/tests-list">Reset</Link>} />
      </form>
      <Card>
        <CardContent className="overflow-x-auto">
          <p className="pb-2 text-xs text-muted-foreground">{tests.length} test(s){head ? "" : ". Only the lab head can change prices."}</p>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                {["Code", "Test name", "Department", "Sample type", "Parameters", "Price"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {tests.map((t, i) => (
                <Fragment key={t.name}>
                {t.group !== tests[i - 1]?.group && <tr><td colSpan={6} className="bg-muted p-2 text-xs font-bold uppercase">{t.group} ({tests.filter((x) => x.group === t.group).length})</td></tr>}
                <tr className="border-b align-top">
                  <td className="p-2 font-mono text-xs">{t.code}</td>
                  <td className="p-2 font-medium">{t.name}</td>
                  <td className="p-2">{t.department}</td>
                  <td className="p-2">{t.sampleType}</td>
                  <td className="p-2">
                    {t.parameters.length ? (
                      <details>
                        <summary className="cursor-pointer text-primary">{t.parameters.length} parameter(s)</summary>
                        <ul className="pt-1 text-xs text-muted-foreground">{t.parameters.map((p, i) => <li key={i}>{p}</li>)}</ul>
                      </details>
                    ) : "-"}
                  </td>
                  <td className="p-2">{head ? <PriceCell key={`${t.name}-${t.price}`} name={t.name} department={t.department} price={t.price} /> : t.price === null ? "Not set" : rupees(t.price)}</td>
                </tr>
                </Fragment>
              ))}
              {tests.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No tests match.</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
