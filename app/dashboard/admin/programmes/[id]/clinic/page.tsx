import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { ClinicDesk } from "@/components/admin/programmes/clinic-desk"
import { getClinicAdminDashboard } from "@/lib/actions/programme-clinic"
import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default async function AdminProgrammeClinicPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>
    searchParams: Promise<{ zone?: string }>
}) {
    const { id } = await params
    const { zone } = await searchParams

    const res = await getClinicAdminDashboard(id, zone)
    if (!res.success || !res.programme) {
        redirect(`/dashboard/admin/programmes/${id}/registrations`)
    }

    return (
        <DashboardLayout>
            <div className="flex-1 p-4 md:p-8 pt-6">
                <ClinicDesk
                    programmeId={id}
                    initialData={res as any}
                    initialZone={zone || "ALL"}
                />
            </div>
        </DashboardLayout>
    )
}
