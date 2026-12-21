import { getRegistrationDetails } from "@/lib/actions/programmes"
import { db } from "@/lib/db"
import { members, organizations } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import { redirect } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PrintButton } from "@/components/programmes/print-button"
import { DelegateTagCard } from "@/components/programme/delegate-tag-card"

export const dynamic = "force-dynamic"

export default async function DelegateTagPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    const registration = await getRegistrationDetails(id)
    if (!registration) {
        redirect("/programmes")
    }

    let displayState = registration.state || ""
    let displayLga = registration.lga || ""
    let displayBranch = registration.branch || ""

    if ((!displayState || !displayLga || !displayBranch) && registration.memberId) {
        try {
            const [memberOrg] = await db
                .select({
                    state: organizations.state,
                    city: organizations.city,
                    name: organizations.name,
                })
                .from(members)
                .innerJoin(organizations, eq(members.organizationId, organizations.id))
                .where(eq(members.id, registration.memberId))
                .limit(1)

            if (memberOrg) {
                displayState = displayState || memberOrg.state || ""
                displayLga = displayLga || memberOrg.city || ""
                displayBranch = displayBranch || memberOrg.name || ""
            }
        } catch (error) {
            console.error("Error fetching member org for tag:", error)
        }
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://tmcng.net"

    return (
        <div className="min-h-screen bg-gray-100 py-8 px-4 print:bg-white print:p-0 flex flex-col items-center">
            <style
                dangerouslySetInnerHTML={{
                    __html: `
                @media print {
                    @page {
                        size: A4 portrait;
                        margin: 12mm;
                    }
                    body {
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                        background: white !important;
                    }
                    .no-print {
                        display: none !important;
                    }
                }
            `,
                }}
            />

            {/* Screen Controls */}
            <div className="w-full max-w-md mb-6 flex flex-wrap items-center justify-between gap-2 no-print">
                <Button variant="outline" size="sm" asChild className="bg-white">
                    <Link href={`/programmes/registrations/${registration.id}/slip`}>
                        <ArrowLeft className="w-4 h-4 mr-1.5" />
                        Access Slip
                    </Link>
                </Button>

                <div className="flex items-center gap-2">
                    <PrintButton label="Print / Reprint Tag" />
                </div>
            </div>

            {/* Printable Tag */}
            <div className="w-full max-w-[360px] print:max-w-[95mm]">
                <DelegateTagCard
                    tag={{
                        id: registration.id,
                        name: registration.name,
                        email: registration.email,
                        phone: registration.phone,
                        state: displayState,
                        lga: displayLga,
                        branch: displayBranch,
                        registrationTier: registration.registrationTier,
                        status: registration.status || "REGISTERED",
                        amountPaid: registration.amountPaid,
                        paymentReference: registration.paymentReference,
                        checkInWaiver: Boolean(registration.checkInWaiver),
                        memberId: registration.member?.memberId,
                        userImage: registration.user?.image,
                        campZoneCode: registration.campZone?.code,
                        campZoneName: registration.campZone?.name,
                        campZoneVenue: registration.campZone?.venueName,
                        securityHash: registration.securityHash,
                        paymentDate: registration.paymentDate,
                        registeredAt: registration.registeredAt,
                    }}
                    programme={{
                        title: registration.programme.title,
                        venue: registration.programme.venue,
                        startDate: registration.programme.startDate,
                        endDate: registration.programme.endDate,
                    }}
                    appUrl={appUrl}
                />
            </div>

            <div className="mt-6 text-center space-y-2 max-w-md no-print">
                <p className="text-xs text-gray-500">
                    Delegates can reprint this tag anytime from their dashboard or access slip. Cut along the border and place in a lanyard pouch.
                </p>
                <Link
                    href={`/programmes/registrations/${registration.id}/slip`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
                >
                    <FileText className="w-3.5 h-3.5" />
                    View Full Access Slip &amp; Camp Tools
                </Link>
            </div>
        </div>
    )
}
