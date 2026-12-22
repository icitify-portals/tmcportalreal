export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import { getServerSession } from "@/lib/session"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { LetterheadSettingsClient } from "@/components/letters/letterhead-settings-client"
import {
    getAuthorizedOrganizationsForLetters,
    getLetterheadForOrganization,
} from "@/lib/actions/letters"

export default async function LetterheadSettingsPage({
    searchParams,
}: {
    searchParams: Promise<{ orgId?: string }>
}) {
    const session = await getServerSession()
    if (!session?.user?.id) redirect("/auth/signin")

    const sp = await searchParams
    const orgsRes = await getAuthorizedOrganizationsForLetters()
    if (!orgsRes.success || orgsRes.organizations.length === 0) {
        redirect("/dashboard/letters")
    }

    const chosenOrg =
        (sp.orgId && orgsRes.organizations.find((o: any) => o.id === sp.orgId)) ||
        orgsRes.organizations[0]

    const lhRes = await getLetterheadForOrganization(chosenOrg.id)
    if (!lhRes.success || !lhRes.letterhead) {
        redirect("/dashboard/letters")
    }

    return (
        <DashboardLayout>
            <div className="p-4 md:p-6">
                <LetterheadSettingsClient
                    organizations={orgsRes.organizations}
                    initialOrganizationId={chosenOrg.id}
                    initialLetterhead={lhRes.letterhead}
                />
            </div>
        </DashboardLayout>
    )
}
