import { Suspense } from "react"
import { getUserRegistrations } from "@/lib/actions/programmes"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Calendar, MapPin, Printer, CreditCard, MessageSquare, IdCard } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { CertificateDownloadButton } from "@/components/programme/certificate-download-button"
import { ProgrammeMaterialsDownload } from "@/components/programme/programme-materials-download"
import { format } from "date-fns"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { ClientDate } from "@/components/ui/client-date"

export const dynamic = "force-dynamic"

async function MyProgrammesList() {
    const registrations = await getUserRegistrations()

    if (registrations.length === 0) {
        return (
            <div className="text-center py-12 border-2 border-dashed rounded-lg">
                <p className="text-muted-foreground">You haven't registered for any programmes yet.</p>
            </div>
        )
    }

    return (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {registrations.map(({ programme, ...reg }) => (
                <Card key={reg.id} className="flex flex-col">
                    <CardHeader>
                        <div className="flex justify-between items-start">
                            <CardTitle className="line-clamp-2">{programme?.title}</CardTitle>
                            <Badge variant={
                                reg.status === 'ATTENDED' ? 'default' :
                                    reg.status === 'REGISTERED' ? 'secondary' : 'outline'
                            }>
                                {reg.status}
                            </Badge>
                        </div>
                        <CardDescription>
                            <div className="flex items-center justify-between gap-1 flex-wrap">
                                <span>{programme?.level} Programme</span>
                                {(() => {
                                    const total = parseFloat(programme?.amount || "0");
                                    const paid = parseFloat(reg.amountPaid || "0");
                                    const outstanding = Math.max(0, total - paid);
                                    return outstanding > 0 ? (
                                        <Link href={`/programmes/registrations/${reg.id}/slip`} target="_blank">
                                            <Badge variant="outline" className="border-red-200 text-red-700 bg-red-50 font-bold tracking-tight cursor-pointer hover:bg-red-100 transition-colors">
                                                Outstanding: NGN {outstanding.toFixed(2)}
                                            </Badge>
                                        </Link>
                                    ) : null;
                                })()}
                            </div>
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="flex-1 space-y-4">
                        {programme && (
                            <>
                                <div className="flex items-center text-sm text-muted-foreground">
                                    <Calendar className="mr-2 h-4 w-4" />
                                    <ClientDate date={programme.startDate} formatString="PPP" />
                                </div>
                                <div className="flex items-center text-sm text-muted-foreground">
                                    <MapPin className="mr-2 h-4 w-4" />
                                    {programme.venue}
                                </div>
                                {(programme as any).organization && (
                                    <div className="flex items-center text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-1 rounded w-fit mt-2 uppercase tracking-wide">
                                        {(programme as any).organization.name}
                                    </div>
                                )}
                            </>
                        )}
                    </CardContent>
                    <CardFooter className="flex-col gap-2">
                        {(reg.status === 'REGISTERED' || reg.status === 'PAID' || reg.status === 'ATTENDED') && (
                            <div className="flex flex-wrap gap-2 w-full">
                                {programme?.format === 'VIRTUAL' || programme?.format === 'HYBRID' ? (
                                    <Button variant="default" size="sm" asChild className="flex-1 bg-green-600 hover:bg-green-700">
                                        <Link href={`/api/programmes/virtual-join/${reg.id}`} target="_blank">
                                            <MapPin className="mr-2 h-4 w-4" /> Join
                                        </Link>
                                    </Button>
                                ) : null}
                                <Button variant="outline" size="sm" asChild className="flex-1 border-green-200 text-green-700 hover:bg-green-50">
                                    <Link href={`/programmes/registrations/${reg.id}/slip`} target="_blank">
                                        <Printer className="mr-2 h-4 w-4" /> Slip
                                    </Link>
                                </Button>
                                <Button variant="outline" size="sm" asChild className="flex-1 border-emerald-300 text-emerald-800 bg-emerald-50/50 hover:bg-emerald-100">
                                    <Link href={`/programmes/registrations/${reg.id}/tag`} target="_blank">
                                        <IdCard className="mr-2 h-4 w-4" /> Reprint Tag
                                    </Link>
                                </Button>
                                <Button variant="secondary" size="sm" asChild className="flex-1 bg-blue-50 text-blue-700 hover:bg-blue-100 border-blue-100">
                                    <Link href={`/dashboard/programmes/${programme?.id}/group`}>
                                        <MessageSquare className="mr-2 h-4 w-4" /> Group
                                    </Link>
                                </Button>
                            </div>
                        )}
                        
                        {reg.status === 'PENDING_PAYMENT' && (
                            <Button size="sm" className="w-full bg-orange-600 hover:bg-orange-700" asChild>
                                <Link href={`/programmes/registrations/${reg.id}/slip`}>
                                    <CreditCard className="mr-2 h-4 w-4" /> Pay Now
                                </Link>
                            </Button>
                        )}

                        {reg.status === 'PARTIALLY_PAID' && (
                            <div className="flex flex-wrap gap-2 w-full">
                                <Button size="sm" className="flex-1 bg-orange-600 hover:bg-orange-700" asChild>
                                    <Link href={`/programmes/registrations/${reg.id}/slip`}>
                                        <CreditCard className="mr-2 h-4 w-4" /> Pay Balance
                                    </Link>
                                </Button>
                                <Button variant="outline" size="sm" className="flex-1 border-green-200 text-green-700 hover:bg-green-50" asChild>
                                    <Link href={`/programmes/registrations/${reg.id}/slip`} target="_blank">
                                        <Printer className="mr-2 h-4 w-4" /> Receipt
                                    </Link>
                                </Button>
                            </div>
                        )}

                        {programme?.hasCertificate && (reg.status === 'REGISTERED' || reg.status === 'PAID' || reg.status === 'ATTENDED') ? (
                            <CertificateDownloadButton
                                registrationId={reg.id}
                                programmeTitle={programme.title}
                            />
                        ) : null}

                        {programme && (reg.status === 'REGISTERED' || reg.status === 'PAID' || reg.status === 'ATTENDED') && (
                            <ProgrammeMaterialsDownload programmeId={programme.id} />
                        )}
                    </CardFooter>
                </Card>
            ))}
        </div>
    )
}


export default function MyProgrammesPage() {
    return (
        <DashboardLayout>
            <div className="flex-1 space-y-4">
                <h2 className="text-3xl font-bold tracking-tight">My Programmes</h2>
                <Suspense fallback={<div>Loading...</div>}>
                    <MyProgrammesList />
                </Suspense>
            </div>
        </DashboardLayout>
    )
}
