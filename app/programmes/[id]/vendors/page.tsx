import {
    getProgrammeVendors,
    getProgrammeCampDetails,
    getAssignedBusinessOfficer,
    lookupVendorApplications,
} from "@/lib/actions/programme-camp-ops"
import { getServerSession } from "@/lib/session"
import { notFound } from "next/navigation"
import { PublicNav } from "@/components/layout/public-nav"
import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import { CampBusinessPortal } from "@/components/programme/camp-business-portal"
import { Suspense } from "react"

export const dynamic = "force-dynamic"

export default async function PublicCampVendorsPage({
    params,
}: {
    params: Promise<{ id: string }>
}) {
    const { id } = await params
    const [prog, vendorsRes, officerRes, session, myAppsRes] = await Promise.all([
        getProgrammeCampDetails(id),
        getProgrammeVendors(id, { onlyLicensed: true }),
        getAssignedBusinessOfficer(id),
        getServerSession(),
        lookupVendorApplications(id),
    ])

    if (!prog) return notFound()

    const licensedVendors = vendorsRes.success ? vendorsRes.data : []
    const myApplications = myAppsRes.success ? myAppsRes.data : []

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col">
            <PublicNav />
            <main className="flex-1 max-w-5xl w-full mx-auto p-4 md:p-8 space-y-6">
                {/* Header Navigation */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-4">
                    <Link
                        href={`/programmes/${id}/schedule`}
                        className="inline-flex items-center text-sm font-semibold text-emerald-700 hover:text-emerald-800 transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to Camp Schedule
                    </Link>
                    <div className="flex items-center gap-2">
                        <Link
                            href={`/programmes/${id}/meals`}
                            className="text-xs font-bold text-gray-600 hover:text-emerald-700 bg-white border border-gray-200 px-3 py-1.5 rounded-xl shadow-2xs"
                        >
                            Food Timetable
                        </Link>
                        <Link
                            href={`/programmes/${id}/as-i-see-it`}
                            className="text-xs font-bold text-gray-600 hover:text-emerald-700 bg-white border border-gray-200 px-3 py-1.5 rounded-xl shadow-2xs"
                        >
                            &quot;As I See It&quot; Box
                        </Link>
                    </div>
                </div>

                <Suspense fallback={<div className="p-8 text-center text-xs text-gray-400">Loading Camp Business Portal...</div>}>
                    <CampBusinessPortal
                        programme={prog}
                        licensedVendors={licensedVendors}
                        initialMyApplications={myApplications}
                        assignedOfficer={officerRes.officer}
                        defaultUser={
                            session?.user
                                ? { name: session.user.name, email: session.user.email }
                                : null
                        }
                    />
                </Suspense>
            </main>
        </div>
    )
}
