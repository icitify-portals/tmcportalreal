"use client"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Printer, ArrowLeft, ShieldCheck, Award, CheckCircle2, MapPin, Store } from "lucide-react"
import Link from "next/link"

interface VendorLicenceCardProps {
    vendor: any
    programme: {
        id: string
        title: string
        venue?: string | null
        startDate?: Date | string | null
        endDate?: Date | string | null
    }
}

export function VendorLicenceCard({ vendor, programme }: VendorLicenceCardProps) {
    const issuedDate = vendor.licenceIssuedAt
        ? new Date(vendor.licenceIssuedAt).toLocaleDateString("en-NG", {
              year: "numeric",
              month: "long",
              day: "numeric",
          })
        : new Date().toLocaleDateString("en-NG", {
              year: "numeric",
              month: "long",
              day: "numeric",
          })

    return (
        <div className="space-y-5">
            {/* Non-printable action bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                <Link
                    href={`/programmes/${programme.id}/vendors?tab=track`}
                    className="inline-flex items-center text-sm font-semibold text-emerald-700 hover:text-emerald-800"
                >
                    <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to Camp Business Portal
                </Link>
                <Button
                    onClick={() => window.print()}
                    className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black gap-2 shadow-sm"
                >
                    <Printer className="w-4 h-4" /> Print / Save Seller Licence (PDF)
                </Button>
            </div>

            {/* Printable Licence Document */}
            <div className="bg-white border-4 border-double border-emerald-800 rounded-3xl p-6 sm:p-10 shadow-xl print:shadow-none print:rounded-none space-y-6 relative overflow-hidden">
                {/* Decorative header */}
                <div className="text-center border-b-2 border-emerald-100 pb-6 space-y-2">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-black uppercase tracking-widest">
                        <Award className="w-4 h-4" /> The Muslim Congress (TMC)
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-gray-900 uppercase">
                        Authorised Camp Seller Licence
                    </h1>
                    <p className="text-xs sm:text-sm font-semibold text-emerald-800">
                        {programme.title}
                    </p>
                    {programme.venue && (
                        <p className="text-xs text-gray-500 flex items-center justify-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-emerald-600" /> {programme.venue}
                        </p>
                    )}
                </div>

                {/* Official Codes Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4">
                    <div className="text-center sm:text-left">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                            Official Licence Number
                        </p>
                        <p className="text-base font-mono font-black text-emerald-950">
                            {vendor.licenceNumber || "TMC-LIC-ISSUED"}
                        </p>
                    </div>
                    <div className="text-center">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                            Allocation Code
                        </p>
                        <p className="text-base font-mono font-black text-emerald-950">
                            {vendor.allocationCode || "—"}
                        </p>
                    </div>
                    <div className="text-center sm:text-right">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                            Allocated Space / Stall
                        </p>
                        <p className="text-base font-mono font-black text-emerald-950">
                            {vendor.stallNumber || "Assigned Pavilion"}
                        </p>
                    </div>
                </div>

                {/* Licence Holder Details */}
                <div className="space-y-4">
                    <p className="text-xs sm:text-sm text-gray-700 leading-relaxed text-center">
                        This is to certify that the underlisted business and proprietor have duly applied, executed the{" "}
                        <strong>TMC Camp Business Terms &amp; Islamic Marketing Etiquette Undertaking</strong>, been reviewed and approved by the Assigned Business Officer, fulfilled space fee requirements, and are hereby{" "}
                        <strong className="text-emerald-800">AUTHORISED TO OPERATE AS A LICENSED SELLER</strong> within the camp premises.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50 rounded-2xl p-5 border border-gray-200 text-xs">
                        <div>
                            <span className="text-gray-400 font-bold uppercase text-[10px] block">
                                Business / Brand Name
                            </span>
                            <span className="text-base font-black text-gray-900 flex items-center gap-1.5 mt-0.5">
                                <Store className="w-4 h-4 text-purple-700 shrink-0" />
                                {vendor.businessName}
                            </span>
                        </div>
                        <div>
                            <span className="text-gray-400 font-bold uppercase text-[10px] block">
                                Authorised Proprietor / Seller
                            </span>
                            <span className="text-base font-bold text-gray-900 block mt-0.5">
                                {vendor.ownerName}
                            </span>
                        </div>
                        <div>
                            <span className="text-gray-400 font-bold uppercase text-[10px] block">
                                Contact Phone / Email
                            </span>
                            <span className="font-semibold text-gray-800 block mt-0.5">
                                {vendor.phoneNumber} {vendor.email ? `• ${vendor.email}` : ""}
                            </span>
                        </div>
                        <div>
                            <span className="text-gray-400 font-bold uppercase text-[10px] block">
                                Business Category &amp; Space Type
                            </span>
                            <span className="font-semibold text-gray-800 block mt-0.5">
                                {vendor.category?.replace("_", " ")} ({vendor.spaceType?.replace("_", " ") || "Standard Stall"})
                            </span>
                        </div>
                        <div className="sm:col-span-2 pt-2 border-t border-gray-200">
                            <span className="text-gray-400 font-bold uppercase text-[10px] block">
                                Approved Goods / Items Authorised for Sale
                            </span>
                            <span className="font-semibold text-gray-900 block mt-0.5">
                                {vendor.goodsToSell || vendor.description || "Approved camp merchandise"}
                            </span>
                        </div>
                        <div>
                            <span className="text-gray-400 font-bold uppercase text-[10px] block">
                                Space Fee &amp; Payment Status
                            </span>
                            <span className="font-bold text-emerald-800 block mt-0.5">
                                ₦{parseFloat(vendor.feePaid || vendor.feeAmount || "0").toLocaleString()} ({vendor.paymentStatus})
                            </span>
                        </div>
                        <div>
                            <span className="text-gray-400 font-bold uppercase text-[10px] block">
                                Islamic Marketing Undertaking
                            </span>
                            <span className="font-bold text-emerald-800 inline-flex items-center gap-1 mt-0.5">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Signed by {vendor.undertakingSignatory || vendor.ownerName}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Stipulated Compliance Notice */}
                <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 text-[11px] text-amber-950 space-y-1">
                    <p className="font-black uppercase tracking-wider text-amber-900">
                        Mandatory Display &amp; Compliance Conditions
                    </p>
                    <p>
                        1. This Licence must be visibly displayed at the allocated stall at all times and presented to Camp Security, Marshals, or Business Committee officers upon request.
                        2. Sales must strictly comply with Islamic marketing etiquette and pause during congregational prayers and plenary sessions.
                        3. Non-transferable. Valid solely for the duration of {programme.title}.
                    </p>
                </div>

                {/* Sign-off Footer */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-gray-200 items-end">
                    <div className="space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                            Authorised &amp; Issued By
                        </p>
                        <p className="text-sm font-black text-gray-900">
                            {vendor.licenceIssuedBy || vendor.assignedOfficerName || "Assigned Business Officer"}
                        </p>
                        <p className="text-xs text-gray-500">
                            Camp Business &amp; Commercial Stalls Desk • Issued {issuedDate}
                        </p>
                    </div>
                    <div className="flex sm:justify-end">
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-emerald-900 text-white text-xs font-black tracking-wide">
                            <ShieldCheck className="w-5 h-5 text-emerald-300" />
                            OFFICIAL PORTAL LICENCE
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
