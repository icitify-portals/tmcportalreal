"use client"

import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Printer, ArrowLeft, ShieldCheck, UserCheck, CheckCircle2, MapPin, Phone, Building2 } from "lucide-react"

interface ExitPermitCardProps {
    permit: any
    programme: {
        id: string
        title: string
        venue?: string | null
    }
}

function fmt(dt?: string | Date | null) {
    if (!dt) return "—"
    const d = new Date(dt)
    if (Number.isNaN(d.getTime())) return "—"
    return d.toLocaleString([], {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    })
}

export function ExitPermitCard({ permit, programme }: ExitPermitCardProps) {
    return (
        <div className="space-y-4">
            {/* Toolbar (hidden when printing) */}
            <div className="flex items-center justify-between gap-3 print:hidden">
                <Link
                    href={`/programmes/${programme.id}/gate-pass`}
                    className="inline-flex items-center text-xs font-bold text-emerald-700 hover:text-emerald-800"
                >
                    <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to Camp Exit Portal
                </Link>
                <Button
                    onClick={() => window.print()}
                    className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl gap-1.5"
                >
                    <Printer className="w-4 h-4" /> Print / Save Exit Permit (PDF)
                </Button>
            </div>

            {/* Official Printable Exit Permit */}
            <div className="bg-white rounded-3xl border-2 border-emerald-900/20 shadow-lg overflow-hidden print:shadow-none print:border-2 print:border-gray-900">
                {/* Header */}
                <div className="bg-gradient-to-r from-emerald-950 via-teal-900 to-slate-900 text-white p-6 text-center print:bg-white print:text-gray-900 print:border-b-2 print:border-gray-900">
                    <p className="text-[11px] font-black uppercase tracking-[0.2em] text-emerald-300 print:text-gray-600">
                        The Muslim Congress (TMC) • Camp Security Unit
                    </p>
                    <h1 className="text-2xl font-black tracking-tight mt-1">
                        OFFICIAL DELEGATE CAMP EXIT PERMIT
                    </h1>
                    <p className="text-xs text-emerald-100/90 mt-1 print:text-gray-700">
                        {programme.title} {programme.venue ? `— ${programme.venue}` : ""}
                    </p>
                </div>

                {/* Body */}
                <div className="p-6 md:p-8 space-y-6">
                    {/* Permit Number & Type */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200">
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
                                Official Exit Permit Number
                            </p>
                            <p className="text-3xl font-black font-mono text-emerald-950 mt-0.5">
                                {permit.permitNumber || permit.passNumber}
                            </p>
                            {permit.requestCode && (
                                <p className="text-[11px] font-mono text-gray-500 mt-0.5">
                                    Request Ref: {permit.requestCode}
                                </p>
                            )}
                        </div>
                        <div className="flex flex-col items-start sm:items-end gap-1.5">
                            <Badge className="bg-emerald-700 text-white font-bold text-xs px-3 py-1">
                                {permit.exitType === "FINAL_EXIT" ? "FINAL CAMP EXIT" : "TEMPORARY CAMP EXIT"}
                            </Badge>
                            <span className="text-[11px] font-semibold text-gray-600">
                                Status: <strong className="text-gray-900">{permit.status}</strong>
                            </span>
                        </div>
                    </div>

                    {/* Delegate & Movement Details */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div className="p-4 rounded-2xl border border-gray-200 space-y-2">
                            <p className="text-[10px] font-black uppercase tracking-wider text-gray-400">
                                Delegate Particulars
                            </p>
                            <div>
                                <span className="text-gray-500">Full Name: </span>
                                <span className="font-black text-gray-900 text-sm">{permit.delegateName}</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-gray-700">
                                <Phone className="w-3.5 h-3.5 text-gray-400" />
                                <span className="font-semibold">{permit.phoneNumber}</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-gray-700">
                                <Building2 className="w-3.5 h-3.5 text-gray-400" />
                                <span>
                                    LG: <strong>{permit.localGovernment || "—"}</strong>
                                    {permit.state ? ` • ${permit.state}` : ""}
                                    {permit.branch ? ` • ${permit.branch}` : ""}
                                </span>
                            </div>
                        </div>

                        <div className="p-4 rounded-2xl border border-gray-200 space-y-2">
                            <p className="text-[10px] font-black uppercase tracking-wider text-gray-400">
                                Exit Movement Particulars
                            </p>
                            <div>
                                <span className="text-gray-500">Reason: </span>
                                <span className="font-bold text-gray-900">{permit.reason}</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-gray-700">
                                <MapPin className="w-3.5 h-3.5 text-gray-400" />
                                <span>Destination: <strong>{permit.destination}</strong></span>
                            </div>
                            <div>
                                <span className="text-gray-500">Gate Exit Time: </span>
                                <span className="font-semibold text-gray-900">{fmt(permit.exitTime)}</span>
                            </div>
                            {permit.exitType !== "FINAL_EXIT" && (
                                <div>
                                    <span className="text-gray-500">Expected Return: </span>
                                    <span className="font-bold text-red-700">{fmt(permit.expectedReturnTime)}</span>
                                </div>
                            )}
                            {permit.actualReturnTime && (
                                <div>
                                    <span className="text-gray-500">Actual Return Check-In: </span>
                                    <span className="font-bold text-emerald-700">{fmt(permit.actualReturnTime)}</span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Two-Stage Authorization Chain */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200 space-y-1.5">
                            <div className="flex items-center gap-1.5 font-black text-amber-900">
                                <UserCheck className="w-4 h-4 text-amber-700" />
                                STAGE 1: LOCAL GOVERNMENT WAKIL APPROVAL
                            </div>
                            <p className="text-gray-700">
                                Approved By: <strong>{permit.wakilApprovedBy || permit.approvedBy || "Local Government Wakil"}</strong>
                            </p>
                            <p className="text-gray-600">
                                Local Government: <strong>{permit.localGovernment || "—"}</strong>
                            </p>
                            <p className="text-gray-500 text-[11px]">
                                Timestamp: {fmt(permit.wakilApprovedAt || permit.createdAt)}
                            </p>
                            {permit.wakilNotes && (
                                <p className="text-[11px] text-gray-600 italic">Note: &ldquo;{permit.wakilNotes}&rdquo;</p>
                            )}
                        </div>

                        <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200 space-y-1.5">
                            <div className="flex items-center gap-1.5 font-black text-blue-900">
                                <ShieldCheck className="w-4 h-4 text-blue-700" />
                                STAGE 2: SECURITY UNIT PERMIT ISSUANCE
                            </div>
                            <p className="text-gray-700">
                                Issued By: <strong>{permit.permitIssuedBy || permit.securityOfficerExit || "Camp Security Unit"}</strong>
                            </p>
                            <p className="text-gray-600">
                                Permit Number: <strong className="font-mono">{permit.permitNumber || permit.passNumber}</strong>
                            </p>
                            <p className="text-gray-500 text-[11px]">
                                Timestamp: {fmt(permit.permitIssuedAt || permit.exitTime)}
                            </p>
                            {permit.securityNotes && (
                                <p className="text-[11px] text-gray-600 italic">Security Note: &ldquo;{permit.securityNotes}&rdquo;</p>
                            )}
                        </div>
                    </div>

                    {/* Footer Record Notice */}
                    <div className="border-t pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-gray-500">
                        <span className="inline-flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            Archived in Camp Security Registry for Daily Exit Movement Reporting
                        </span>
                        <span className="font-mono">Record ID: {permit.id.slice(0, 12).toUpperCase()}</span>
                    </div>
                </div>
            </div>
        </div>
    )
}
