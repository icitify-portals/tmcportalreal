export const dynamic = "force-dynamic"

import { redirect, notFound } from "next/navigation"
import { getServerSession } from "@/lib/session"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { LetterComposer } from "@/components/letters/letter-composer"
import {
    getAuthorizedOrganizationsForLetters,
    getLetterheadForOrganization,
    getOfficialLetter,
} from "@/lib/actions/letters"
import type { LetterheadProfile } from "@/lib/letterhead-templates"

export default async function EditOfficialLetterPage({
    params,
}: {
    params: Promise<{ id: string }>
}) {
    const session = await getServerSession()
    if (!session?.user?.id) redirect("/auth/signin")

    const { id } = await params
    const [letterRes, orgsRes] = await Promise.all([
        getOfficialLetter(id),
        getAuthorizedOrganizationsForLetters(),
    ])

    if (!letterRes.success || !letterRes.letter) {
        notFound()
    }

    const letter = letterRes.letter
    const lhRes = await getLetterheadForOrganization(letter.organizationId)
    const fallbackLetterhead: LetterheadProfile = (letter.letterheadSnapshot as LetterheadProfile | null) ||
        lhRes.letterhead || {
            organizationId: letter.organizationId,
            jurisdictionType: "BRANCH",
            displayTitle: "THE MUSLIM CONGRESS",
            bismillahText: "In the name of Allah, The Beneficent, The Merciful",
            mottoText: "Motto: Intansurullah Yansur'kum",
            addressLine1: "",
            addressLine2: "",
            phoneNumbers: "",
            email: "",
            website: "",
            defaultSignatory1Name: "",
            defaultSignatory1Title: "",
            defaultSignatory1Image: "",
            defaultSignatory2Name: "",
            defaultSignatory2Title: "",
            defaultSignatory2Image: "",
        }

    return (
        <DashboardLayout>
            <div className="p-4 md:p-6">
                <LetterComposer
                    organizations={orgsRes.organizations || []}
                    initialOrganizationId={letter.organizationId}
                    initialLetterhead={fallbackLetterhead}
                    initialReferenceNo={letter.referenceNo || ""}
                    existingLetter={{
                        id: letter.id,
                        organizationId: letter.organizationId,
                        jurisdictionType: letter.jurisdictionType,
                        letterheadSnapshot: (letter.letterheadSnapshot as LetterheadProfile | null) || fallbackLetterhead,
                        referenceNo: letter.referenceNo,
                        letterDate: letter.letterDate,
                        hijriDate: letter.hijriDate,
                        recipientName: letter.recipientName,
                        recipientTitle: letter.recipientTitle,
                        recipientAddress: letter.recipientAddress,
                        salutation: letter.salutation,
                        subject: letter.subject,
                        bodyHtml: letter.bodyHtml,
                        closing: letter.closing,
                        useSecondSignatory: letter.useSecondSignatory,
                        signatory1Name: letter.signatory1Name,
                        signatory1Title: letter.signatory1Title,
                        signatory1Image: letter.signatory1Image,
                        signatory2Name: letter.signatory2Name,
                        signatory2Title: letter.signatory2Title,
                        signatory2Image: letter.signatory2Image,
                        ccList: letter.ccList,
                        status: letter.status,
                        shareToken: letter.shareToken,
                    }}
                />
            </div>
        </DashboardLayout>
    )
}
