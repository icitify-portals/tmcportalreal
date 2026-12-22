export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import { getServerSession } from "@/lib/session"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { LetterComposer } from "@/components/letters/letter-composer"
import {
    getAuthorizedOrganizationsForLetters,
    getLetterheadForOrganization,
    generateNextLetterReference,
} from "@/lib/actions/letters"

export default async function NewOfficialLetterPage({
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

    const [lhRes, refNo] = await Promise.all([
        getLetterheadForOrganization(chosenOrg.id),
        generateNextLetterReference(chosenOrg.id),
    ])

    if (!lhRes.success || !lhRes.letterhead) {
        redirect("/dashboard/letters")
    }

    return (
        <DashboardLayout>
            <div className="p-4 md:p-6">
                <LetterComposer
                    organizations={orgsRes.organizations}
                    initialOrganizationId={chosenOrg.id}
                    initialLetterhead={lhRes.letterhead}
                    initialReferenceNo={refNo}
                />
            </div>
        </DashboardLayout>
    )
}
