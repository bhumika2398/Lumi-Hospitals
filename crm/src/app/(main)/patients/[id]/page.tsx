import { notFound } from "next/navigation"
import { getPatientById, listAllTags, getPatientPrescriptions } from "@/actions/patients"
import { getPatientTimeline } from "@/actions/timeline"
import { getPatientCrmData } from "@/actions/crm"
import { getAllStaff, getCurrentUser, getDoctors } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { PatientHistoryButtons } from "@/components/patients/history-buttons"
import { SectionBar } from "@/components/shared/section-bar"
import { PatientLabTab } from "@/components/lab/patient-lab-tab"
import { ConsultationSheets, NewPrescription } from "@/components/emr/patient-clinical-forms"
import { canUseSection, type SectionKey } from "@/lib/sections"
import { defaultGroup } from "@/lib/lab/templates"
import { calculateAge } from "@/lib/format"
import { getEncountersForPatient } from "@/actions/encounters"
import { getClinicalHistory } from "@/actions/history"
import { getClinicalReports } from "@/actions/reports"
import { getPatientRecords } from "@/actions/records"
import { getPatientBillingSummary } from "@/actions/billing"
import { patientDisplayName } from "@/lib/format"
import { PatientHeader } from "@/components/patients/profile/patient-header"
import { OverviewTab } from "@/components/patients/profile/overview-tab"
import { FamilyInsuranceTab } from "@/components/patients/profile/family-insurance-tab"
import { MedicalTab } from "@/components/patients/profile/medical-tab"
import { DocumentsTab } from "@/components/patients/profile/documents-tab"
import { PreferencesTab } from "@/components/patients/profile/preferences-tab"
import { TimelineTab } from "@/components/patients/profile/timeline-tab"
import { CrmTab } from "@/components/patients/profile/crm-tab"
import { EncountersTab } from "@/components/emr/encounters-tab"
import { PrescriptionsTab } from "@/components/patients/profile/prescriptions-tab"
import { ClinicalHistoryTab } from "@/components/emr/clinical-history-tab"
import { RecordsTab } from "@/components/emr/records-tab"
import { PatientBillingTab } from "@/components/billing/patient-billing-tab"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export default async function PatientProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const { id } = await params
  const { tab } = await searchParams
  const user = await getCurrentUser()
  const patient = await getPatientById(id)
  if (!patient) notFound()

  const [
    timeline,
    crmData,
    staff,
    allTags,
    encounters,
    prescriptions,
    clinicalHistory,
    reports,
    records,
    billingSummary,
    doctorList,
    medicineRows,
    sheets,
    templates,
  ] = await Promise.all([
    getPatientTimeline(id),
    getPatientCrmData(id),
    getAllStaff(),
    listAllTags(),
    getEncountersForPatient(id),
    getPatientPrescriptions(id),
    getClinicalHistory(id),
    getClinicalReports(id),
    getPatientRecords(id),
    getPatientBillingSummary(id),
    getDoctors(),
    prisma.inventoryItem.findMany({ where: { active: true }, select: { name: true }, orderBy: { name: "asc" } }),
    prisma.clinicalSheet.findMany({ where: { patientId: id }, include: { doctor: { select: { name: true } } }, orderBy: { createdAt: "desc" } }),
    prisma.doctorTemplate.findMany({ where: { type: "CONSULTATION" }, orderBy: { name: "asc" } }),
  ])
  const clinician = user.role === "ADMIN" || user.role === "DOCTOR"
  const doctors = doctorList.map((d) => ({ id: d.id, name: d.name }))
  const medicines = [...new Set(medicineRows.map((m) => m.name))]
  const age = calculateAge(patient.dob)
  const labCount = reports.filter((r) => r.type === "LAB").length
  const bar = (section: SectionKey) => (canUseSection(user, section) ? <SectionBar section={section} id={id} /> : null)

  const fullName = patientDisplayName(patient)

  return (
    <div className="space-y-6">
      <PatientHistoryButtons patientId={id} />
      <PatientHeader patient={patient} allTags={allTags} />

      <Tabs defaultValue={tab ?? "overview"}>
        <TabsList className="!h-auto w-full flex-wrap justify-start gap-1 print:hidden">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="encounters">Consultations ({encounters.length})</TabsTrigger>
          <TabsTrigger value="prescriptions">Prescriptions ({prescriptions.length})</TabsTrigger>
          <TabsTrigger value="reports">Reports ({labCount})</TabsTrigger>
          <TabsTrigger value="documents">Documents ({patient.documents.length})</TabsTrigger>
          <TabsTrigger value="records">Records ({reports.length - labCount + records.referralNotes.length + records.certificates.length})</TabsTrigger>
          <TabsTrigger value="billing">Billing</TabsTrigger>
          <TabsTrigger value="family">Family & Insurance</TabsTrigger>
          <TabsTrigger value="medical">Medical History</TabsTrigger>
          <TabsTrigger value="history">Clinical Details</TabsTrigger>
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
          <TabsTrigger value="crm">CRM</TabsTrigger>
          <TabsTrigger value="preferences">Preferences</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          {bar("patient-details")}
          <OverviewTab
            patient={patient}
            encounters={encounters}
            prescriptions={prescriptions}
            reports={reports}
            records={records}
          />
        </TabsContent>
        <TabsContent value="encounters" className="mt-4">
          {bar("patient-consultations")}
          {clinician && <ConsultationSheets patientId={id} doctors={doctors} templates={templates} sheets={sheets} />}
          <EncountersTab patientId={id} encounters={encounters} />
        </TabsContent>
        <TabsContent value="prescriptions" className="mt-4">
          {bar("patient-prescriptions")}
          {clinician && (
            <div className="mb-3 flex justify-end">
              <NewPrescription patientId={id} doctors={doctors} medicines={medicines} />
            </div>
          )}
          <PrescriptionsTab
            patientName={fullName}
            uhid={patient.uhid}
            prescriptions={prescriptions}
          />
        </TabsContent>
        <TabsContent value="reports" className="mt-4">
          {bar("patient-reports")}
          <PatientLabTab doctors={doctors} patientId={id} group={defaultGroup(patient.gender, age)} reports={reports} />
        </TabsContent>
        <TabsContent value="documents" className="mt-4">
          {bar("patient-documents")}
          <DocumentsTab patient={patient} />
        </TabsContent>
        <TabsContent value="records" className="mt-4">
          {bar("patient-records")}
          <RecordsTab patientId={id} reports={reports} records={records} />
        </TabsContent>
        <TabsContent value="billing" className="mt-4">
          {bar("patient-billing")}
          <PatientBillingTab patientId={id} summary={billingSummary} />
        </TabsContent>
        <TabsContent value="family" className="mt-4">
          {bar("patient-family")}
          <FamilyInsuranceTab patient={patient} />
        </TabsContent>
        <TabsContent value="medical" className="mt-4">
          {bar("patient-medical")}
          <MedicalTab patient={patient} />
        </TabsContent>
        <TabsContent value="history" className="mt-4">
          {bar("patient-medical")}
          <ClinicalHistoryTab patientId={id} data={clinicalHistory} />
        </TabsContent>
        <TabsContent value="timeline" className="mt-4">
          <TimelineTab events={timeline} />
        </TabsContent>
        <TabsContent value="crm" className="mt-4">
          <CrmTab patientId={id} data={crmData} staff={staff} />
        </TabsContent>
        <TabsContent value="preferences" className="mt-4">
          <PreferencesTab patient={patient} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

