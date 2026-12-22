export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import { getServerSession } from "@/lib/session"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { LettersArchiveClient } from "@/components/letters/letters-archive-client"
import {
    getAuthorizedOrganizationsForLetters,
    listOfficialLetters,
} from "@/lib/actions/letters"

export default async function OfficialLettersPage() {
    const session = await getServerSession()
    if (!session?.user?.id) redirect("/auth/signin")

    const [orgsRes, lettersRes] = await Promise.all([
        getAuthorizedOrganizationsForLetters(),
        listOfficialLetters(),
    ])

    const canCompose = orgsRes.success && orgsRes.organizations.length > 0

    return (
        <DashboardLayout>
            <div className="p-4 md:p-6">
                {!canCompose ? (
                    <div className="max-w-xl mx-auto mt-10 bg-white border border-amber-200 rounded-xl p-6 text-center space-y-2 shadow-sm">
                        <h2 className="text-lg font-bold text-slate-900">
                            Official Jurisdiction Access Required
                        </h2>
                        <p className="text-sm text-slate-600">
                            The Official Letterhead Module is available to assigned jurisdiction officials and administrators. Please contact your State or National Admin to link your account to your Branch, District, LGA, State, or National jurisdiction.
                        </p>
                    </div>
                ) : (
                    <LettersArchiveClient
                        initialLetters={lettersRes.letters || []}
                        canCompose={canCompose}
                    />
                )}
            </div>
        </DashboardLayout>
    )
}
