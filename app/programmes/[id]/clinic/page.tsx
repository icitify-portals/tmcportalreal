import { getPatientClinicTracker } from "@/lib/actions/programme-clinic"
import { PatientClinicTracker } from "@/components/programme/patient-clinic-tracker"
import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default async function PatientClinicPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>
    searchParams: Promise<{ reg?: string; code?: string }>
}) {
    const { id } = await params
    const { reg, code } = await searchParams

    const res = await getPatientClinicTracker(id, { regId: reg, queueCode: code })
    if (!res.success || !res.programme) {
        redirect("/programmes")
    }

    return (
        <div className="min-h-screen bg-gray-50 py-6 px-4">
            <PatientClinicTracker
                programmeId={id}
                initialData={res as any}
                initialRegId={reg}
                initialCode={code}
            />
        </div>
    )
}
