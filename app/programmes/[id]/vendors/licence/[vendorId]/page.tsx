import { getProgrammeVendorById } from "@/lib/actions/programme-camp-ops"
import { notFound } from "next/navigation"
import { PublicNav } from "@/components/layout/public-nav"
import { VendorLicenceCard } from "@/components/programme/vendor-licence-card"
import { Card, CardContent } from "@/components/ui/card"
import { Clock, ArrowLeft } from "lucide-react"
import Link from "next/link"

export const dynamic = "force-dynamic"

export default async function VendorLicencePage({
    params,
}: {
    params: Promise<{ id: string; vendorId: string }>
}) {
    const { id, vendorId } = await params
    const res = await getProgrammeVendorById(vendorId)

    if (!res.success || !res.data || !res.programme || res.data.programmeId !== id) {
        return notFound()
    }

    const vendor = res.data
    const programme = res.programme
    const isLicensed =
        vendor.applicationStatus === "LICENSED" ||
        (!vendor.applicationStatus && vendor.securityClearance === "APPROVED")

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col">
            <div className="print:hidden">
                <PublicNav />
            </div>
            <main className="flex-1 max-w-3xl w-full mx-auto p-4 md:p-8">
                {isLicensed ? (
                    <VendorLicenceCard vendor={vendor} programme={programme} />
                ) : (
                    <Card className="rounded-3xl border border-amber-200 bg-white shadow-xs">
                        <CardContent className="p-8 text-center space-y-4">
                            <Clock className="w-12 h-12 text-amber-500 mx-auto" />
                            <h1 className="text-xl font-black text-gray-900">
                                Seller Licence Not Yet Issued
                            </h1>
                            <p className="text-xs sm:text-sm text-gray-600 max-w-md mx-auto">
                                The application for <strong>{vendor.businessName}</strong> is currently at status{" "}
                                <strong className="font-mono">{vendor.applicationStatus}</strong>. A Seller Licence is issued only after Business Officer approval, payment completion, and final space allocation.
                            </p>
                            <Link
                                href={`/programmes/${id}/vendors?tab=track`}
                                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800"
                            >
                                <ArrowLeft className="w-4 h-4" /> Return to Application Tracker
                            </Link>
                        </CardContent>
                    </Card>
                )}
            </main>
        </div>
    )
}
