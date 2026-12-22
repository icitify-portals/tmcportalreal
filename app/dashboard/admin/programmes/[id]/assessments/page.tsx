import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { AssessmentStudio } from "@/components/admin/programmes/assessment-studio"
import { getAssessmentAdminDashboard } from "@/lib/actions/programme-assessments"
import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default async function AdminProgrammeAssessmentsPage({
    params,
}: {
    params: Promise<{ id: string }>
}) {
    const { id } = await params
    const res = await getAssessmentAdminDashboard(id)
    if (!res.success || !res.programme) {
        redirect(`/dashboard/admin/programmes/${id}/registrations`)
    }

    return (
        <DashboardLayout>
            <div className="flex-1 p-4 md:p-8 pt-6">
                <AssessmentStudio programmeId={id} initialData={res as any} />
            </div>
        </DashboardLayout>
    )
}
