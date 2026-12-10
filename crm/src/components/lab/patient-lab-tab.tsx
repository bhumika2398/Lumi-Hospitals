"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { EntityDialog } from "@/components/shared/entity-dialog"
import { PdfRowActions } from "@/components/shared/pdf-row-actions"
import { DeleteButton } from "@/components/shared/delete-button"
import { LabReportForm } from "@/components/lab/lab-report-form"
import { deleteClinicalReport, type getClinicalReports } from "@/actions/reports"
import { formatDate } from "@/lib/format"
import type { SampleGroup } from "@/lib/lab/templates"

type Reports = Awaited<ReturnType<typeof getClinicalReports>>

export function PatientLabTab({ patientId, group, reports, doctors }: { patientId: string; group: SampleGroup; reports: Reports; doctors: { id: string; name: string }[] }) {
  const lab = reports.filter((r) => r.type === "LAB")
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Lab reports</CardTitle>
        <EntityDialog title="New lab report" triggerLabel="New report" triggerVariant="default">
          {(close) => <LabReportForm patientId={patientId} initialGroup={group} doctors={doctors} onDone={close} />}
        </EntityDialog>
      </CardHeader>
      <CardContent className="space-y-3">
        {lab.length === 0 && <p className="text-sm text-muted-foreground">No lab reports yet.</p>}
        {lab.map((r) => (
          <div key={r.id} className="rounded-lg border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium">{r.title}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(r.reportDate)}
                  {r.labNo ? ` · Lab no. ${r.labNo}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <PdfRowActions kind="report" id={r.id} />
                <DeleteButton onDelete={() => deleteClinicalReport(patientId, r.id)} />
              </div>
            </div>
            <table className="mt-2 w-full text-xs">
              <tbody className="divide-y">
                {r.labResults.map((i) => (
                  <tr key={i.id}>
                    <td className="py-1 pr-2">{i.testName}</td>
                    <td className={`py-1 pr-2 tabular-nums ${i.flag !== "NORMAL" ? "font-semibold text-destructive" : ""}`}>
                      {i.value} {i.unit}
                      {i.flag !== "NORMAL" && ` (${i.flag})`}
                    </td>
                    <td className="py-1 text-muted-foreground">{i.referenceRange}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
