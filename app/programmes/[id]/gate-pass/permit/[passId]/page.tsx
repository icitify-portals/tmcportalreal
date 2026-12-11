import { getProgrammeGatePassById } from "@/lib/actions/programme-camp-ops"
import { notFound } from "next/navigation"
import { PublicNav } from "@/components/layout/public-nav"
import { ExitPermitCard } from "@/components/programme/exit-permit-card"
import { Card, CardContent } from "@/components/ui/card"
import { Clock, ArrowLeft } from "lucide-react"
import Link from "next/link"

export const dynamic = "force-dynamic"

export default async function ExitPermitPage({
    params,
}: {
    params: Promise<{ id: string; passId: string }>
}) {
    const { id, passId } = await params
    const res = await getProgrammeGatePassById(passId)

    if (!res.success || !res.data || !res.programme || res.data.programmeId !== id) {
        return notFound()
    }

    const permit = res.data
    const programme = res.programme
    const isIssued =
        Boolean(permit.permitNumber) ||
        ["ACTIVE", "EXITED_FINAL", "RETURNED", "RETURNED_LATE", "OVERDUE"].includes(permit.status || "")

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col">
            <div className="print:hidden">
                <PublicNav />
            </div>
            <main className="flex-1 max-w-3xl w-full mx-auto p-4 md:p-8">
                {isIssued ? (
                    <ExitPermitCard permit={permit} programme={programme} />
                ) : (
                    <Card className="rounded-3xl border border-amber-200 bg-white shadow-xs">
                        <CardContent className="p-8 text-center space-y-4">
                            <Clock className="w-12 h-12 text-amber-500 mx-auto" />
                            <h1 className="text-xl font-black text-gray-900">
                                Exit Permit Not Yet Issued
                            </h1>
                            <p className="text-xs sm:text-sm text-gray-600 max-w-md mx-auto">
                                The camp exit request for <strong>{permit.delegateName}</strong> ({permit.requestCode || permit.passNumber}) is currently at status{" "}
                                <strong className="font-mono">{permit.status}</strong>. An official Exit Permit is generated only after Local Government Wakil approval and Security Unit issuance.
                            </p>
                            <Link
                                href={`/programmes/${id}/gate-pass`}
                                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800"
                            >
                                <ArrowLeft className="w-4 h-4" /> Return to Camp Exit Portal
                            </Link>
                        </CardContent>
                    </Card>
                )}
            </main>
        </div>
    )
}
