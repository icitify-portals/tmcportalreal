import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { PaymentResolutionCenter } from "@/components/admin/programmes/payment-resolution-center"
import { getPaymentResolutionOverview } from "@/lib/actions/programme-payment-resolution"
import { redirect } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, ShieldAlert } from "lucide-react"
import { Button } from "@/components/ui/button"

export const dynamic = "force-dynamic"

export default async function ProgrammePaymentResolutionPage({
    params,
}: {
    params: Promise<{ id: string }>
}) {
    const { id } = await params
    const res = await getPaymentResolutionOverview(id)

    if (!res.success || !res.programme) {
        if (res.error === "Programme not found") {
            redirect("/dashboard/admin/programmes")
        }
        return (
            <DashboardLayout>
                <div className="max-w-xl mx-auto py-16 px-4 text-center space-y-4">
                    <ShieldAlert className="w-12 h-12 text-red-500 mx-auto" />
                    <h1 className="text-2xl font-bold text-gray-900">Access Restricted</h1>
                    <p className="text-sm text-gray-600">{res.error || "Unable to load Payment Resolution Center."}</p>
                    <Button asChild variant="outline">
                        <Link href={`/dashboard/admin/programmes/${id}/registrations`}>
                            <ArrowLeft className="w-4 h-4 mr-2" />
                            Back to Registrations
                        </Link>
                    </Button>
                </div>
            </DashboardLayout>
        )
    }

    return (
        <DashboardLayout>
            <div className="flex-1 p-4 md:p-8 pt-6">
                <PaymentResolutionCenter initialData={res as any} />
            </div>
        </DashboardLayout>
    )
}
