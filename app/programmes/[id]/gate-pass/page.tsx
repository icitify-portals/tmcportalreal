import {
    getProgrammeCampDetails,
    getDelegateRegistrationProfile,
    lookupDelegateExitRequests,
} from "@/lib/actions/programme-camp-ops"
import { getServerSession } from "@/lib/session"
import { notFound } from "next/navigation"
import { PublicNav } from "@/components/layout/public-nav"
import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import { CampExitPortal } from "@/components/programme/camp-exit-portal"
import { Suspense } from "react"

export const dynamic = "force-dynamic"

export default async function PublicCampExitPage({
    params,
}: {
    params: Promise<{ id: string }>
}) {
    const { id } = await params
    const [prog, session, regProfileRes, myRequestsRes] = await Promise.all([
        getProgrammeCampDetails(id),
        getServerSession(),
        getDelegateRegistrationProfile(id),
        lookupDelegateExitRequests(id),
    ])

    if (!prog) return notFound()

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col">
            <PublicNav />
            <main className="flex-1 max-w-5xl w-full mx-auto p-4 md:p-8 space-y-6">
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
                            href={`/programmes/${id}/vendors`}
                            className="text-xs font-bold text-gray-600 hover:text-emerald-700 bg-white border border-gray-200 px-3 py-1.5 rounded-xl shadow-2xs"
                        >
                            Camp Business
                        </Link>
                    </div>
                </div>

                <Suspense fallback={<div className="p-8 text-center text-xs text-gray-400">Loading Camp Exit Portal...</div>}>
                    <CampExitPortal
                        programme={prog}
                        initialRequests={myRequestsRes.success ? myRequestsRes.data : []}
                        registrationProfile={regProfileRes.success ? regProfileRes.data : null}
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
