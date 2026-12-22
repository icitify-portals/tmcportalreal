import { getRegistrationDetails, verifyProgrammeRegistrationPayment } from "@/lib/actions/programmes"
import { resolvePayableTotal } from "@/lib/pricing"
import { db } from "@/lib/db"
import { members, organizations } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import { redirect } from "next/navigation"
import Image from "next/image"
import Link from "next/link"
import { MapPin, Calendar, Clock, User, ShieldCheck, Mail, Phone, CreditCard, Printer, Radio, Utensils, Eye, MessageSquare, Store, Award, Megaphone, Hash, Tv, BadgeCheck, Stethoscope, GraduationCap } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { ClientCurrency } from "@/components/ui/client-currency"
import { format } from "date-fns"
import { PrintButton } from "@/components/programmes/print-button"
import { ResumePaymentButton, RefreshButton } from "@/components/programmes/resume-payment-button"
import { VerifyPaymentStatusButton } from "@/components/programmes/verify-payment-button"
import { ShareButton } from "@/components/programmes/share-button"

export default async function AccessSlipPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    let registration = await getRegistrationDetails(id)
    if (!registration) {
        redirect("/programmes")
        return null // unreachable but satisfies TS
    }

    let displayState = registration.state || ""
    let displayLga = registration.lga || ""
    let displayBranch = registration.branch || ""

    if ((!displayState || !displayLga || !displayBranch) && registration.memberId) {
        try {
            const [memberOrg] = await db.select({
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
            console.error("Error fetching member org:", error)
        }
    }

    // Auto-verify if pending and has a reference (Self-healing UX)
    if (registration.status === 'PENDING_PAYMENT' && registration.paymentReference) {
        const verifyResult = await verifyProgrammeRegistrationPayment(id, registration.paymentReference)
        if (verifyResult.success) {
            // Re-fetch updated details
            const updated = await getRegistrationDetails(id)
            if (updated) registration = updated
        }
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://tmcng.net"
    const verificationUrl = `${appUrl}/programmes/verify/${registration.id}?hash=${registration.securityHash}`
    const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(verificationUrl)}`

    const isUnpaid = registration.status === 'PENDING_PAYMENT' && !registration.checkInWaiver
    const isPartiallyPaid = registration.status === 'PARTIALLY_PAID' && !registration.checkInWaiver
    const isPending = isUnpaid || isPartiallyPaid

    // Payable total honors locked/early-bird pricing (incl. tier windows + EB-expiry repricing)
    const payable = resolvePayableTotal({
        amount: registration.programme.amount,
        earlyBirdAmount: (registration.programme as any).earlyBirdAmount,
        earlyBirdDeadline: (registration.programme as any).earlyBirdDeadline,
        tiers: (registration.programme as any).tiers,
        lockedAmount: (registration as any).lockedAmount,
        lockedEarlyBirdDeadline: (registration as any).lockedEarlyBirdDeadline,
        amountPaid: registration.amountPaid,
    })
    const totalAmount = payable.total
    const paidAmount = parseFloat(registration.amountPaid || "0")
    const balance = Math.max(0, totalAmount - paidAmount)
    const minInstallment = parseFloat(registration.programme.minInstallmentAmount || "0")
    const ebGraceDeadline = (registration as any).lockedEarlyBirdDeadline ? new Date((registration as any).lockedEarlyBirdDeadline) : null
    const ebWindowOpen = !!ebGraceDeadline && balance > 0 && new Date().getTime() <= ebGraceDeadline.getTime()

    return (
        <div className="min-h-screen bg-gray-50 py-12 px-4 print:bg-white print:py-0 print:px-0 flex justify-center print:block print:w-full">
            <style dangerouslySetInnerHTML={{ __html: `
                @media print {
                    @page { 
                        size: A4 portrait; 
                        margin: 0; 
                    }
                    body { 
                        -webkit-print-color-adjust: exact !important; 
                        print-color-adjust: exact !important;
                        background: white !important;
                        height: 100vh !important;
                        min-height: 100vh !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        overflow: hidden !important;
                    }
                    .print-card { 
                        width: 100% !important; 
                        max-width: 100% !important; 
                        border: none !important; 
                        box-shadow: none !important;
                        margin: 0 !important;
                        border-radius: 0 !important;
                        page-break-inside: avoid !important;
                        transform: scale(0.95);
                        transform-origin: top center;
                    }
                    .print-p-4 { padding: 0.75rem !important; }
                    .print-gap-4 { gap: 0.75rem !important; }
                    .print-mt-4 { margin-top: 0.75rem !important; }
                    .no-print { display: none !important; }
                }
            `}} />
            <div className="max-w-3xl mx-auto space-y-4 print:space-y-0">
                {/* Print Hidden Quick Navigation & Camp Tools Bar */}
                <div className="print:hidden space-y-3">
                    {/* Live Next Line of Action Ticker */}
                    {registration.programme.nextActionTicker && (
                        <div className="bg-gradient-to-r from-emerald-700 via-green-600 to-teal-800 text-white p-3.5 rounded-2xl shadow-sm flex items-center gap-3 animate-pulse">
                            <div className="bg-white/20 p-2 rounded-xl shrink-0">
                                <Radio className="w-4 h-4 text-amber-300" />
                            </div>
                            <div className="flex-1">
                                <p className="text-[10px] font-black uppercase tracking-widest text-emerald-100">Live Camp Notice / Next Line of Action</p>
                                <p className="text-xs sm:text-sm font-bold text-white">{registration.programme.nextActionTicker}</p>
                            </div>
                        </div>
                    )}

                    {/* Camp delegate quick buttons */}
                    <div className="bg-white p-2.5 rounded-2xl border border-gray-200 shadow-xs flex items-center justify-between gap-2 overflow-x-auto">
                        <Link 
                            href={`/programmes/${registration.programmeId}/schedule`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-50 hover:bg-emerald-50 text-gray-700 hover:text-emerald-800 border border-gray-200 text-xs font-bold transition-all shrink-0"
                        >
                            <Calendar className="w-3.5 h-3.5 text-emerald-600" /> Event Schedule
                        </Link>
                        <Link 
                            href={`/programmes/${registration.programmeId}/meals?reg=${registration.id}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-50 hover:bg-amber-50 text-gray-700 hover:text-amber-800 border border-gray-200 text-xs font-bold transition-all shrink-0"
                        >
                            <Utensils className="w-3.5 h-3.5 text-amber-600" /> Food Timetable & Rating
                        </Link>
                        <Link 
                            href={`/programmes/${registration.programmeId}/as-i-see-it?reg=${registration.id}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-50 hover:bg-emerald-50 text-gray-700 hover:text-emerald-800 border border-gray-200 text-xs font-bold transition-all shrink-0"
                        >
                            <Eye className="w-3.5 h-3.5 text-emerald-600" /> As I See It Box
                        </Link>
                        <Link 
                            href={`/dashboard/programmes/${registration.programmeId}/group`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-50 hover:bg-blue-50 text-gray-700 hover:text-blue-800 border border-gray-200 text-xs font-bold transition-all shrink-0"
                        >
                            <MessageSquare className="w-3.5 h-3.5 text-blue-600" /> Group Lounge
                        </Link>
                        <Link 
                            href={`/programmes/${registration.programmeId}/vendors`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-50 hover:bg-purple-50 text-gray-700 hover:text-purple-800 border border-gray-200 text-xs font-bold transition-all shrink-0"
                        >
                            <Store className="w-3.5 h-3.5 text-purple-600" /> Camp Business
                        </Link>
                        <Link 
                            href={`/programmes/${registration.programmeId}/departments/assess?reg=${registration.id}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-50 hover:bg-indigo-50 text-gray-700 hover:text-indigo-800 border border-gray-200 text-xs font-bold transition-all shrink-0"
                        >
                            <Award className="w-3.5 h-3.5 text-indigo-600" /> Rate Depts
                        </Link>
                        <Link 
                            href={`/programmes/${registration.programmeId}/announcements`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-50 hover:bg-emerald-50 text-gray-700 hover:text-emerald-800 border border-gray-200 text-xs font-bold transition-all shrink-0"
                        >
                            <Megaphone className="w-3.5 h-3.5 text-emerald-600" /> Notices
                        </Link>
                        <Link 
                            href={`/programmes/${registration.programmeId}/channels`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-50 hover:bg-blue-50 text-gray-700 hover:text-blue-800 border border-gray-200 text-xs font-bold transition-all shrink-0"
                        >
                            <Hash className="w-3.5 h-3.5 text-blue-600" /> Officer Rooms
                        </Link>
                        <Link 
                            href={`/programmes/${registration.programmeId}/assessments?reg=${registration.id}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold transition-all shrink-0"
                        >
                            <GraduationCap className="w-3.5 h-3.5 text-blue-600" /> Classes &amp; Tests
                        </Link>
                        <Link 
                            href={`/programmes/${registration.programmeId}/clinic?reg=${registration.id}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-bold transition-all shrink-0"
                        >
                            <Stethoscope className="w-3.5 h-3.5 text-rose-600" /> Camp Clinic
                        </Link>
                        <Link 
                            href={`/programmes/${registration.programmeId}/virtual?reg=${registration.id}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-50 hover:bg-indigo-50 text-gray-700 hover:text-indigo-800 border border-gray-200 text-xs font-bold transition-all shrink-0"
                        >
                            <Tv className="w-3.5 h-3.5 text-indigo-600" /> Virtual Hub
                        </Link>
                    </div>
                </div>

                <div className="bg-white border-2 border-gray-200 rounded-2xl shadow-xl overflow-hidden print:shadow-none print:border-1 print:max-w-full relative print-card">
                
                {/* Unpaid Watermark/Overlay for print protection */}
                {isUnpaid && (
                    <div className="absolute inset-0 z-50 flex items-center justify-center bg-white/95 backdrop-blur-sm print:bg-white print:backdrop-blur-none">
                        <div className="max-w-md w-full p-8 text-center space-y-6">
                            <div className="w-20 h-20 bg-amber-100 rounded-full flex items-center justify-center mx-auto">
                                <CreditCard className="w-10 h-10 text-amber-600" />
                            </div>
                            <div className="space-y-2">
                                <h2 className="text-2xl font-bold text-gray-900">
                                    {registration.status === 'PARTIALLY_PAID' ? "Complete Payment" : "Payment Required"}
                                </h2>
                                <p className="text-gray-500">
                                    Your registration for <span className="font-semibold text-gray-700">{registration.programme.title}</span> is pending full payment. 
                                    {registration.status === 'PARTIALLY_PAID' ? (
                                        <> You have paid ₦{paidAmount} out of ₦{totalAmount}. Please pay the remaining balance of ₦{balance} to access your slip and QR code.</>
                                    ) : (
                                        <> Please complete your payment to access your slip and QR code.</>
                                    )}
                                </p>
                                {payable.ebExpiredReprice && balance > 0 && (
                                    <p className="text-red-600 font-semibold">
                                        The early-bird window for your locked price ended — the remaining balance is charged at the normal fee.
                                    </p>
                                )}
                                {ebWindowOpen && (
                                    <p className="text-emerald-700 font-semibold">
                                        Early-bird price locked! Complete the full payment before {ebGraceDeadline!.toLocaleDateString()} to keep it.
                                    </p>
                                )}
                            </div>
                            <div className="flex flex-col gap-3 pt-4 print:hidden">
                                <ResumePaymentButton 
                                    registrationId={registration.id} 
                                    balance={balance}
                                    minInstallmentAmount={minInstallment}
                                />
                                <VerifyPaymentStatusButton registrationId={registration.id} reference={registration.paymentReference || undefined} />
                                <RefreshButton />
                                {paidAmount === 0 && (
                                    <div className="pt-2 border-t border-gray-200">
                                        <a
                                            href="/programmes/sponsored/claim"
                                            className="text-xs font-bold text-emerald-700 hover:text-emerald-900 underline"
                                        >
                                            Have a sponsor code (SP-XXXXXXXX)? Claim your sponsored seat →
                                        </a>
                                    </div>
                                )}
                            </div>
                            <div className="hidden print:block text-red-600 font-black text-4xl border-4 border-red-600 p-4 rotate-12 opacity-50">
                                INVALID - PAYMENT PENDING
                            </div>
                        </div>
                    </div>
                )}

                {/* Partial Payment Banner */}
                {isPartiallyPaid && (
                    <div className="bg-amber-100 p-6 text-center border-b-2 border-amber-200 print:bg-white print:border-b-0 print:border-t-2 print:p-4">
                        <div className="max-w-xl mx-auto space-y-4">
                            <h2 className="text-xl font-bold text-amber-900 print:text-gray-900">
                                Partial Payment Receipt
                            </h2>
                            <p className="text-amber-800 text-sm print:text-gray-600">
                                You have paid ₦{paidAmount} out of ₦{totalAmount}. 
                                <br className="hidden print:block" />
                                <strong className="print:text-gray-900">Please pay the remaining balance of ₦{balance}.</strong>
                                <br />
                                {payable.ebExpiredReprice ? (
                                    <span className="text-red-600 font-bold">Early-bird window ended — balance charged at the normal fee.</span>
                                ) : ebWindowOpen ? (
                                    <span className="text-emerald-700 font-bold">Complete payment before {ebGraceDeadline!.toLocaleDateString()} to keep your early-bird price.</span>
                                ) : (
                                    <span className="text-red-600 font-bold">Disclaimer: This does not grant entry until full payment is made.</span>
                                )}
                            </p>
                            <div className="flex flex-col gap-3 pt-2 print:hidden justify-center items-center">
                                <ResumePaymentButton 
                                    registrationId={registration.id} 
                                    balance={balance}
                                    minInstallmentAmount={minInstallment}
                                />
                                <VerifyPaymentStatusButton registrationId={registration.id} reference={registration.paymentReference || undefined} />
                                <RefreshButton />
                            </div>
                        </div>
                    </div>
                )}

                {/* Header with Logo */}
                <div className="bg-green-700 text-white p-8 print:p-6 flex justify-between items-center relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-16 -mt-16 blur-2xl" />
                    <div className="relative z-10">
                        <div className="flex items-center gap-3 mb-2">
                            <div className="bg-white p-1.5 rounded-lg">
                                <Image 
                                    src="/images/logo.png" 
                                    alt="TMC Logo" 
                                    width={40} 
                                    height={40} 
                                    className="object-contain"
                                />
                            </div>
                            <div>
                                <h1 className="text-xl font-bold tracking-tight">THE MUSLIM CONGRESS</h1>
                                <p className="text-xs text-green-100 font-medium tracking-widest uppercase">
                                    {isPartiallyPaid ? 'Official Payment Receipt' : 'Official Programme Access Pass'}
                                </p>
                            </div>
                        </div>
                    </div>
                    <div className="text-right relative z-10">
                        <Badge variant="outline" className="bg-white/20 border-white/30 text-white text-[10px] font-bold uppercase tracking-widest">
                            {registration.status === 'PAID' ? 'CONFIRMED' : isPartiallyPaid ? 'PARTIALLY PAID' : isPending ? 'PENDING' : 'ACCESS GRANTED'}
                        </Badge>
                    </div>
                </div>

                <div className="p-8 print:p-6 grid md:grid-cols-3 gap-8 print:gap-4">
                    
                    {/* Left Column: QR and Photo */}
                    <div className="flex flex-col items-center gap-6 border-b md:border-b-0 md:border-r border-gray-100 pb-8 md:pb-0">
                        <div className="relative group">
                            <div className="w-32 h-32 bg-gray-100 rounded-xl overflow-hidden border-2 border-gray-200 flex items-center justify-center">
                                {registration.user?.image ? (
                                    <Image src={registration.user.image} alt="User" width={128} height={128} className="object-cover" />
                                ) : (
                                    <User className="w-16 h-16 text-gray-300" />
                                )}
                            </div>
                            <div className="absolute -bottom-2 -right-2 bg-green-600 text-white p-1.5 rounded-lg shadow-lg">
                                <ShieldCheck className="w-4 h-4" />
                            </div>
                        </div>

                        <div className="text-center">
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Scan to Verify</p>
                            <div className="p-2 border-2 border-dashed border-gray-200 rounded-xl bg-gray-50">
                                {!isUnpaid ? (
                                    <Image src={qrCodeUrl} alt="Verification QR Code" width={120} height={120} />
                                ) : (
                                    <div className="w-[120px] h-[120px] flex items-center justify-center bg-gray-200 rounded-lg">
                                        <CreditCard className="w-8 h-8 text-gray-400" />
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="mt-auto pt-4 text-center">
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Security Key</p>
                            <code className="text-lg font-mono font-bold text-green-700 tracking-tighter">
                                {!isUnpaid ? registration.securityHash : "********"}
                            </code>
                        </div>
                    </div>

                    {/* Right Column: Details */}
                    <div className="md:col-span-2 space-y-8 print:space-y-4">
                        <div>
                            <h2 className="text-2xl font-black text-gray-900 mb-6 leading-tight">
                                {registration.programme.title}
                            </h2>
                            
                            <div className="grid grid-cols-2 gap-y-6">
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Attendee Name</p>
                                    <p className="font-bold text-gray-800">{registration.name}</p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Membership ID</p>
                                    <p className="font-bold text-gray-800">{registration.member?.memberId || "Guest Attendee"}</p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Email Address</p>
                                    <p className="font-medium text-gray-600 text-sm truncate">{registration.email}</p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Phone Number</p>
                                    <p className="font-medium text-gray-600 text-sm">{registration.phone || "N/A"}</p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Country</p>
                                    <p className="font-medium text-gray-600 text-sm">{registration.country || "Nigeria"}</p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">State / LGA</p>
                                    <p className="font-medium text-gray-600 text-sm">
                                        {displayState || "N/A"} {displayLga ? `/ ${displayLga}` : ""}
                                    </p>
                                </div>
                                {displayBranch && (
                                    <div className="space-y-1 col-span-2">
                                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Branch/Unit</p>
                                        <p className="font-medium text-gray-600 text-sm">{displayBranch}</p>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="bg-gray-50 rounded-2xl p-6 print:p-4 border border-gray-100 space-y-4 print:space-y-2">
                            <div className="flex items-start gap-4">
                                <div className="bg-white p-2 rounded-lg shadow-sm border border-gray-100">
                                    <MapPin className="w-5 h-5 text-green-700" />
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Venue</p>
                                    <p className="font-semibold text-gray-800">{registration.programme.venue}</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="flex items-start gap-4">
                                    <div className="bg-white p-2 rounded-lg shadow-sm border border-gray-100">
                                        <Calendar className="w-5 h-5 text-green-700" />
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Date</p>
                                        <p className="font-semibold text-gray-800">
                                            {format(new Date(registration.programme.startDate), "EEE, MMM d, yyyy")}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-4">
                                    <div className="bg-white p-2 rounded-lg shadow-sm border border-gray-100">
                                        <Clock className="w-5 h-5 text-green-700" />
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Time</p>
                                        <p className="font-semibold text-gray-800">{registration.programme.time || "TBA"}</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="pt-4 border-t border-gray-100 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <CreditCard className="w-4 h-4 text-gray-400" />
                                    <span className="text-xs font-medium text-gray-500">Amount Paid:</span>
                                    <ClientCurrency amount={parseFloat(registration.amountPaid || "0")} className="font-bold text-gray-900" />
                                </div>
                                <div className="flex items-center gap-2">
                                    <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                                    <span className="text-xs font-medium text-gray-500">Date of Payment:</span>
                                    <span className="text-xs font-bold text-emerald-800">
                                        {registration.paymentDate
                                            ? format(new Date(registration.paymentDate), "MMM d, yyyy")
                                            : registration.checkInWaiver
                                            ? "Waived"
                                            : "Pending"}
                                    </span>
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                {registration.campZone && (
                                    <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                                        Zone: {registration.campZone.code} — {registration.campZone.name}
                                    </span>
                                )}
                                <p className="text-[10px] font-mono text-gray-400 ml-auto">
                                    REF: {registration.paymentReference || registration.id.substring(0, 8)}
                                </p>
                            </div>
                            {balance > 0 && (
                                <div className="flex items-center justify-between bg-amber-50/50 p-2 rounded-md border border-amber-100/50">
                                    <span className="text-xs font-medium text-amber-800">Remaining Balance:</span>
                                    <ClientCurrency amount={balance} className="font-bold text-amber-900" />
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <div className="bg-gray-50 p-6 border-t border-gray-100 flex flex-col sm:flex-row justify-between items-center gap-4 print:hidden">
                    <p className="text-xs text-gray-400 italic">
                        {isUnpaid 
                            ? "Payment is required to validate this access slip."
                            : isPartiallyPaid ? "This receipt does not grant entry. Full payment required."
                            : "Please present this slip at the venue for entry."}
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                        {!isUnpaid && (
                            <>
                                <ShareButton 
                                    title="TMC Programme Access Slip" 
                                    text={`Check out my access slip for ${registration.programme.title}!`} 
                                    url={`${appUrl}/programmes/verify/${registration.id}?hash=${registration.securityHash}`} 
                                />
                                <Link
                                    href={`/programmes/registrations/${registration.id}/tag`}
                                    target="_blank"
                                    className="inline-flex items-center gap-2 bg-emerald-50 text-emerald-800 border border-emerald-300 px-4 py-2 rounded-lg font-bold text-sm hover:bg-emerald-100 transition-colors"
                                >
                                    <BadgeCheck className="w-4 h-4" />
                                    Print / Reprint Tag
                                </Link>
                                <PrintButton />
                            </>
                        )}
                    </div>
                </div>
            </div>
            </div>

            {/* Print Only Notice */}
            <div className="hidden print:block mt-8 text-center text-[10px] text-gray-400 border-t pt-4 max-w-3xl mx-auto">
                This is a computer-generated document. For verification, scan the QR code or use the security key. 
                Generated via TMC Portal on {new Date().toLocaleString()}
            </div>
        </div>
    )
}
