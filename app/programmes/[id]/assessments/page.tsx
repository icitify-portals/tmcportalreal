import { getDelegateAssessmentPortal } from "@/lib/actions/programme-assessments"
import { DelegateAssessmentPortal } from "@/components/programme/delegate-assessment-portal"
import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default async function ProgrammeDelegateAssessmentsPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>
    searchParams: Promise<{ reg?: string }>
}) {
    const { id } = await params
    const { reg } = await searchParams

    const res = await getDelegateAssessmentPortal(id, reg)
    if (!res.success || !res.programme) {
        redirect("/programmes")
    }

    return (
        <div className="min-h-screen bg-gray-50 py-6 px-4">
            <DelegateAssessmentPortal
                programmeId={id}
                initialData={res as any}
                regId={reg}
            />
        </div>
    )
}
