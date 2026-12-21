import { format } from "date-fns"
import { Calendar, CreditCard, MapPin, Phone, ShieldCheck, User } from "lucide-react"

export interface DelegateTagData {
    id: string
    name: string
    email: string
    phone?: string | null
    state?: string | null
    lga?: string | null
    branch?: string | null
    registrationTier?: string | null
    status: string
    amountPaid?: string | null
    paymentReference?: string | null
    checkInWaiver?: boolean
    memberId?: string | null
    userImage?: string | null
    campZoneCode?: string | null
    campZoneName?: string | null
    campZoneVenue?: string | null
    securityHash: string
    paymentDate?: string | Date | null
    registeredAt?: string | Date | null
}

export interface DelegateTagProgrammeInfo {
    title: string
    venue?: string | null
    startDate?: string | Date | null
    endDate?: string | Date | null
}

interface DelegateTagCardProps {
    tag: DelegateTagData
    programme: DelegateTagProgrammeInfo
    appUrl?: string
    compact?: boolean
}

function getInitials(name: string) {
    const parts = (name || "D").trim().split(/\s+/).filter(Boolean)
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function formatDateSafe(val?: string | Date | null, fmt = "MMM d, yyyy") {
    if (!val) return null
    const d = new Date(val)
    if (Number.isNaN(d.getTime())) return null
    return format(d, fmt)
}

export function DelegateTagCard({
    tag,
    programme,
    appUrl = "https://tmcng.net",
    compact = false,
}: DelegateTagCardProps) {
    const verificationUrl = `${appUrl}/programmes/verify/${tag.id}?hash=${tag.securityHash}`
    const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=4&data=${encodeURIComponent(verificationUrl)}`

    const amountNum = parseFloat(tag.amountPaid || "0")
    const isPaid = tag.status === "PAID" || tag.status === "ATTENDED" || tag.status === "REGISTERED"
    const isPartial = tag.status === "PARTIALLY_PAID"
    const isWaived = Boolean(tag.checkInWaiver)

    const formattedPaymentDate = formatDateSafe(tag.paymentDate, "dd MMM yyyy")
    const paymentDateLabel = formattedPaymentDate
        ? formattedPaymentDate
        : isWaived
        ? "Waived"
        : isPaid
        ? formatDateSafe(tag.registeredAt, "dd MMM yyyy") || "Confirmed"
        : "Pending"

    const startFormatted = formatDateSafe(programme.startDate, "MMM d")
    const endFormatted = formatDateSafe(programme.endDate, "MMM d, yyyy")
    const dateRange =
        startFormatted && endFormatted
            ? `${startFormatted} – ${endFormatted}`
            : formatDateSafe(programme.startDate, "MMM d, yyyy") || ""

    const locationParts = [tag.state, tag.lga].filter(Boolean)
    const locationText = locationParts.length > 0 ? locationParts.join(" / ") : "N/A"

    const statusBadgeClass =
        isPaid || isWaived
            ? "bg-emerald-100 text-emerald-800 border-emerald-300"
            : isPartial
            ? "bg-amber-100 text-amber-900 border-amber-300"
            : "bg-red-100 text-red-800 border-red-300"

    const statusLabel =
        tag.status === "ATTENDED"
            ? "PAID • CHECKED IN"
            : tag.status === "PAID" || tag.status === "REGISTERED"
            ? "PAID"
            : isWaived
            ? "WAIVED"
            : isPartial
            ? "PARTIAL"
            : "UNPAID"

    return (
        <div
            className={`delegate-tag-card bg-white border-2 border-emerald-700 rounded-2xl overflow-hidden flex flex-col justify-between shadow-sm print:shadow-none break-inside-avoid ${
                compact ? "text-[11px]" : "text-xs"
            }`}
            style={{ pageBreakInside: "avoid", breakInside: "avoid" }}
        >
            {/* Top Header */}
            <div className="bg-gradient-to-r from-emerald-800 via-green-700 to-emerald-800 text-white px-3.5 pt-2.5 pb-3 relative">
                {/* Lanyard punch hole guide */}
                <div className="w-12 h-2 rounded-full bg-white/30 border border-white/50 mx-auto mb-2" />

                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        <div className="bg-white p-1 rounded-md shrink-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src="/images/logo.png"
                                alt="TMC Logo"
                                className="w-7 h-7 object-contain"
                            />
                        </div>
                        <div className="min-w-0">
                            <p className="text-[10px] font-black tracking-widest uppercase leading-tight truncate">
                                THE MUSLIM CONGRESS
                            </p>
                            <p className="text-[9px] text-emerald-100 font-semibold uppercase tracking-wider truncate">
                                Official Delegate Tag
                            </p>
                        </div>
                    </div>

                    {tag.campZoneCode && (
                        <span className="shrink-0 bg-amber-400 text-emerald-950 font-black text-[11px] px-2.5 py-0.5 rounded-full tracking-wider shadow-xs">
                            {tag.campZoneCode}
                        </span>
                    )}
                </div>

                <div className="mt-2 pt-1.5 border-t border-white/20">
                    <p className="font-extrabold text-[11px] leading-snug line-clamp-2 text-white">
                        {programme.title}
                    </p>
                    {dateRange && (
                        <p className="text-[9px] text-emerald-100 mt-0.5 flex items-center gap-1">
                            <Calendar className="w-2.5 h-2.5 shrink-0" />
                            <span>{dateRange}</span>
                        </p>
                    )}
                </div>
            </div>

            {/* Middle Body: Photo + Identity + Details */}
            <div className={`px-3.5 ${compact ? "py-2.5 space-y-2" : "py-3.5 space-y-3"} flex-1`}>
                {/* Identity Row */}
                <div className="flex items-center gap-3">
                    <div
                        className={`${
                            compact ? "w-14 h-14" : "w-16 h-16"
                        } rounded-xl overflow-hidden border-2 border-emerald-200 bg-emerald-50 flex items-center justify-center shrink-0`}
                    >
                        {tag.userImage ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={tag.userImage}
                                alt={tag.name}
                                className="w-full h-full object-cover"
                            />
                        ) : (
                            <span className="text-lg font-black text-emerald-700">
                                {getInitials(tag.name)}
                            </span>
                        )}
                    </div>

                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                            <span className="inline-block bg-emerald-700 text-white text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded">
                                {tag.registrationTier || "DELEGATE"}
                            </span>
                            <span
                                className={`inline-block border text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded ${statusBadgeClass}`}
                            >
                                {statusLabel}
                            </span>
                        </div>
                        <h3
                            className={`${
                                compact ? "text-sm" : "text-base"
                            } font-black text-gray-900 leading-tight uppercase line-clamp-2`}
                        >
                            {tag.name}
                        </h3>
                        <p className="text-[10px] font-bold text-emerald-800 mt-0.5 flex items-center gap-1 truncate">
                            <User className="w-3 h-3 shrink-0" />
                            <span>{tag.memberId || "Guest Attendee"}</span>
                        </p>
                    </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-2 gap-1.5 bg-gray-50 rounded-xl p-2 border border-gray-200">
                    <div className="min-w-0">
                        <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-0.5">
                            <MapPin className="w-2.5 h-2.5 text-emerald-600" />
                            State / LGA
                        </p>
                        <p className="font-bold text-gray-800 text-[10px] truncate">{locationText}</p>
                    </div>

                    <div className="min-w-0">
                        <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-0.5">
                            <Phone className="w-2.5 h-2.5 text-emerald-600" />
                            Phone
                        </p>
                        <p className="font-bold text-gray-800 text-[10px] truncate">{tag.phone || "N/A"}</p>
                    </div>

                    {tag.branch && (
                        <div className="col-span-2 min-w-0 border-t border-gray-200/70 pt-1">
                            <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wider">
                                Branch / Unit
                            </p>
                            <p className="font-semibold text-gray-700 text-[10px] truncate">{tag.branch}</p>
                        </div>
                    )}

                    {/* Date of Payment & Amount Highlight */}
                    <div className="col-span-2 grid grid-cols-2 gap-1.5 border-t border-emerald-200 pt-1.5 mt-0.5 bg-emerald-50/70 -mx-2 -mb-2 px-2 py-1.5 rounded-b-xl">
                        <div className="min-w-0">
                            <p className="text-[8px] font-black text-emerald-700 uppercase tracking-wider flex items-center gap-0.5">
                                <Calendar className="w-2.5 h-2.5" />
                                Date of Payment
                            </p>
                            <p className="font-black text-emerald-950 text-[10.5px] truncate">
                                {paymentDateLabel}
                            </p>
                        </div>
                        <div className="min-w-0 text-right">
                            <p className="text-[8px] font-black text-emerald-700 uppercase tracking-wider flex items-center justify-end gap-0.5">
                                <CreditCard className="w-2.5 h-2.5" />
                                Amount Paid
                            </p>
                            <p className="font-black text-emerald-950 text-[10.5px] truncate">
                                NGN {amountNum.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Footer: QR Code + Security Key + Venue */}
            <div className="px-3.5 py-2.5 bg-gray-50 border-t border-gray-200 flex items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1 text-emerald-800">
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        <span className="text-[8.5px] font-black uppercase tracking-widest">
                            Security Key
                        </span>
                    </div>
                    <p className="font-mono font-black text-sm text-gray-900 tracking-wider leading-none">
                        {isPaid || isWaived || isPartial ? tag.securityHash : "********"}
                    </p>
                    <p className="text-[8.5px] text-gray-500 truncate">
                        {tag.campZoneVenue || tag.campZoneName || programme.venue || "Official TMC Venue"}
                    </p>
                    <p className="text-[8px] font-mono text-gray-400 truncate">
                        REF: {tag.paymentReference || tag.id.slice(0, 8)}
                    </p>
                </div>

                <div className="bg-white p-1 border border-gray-300 rounded-lg shrink-0">
                    {isPaid || isWaived || isPartial ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            src={qrCodeUrl}
                            alt="Verify QR"
                            className={compact ? "w-14 h-14 object-contain" : "w-16 h-16 object-contain"}
                        />
                    ) : (
                        <div className="w-14 h-14 bg-gray-100 rounded flex items-center justify-center text-[8px] font-bold text-gray-400 text-center">
                            UNPAID
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
