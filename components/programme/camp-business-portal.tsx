"use client"

import { useState, useEffect, useCallback } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import {
    Store,
    Phone,
    MessageSquare,
    MapPin,
    Search,
    FileText,
    CheckCircle2,
    XCircle,
    Clock,
    CreditCard,
    Award,
    ShieldCheck,
    AlertTriangle,
    Copy,
    Loader2,
    Printer,
    Sparkles,
    UserCheck,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "sonner"
import {
    submitVendorSpaceApplication,
    lookupVendorApplications,
    initializeVendorPayment,
    verifyVendorPayment,
} from "@/lib/actions/programme-camp-ops"

export const VENDOR_CATEGORIES = [
    { value: "ALL", label: "All Categories" },
    { value: "BOOKS_MEDIA", label: "Books & Islamic Literature" },
    { value: "CLOTHING_ATTIRE", label: "Clothing, Abayas & Caps" },
    { value: "PERFUMERY_OILS", label: "Perfumery, Attar & Oils" },
    { value: "FOOD_BEVERAGES", label: "Food, Snacks & Drinks" },
    { value: "ELECTRONICS", label: "Electronics & Accessories" },
    { value: "HEALTH_HERBAL", label: "Health, Honey & Herbal" },
    { value: "SERVICES", label: "Services & Laundry" },
    { value: "OTHER", label: "Other Merchandise" },
]

export const SPACE_TYPES = [
    { value: "STANDARD_STALL", label: "Standard Stall / Booth" },
    { value: "TABLE_SPACE", label: "Table / Display Space" },
    { value: "FOOD_STAND", label: "Food & Refreshment Stand" },
    { value: "PAVILION_TENT", label: "Large Pavilion / Tent Space" },
    { value: "SERVICE_DESK", label: "Service Desk (Laundry / Charging / Tech)" },
]

interface CampBusinessPortalProps {
    programme: {
        id: string
        title: string
        venue?: string | null
    }
    licensedVendors: any[]
    initialMyApplications: any[]
    assignedOfficer: {
        departmentName: string
        name: string
        phone?: string | null
        email?: string | null
    }
    defaultUser?: {
        name?: string | null
        email?: string | null
    } | null
}

export function CampBusinessPortal({
    programme,
    licensedVendors,
    initialMyApplications,
    assignedOfficer,
    defaultUser,
}: CampBusinessPortalProps) {
    const searchParams = useSearchParams()
    const initialTab = searchParams.get("tab")
    const verifyVendorId = searchParams.get("verify_vendor_payment")
    const verifyRef = searchParams.get("reference") || searchParams.get("trxref")

    const [activeTab, setActiveTab] = useState<"directory" | "apply" | "track">(
        verifyVendorId
            ? "track"
            : initialTab === "apply"
            ? "apply"
            : initialTab === "track"
            ? "track"
            : "directory"
    )

    // Directory filters
    const [dirSearch, setDirSearch] = useState("")
    const [dirCategory, setDirCategory] = useState("ALL")

    // Application form state
    const [businessName, setBusinessName] = useState("")
    const [ownerName, setOwnerName] = useState(defaultUser?.name || "")
    const [phoneNumber, setPhoneNumber] = useState("")
    const [whatsappNumber, setWhatsappNumber] = useState("")
    const [email, setEmail] = useState(defaultUser?.email || "")
    const [category, setCategory] = useState("BOOKS_MEDIA")
    const [spaceType, setSpaceType] = useState("STANDARD_STALL")
    const [goodsToSell, setGoodsToSell] = useState("")
    const [description, setDescription] = useState("")
    const [acceptedTerms, setAcceptedTerms] = useState(false)
    const [acceptedIslamicEtiquette, setAcceptedIslamicEtiquette] = useState(false)
    const [undertakingSignatory, setUndertakingSignatory] = useState(defaultUser?.name || "")
    const [submitting, setSubmitting] = useState(false)
    const [submittedResult, setSubmittedResult] = useState<{
        id: string
        applicationCode: string
        assignedOfficerName: string
    } | null>(null)

    // Tracker state
    const [lookupQuery, setLookupQuery] = useState("")
    const [trackedApps, setTrackedApps] = useState<any[]>(initialMyApplications || [])
    const [searching, setSearching] = useState(false)
    const [payingId, setPayingId] = useState<string | null>(null)
    const [verifyingPayment, setVerifyingPayment] = useState(false)
    const [paymentBanner, setPaymentBanner] = useState<string | null>(null)

    const refreshTracker = useCallback(
        async (q?: string) => {
            setSearching(true)
            const res = await lookupVendorApplications(programme.id, q)
            if (res.success) {
                setTrackedApps(res.data || [])
            } else {
                toast.error(res.error || "Could not look up applications")
            }
            setSearching(false)
        },
        [programme.id]
    )

    // Handle Paystack callback verification automatically
    useEffect(() => {
        if (!verifyVendorId || !verifyRef) return
        let cancelled = false

        const runVerify = async () => {
            setVerifyingPayment(true)
            setActiveTab("track")
            const res = await verifyVendorPayment(verifyVendorId, verifyRef)
            if (cancelled) return
            setVerifyingPayment(false)
            if (res.success) {
                const msg =
                    "Payment verified! Your application has automatically moved to the next stage on the Assigned Business Officer's desk for final space allocation & Seller Licence issuance."
                setPaymentBanner(msg)
                toast.success("Payment confirmed!")
                if (res.allocationCode) {
                    setLookupQuery(res.allocationCode)
                    await refreshTracker(res.allocationCode)
                } else {
                    await refreshTracker()
                }
            } else {
                toast.error(res.error || "Payment verification failed")
            }
        }

        runVerify()
        return () => {
            cancelled = true
        }
    }, [verifyVendorId, verifyRef, refreshTracker])

    const handleSubmitApplication = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!acceptedTerms || !acceptedIslamicEtiquette) {
            toast.error("Please accept both the TMC Terms & Conditions and the Islamic Marketing Etiquette Undertaking.")
            return
        }

        setSubmitting(true)
        const res = await submitVendorSpaceApplication({
            programmeId: programme.id,
            businessName,
            ownerName,
            phoneNumber,
            whatsappNumber: whatsappNumber || phoneNumber,
            email,
            category,
            spaceType,
            goodsToSell,
            description,
            acceptedTerms,
            acceptedIslamicEtiquette,
            undertakingSignatory,
        })

        if (res.success && res.applicationCode) {
            toast.success("Space application submitted successfully!")
            setSubmittedResult({
                id: res.id!,
                applicationCode: res.applicationCode,
                assignedOfficerName: res.assignedOfficerName || assignedOfficer.name,
            })
            setLookupQuery(res.applicationCode)
            await refreshTracker(res.applicationCode)
        } else {
            toast.error(res.error || "Failed to submit application")
        }
        setSubmitting(false)
    }

    const handleLookupSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        await refreshTracker(lookupQuery)
    }

    const handleProceedToPay = async (vendorId: string) => {
        setPayingId(vendorId)
        const res = await initializeVendorPayment(vendorId)
        if (res.success) {
            if ((res as any).free) {
                toast.success("Fee waived! Application moved to the Assigned Business Officer's desk for licence issuance.")
                await refreshTracker(lookupQuery || undefined)
            } else if ((res as any).authorizationUrl) {
                window.location.href = (res as any).authorizationUrl
                return
            }
        } else {
            toast.error(res.error || "Could not initialize payment")
        }
        setPayingId(null)
    }

    const copyText = async (text: string, label: string) => {
        try {
            await navigator.clipboard.writeText(text)
            toast.success(`${label} copied!`)
        } catch {
            toast.error("Copy failed")
        }
    }

    const filteredVendors = licensedVendors.filter((v) => {
        const q = dirSearch.toLowerCase()
        const matchesQuery =
            !q ||
            v.businessName?.toLowerCase().includes(q) ||
            v.ownerName?.toLowerCase().includes(q) ||
            v.goodsToSell?.toLowerCase().includes(q) ||
            v.description?.toLowerCase().includes(q) ||
            v.stallNumber?.toLowerCase().includes(q)
        const matchesCat = dirCategory === "ALL" || v.category === dirCategory
        return matchesQuery && matchesCat
    })

    return (
        <div className="space-y-6">
            {/* Banner */}
            <div className="bg-gradient-to-r from-purple-800 via-indigo-700 to-purple-900 text-white rounded-3xl p-6 sm:p-8 shadow-lg">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                    <div className="max-w-2xl space-y-2">
                        <Badge className="bg-white/20 text-white border-none font-bold text-xs uppercase tracking-wider">
                            Camp Business & Vendor Directory
                        </Badge>
                        <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                            Camp Business, Space Applications & Authorised Sellers
                        </h1>
                        <p className="text-purple-100 text-xs sm:text-sm">
                            Apply for an official business space, track Business Officer approval & payment, download your Authorised Seller Licence, or browse licensed vendors during {programme.title}.
                        </p>
                        <div className="pt-1 flex flex-wrap items-center gap-3 text-xs text-purple-100/90">
                            <span className="inline-flex items-center gap-1.5 bg-white/10 px-3 py-1 rounded-full font-semibold">
                                <UserCheck className="w-3.5 h-3.5 text-emerald-300" />
                                Assigned Business Officer: {assignedOfficer.name}
                            </span>
                            {assignedOfficer.phone && (
                                <span className="inline-flex items-center gap-1 bg-white/10 px-3 py-1 rounded-full">
                                    <Phone className="w-3 h-3" /> {assignedOfficer.phone}
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-2 shrink-0">
                        <Button
                            onClick={() => setActiveTab("apply")}
                            className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl text-xs shadow-md"
                        >
                            <FileText className="w-4 h-4 mr-1.5" /> Apply for a Space
                        </Button>
                        <Button
                            onClick={() => setActiveTab("track")}
                            variant="outline"
                            className="bg-white/10 hover:bg-white/20 text-white border-white/25 font-bold rounded-xl text-xs"
                        >
                            <Search className="w-4 h-4 mr-1.5" /> Track / Pay / Licence
                        </Button>
                    </div>
                </div>
            </div>

            {/* Mode Switcher Tabs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-white p-2 rounded-2xl border border-gray-200 shadow-2xs">
                <button
                    type="button"
                    onClick={() => setActiveTab("directory")}
                    className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold transition-all ${
                        activeTab === "directory"
                            ? "bg-purple-700 text-white shadow-sm"
                            : "text-gray-600 hover:bg-gray-100"
                    }`}
                >
                    <Store className="w-4 h-4" />
                    Authorised Sellers ({licensedVendors.length})
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab("apply")}
                    className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold transition-all ${
                        activeTab === "apply"
                            ? "bg-emerald-700 text-white shadow-sm"
                            : "text-gray-600 hover:bg-gray-100"
                    }`}
                >
                    <FileText className="w-4 h-4" />
                    Apply for Business Space
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab("track")}
                    className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold transition-all ${
                        activeTab === "track"
                            ? "bg-indigo-700 text-white shadow-sm"
                            : "text-gray-600 hover:bg-gray-100"
                    }`}
                >
                    <Award className="w-4 h-4" />
                    Track Status, Pay & Licence
                </button>
            </div>

            {/* TAB 1: AUTHORISED VENDORS DIRECTORY */}
            {activeTab === "directory" && (
                <div className="space-y-4">
                    <div className="bg-white p-3 rounded-2xl border border-gray-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
                        <div className="relative w-full sm:w-80">
                            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <Input
                                value={dirSearch}
                                onChange={(e) => setDirSearch(e.target.value)}
                                placeholder="Search authorised business, goods, stall..."
                                className="pl-9 h-9 text-xs rounded-xl"
                            />
                        </div>
                        <select
                            value={dirCategory}
                            onChange={(e) => setDirCategory(e.target.value)}
                            className="h-9 w-full sm:w-auto rounded-xl border border-gray-300 bg-white px-3 text-xs font-medium focus:ring-2 focus:ring-purple-500"
                        >
                            {VENDOR_CATEGORIES.map((c) => (
                                <option key={c.value} value={c.value}>
                                    {c.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {filteredVendors.length === 0 ? (
                        <div className="bg-white rounded-3xl border border-gray-200 p-12 text-center space-y-3">
                            <Store className="w-12 h-12 text-gray-300 mx-auto" />
                            <h3 className="text-base font-bold text-gray-800">
                                No authorised camp sellers listed yet
                            </h3>
                            <p className="text-xs text-gray-500 max-w-md mx-auto">
                                Sellers must apply for a business space, receive Business Officer approval, complete payment, and be issued an official Camp Seller Licence before appearing in the public directory.
                            </p>
                            <Button
                                onClick={() => setActiveTab("apply")}
                                className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold mt-2"
                            >
                                <FileText className="w-3.5 h-3.5 mr-1.5" /> Apply for a Business Space
                            </Button>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {filteredVendors.map((v: any) => (
                                <Card
                                    key={v.id}
                                    className="rounded-2xl border border-gray-200 shadow-xs hover:shadow-md transition-all flex flex-col justify-between overflow-hidden bg-white"
                                >
                                    <CardContent className="p-5 space-y-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="flex items-center gap-1.5 flex-wrap mb-1">
                                                    <span className="inline-block px-2 py-0.5 bg-purple-50 text-purple-700 text-[10px] font-black rounded-md uppercase tracking-wider">
                                                        {v.category?.replace("_", " ")}
                                                    </span>
                                                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-md">
                                                        <ShieldCheck className="w-3 h-3" /> Licensed
                                                    </span>
                                                </div>
                                                <h3 className="text-base font-black text-gray-900">
                                                    {v.businessName}
                                                </h3>
                                                <p className="text-xs text-gray-500 mt-0.5">
                                                    Proprietor: {v.ownerName}
                                                </p>
                                            </div>
                                            <div className="text-right shrink-0">
                                                <span className="px-2.5 py-1 bg-gray-100 text-gray-800 font-mono text-xs font-black rounded-lg border border-gray-200">
                                                    {v.stallNumber || "STAND"}
                                                </span>
                                            </div>
                                        </div>

                                        {(v.goodsToSell || v.description) && (
                                            <p className="text-xs text-gray-600 bg-gray-50 p-2.5 rounded-xl border border-gray-100">
                                                <span className="font-bold text-gray-700">Goods / Items: </span>
                                                {v.goodsToSell || v.description}
                                            </p>
                                        )}

                                        {v.licenceNumber && (
                                            <p className="text-[11px] font-mono text-emerald-700 font-semibold">
                                                Licence: {v.licenceNumber}
                                            </p>
                                        )}
                                    </CardContent>

                                    <div className="p-3.5 bg-gray-50/80 border-t flex items-center justify-between gap-2">
                                        <div className="text-[11px] font-bold text-gray-500 flex items-center gap-1">
                                            <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                                            Stall: {v.stallNumber || "Business Pavilion"}
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <a
                                                href={`https://wa.me/${v.whatsappNumber?.replace(/\+/g, "") || v.phoneNumber}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-bold transition-colors shadow-2xs"
                                            >
                                                <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                                            </a>
                                            <a
                                                href={`tel:${v.phoneNumber}`}
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-800 text-xs font-bold transition-colors"
                                            >
                                                <Phone className="w-3.5 h-3.5" /> Call
                                            </a>
                                        </div>
                                    </div>
                                </Card>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* TAB 2: APPLY FOR BUSINESS SPACE */}
            {activeTab === "apply" && (
                <div className="space-y-6">
                    {submittedResult ? (
                        <Card className="rounded-3xl border-2 border-emerald-200 bg-emerald-50/40 shadow-sm">
                            <CardContent className="p-6 sm:p-8 text-center space-y-4 max-w-xl mx-auto">
                                <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                                    <CheckCircle2 className="w-8 h-8" />
                                </div>
                                <h2 className="text-xl font-black text-gray-900">
                                    Space Application Submitted!
                                </h2>
                                <p className="text-xs sm:text-sm text-gray-600">
                                    Your application has been routed to the desk of{" "}
                                    <strong className="text-gray-900">{submittedResult.assignedOfficerName}</strong> for review.
                                    Once approved, an Allocation Code will be generated and you will be able to proceed to payment and receive your Seller Licence.
                                </p>
                                <div className="bg-white border border-emerald-200 rounded-2xl p-4 inline-flex flex-col items-center gap-1">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                                        Your Application Tracking Code
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <span className="text-2xl font-mono font-black text-emerald-800">
                                            {submittedResult.applicationCode}
                                        </span>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => copyText(submittedResult.applicationCode, "Application Code")}
                                            className="h-8 w-8 p-0"
                                        >
                                            <Copy className="w-4 h-4" />
                                        </Button>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                                    <Button
                                        onClick={() => {
                                            setActiveTab("track")
                                            setSubmittedResult(null)
                                        }}
                                        className="bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-bold"
                                    >
                                        Track My Application
                                    </Button>
                                    <Button
                                        variant="outline"
                                        onClick={() => {
                                            setSubmittedResult(null)
                                            setBusinessName("")
                                            setGoodsToSell("")
                                            setDescription("")
                                            setAcceptedTerms(false)
                                            setAcceptedIslamicEtiquette(false)
                                        }}
                                        className="rounded-xl text-xs font-bold"
                                    >
                                        Submit Another Application
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    ) : (
                        <Card className="rounded-3xl border border-gray-200 bg-white shadow-xs">
                            <CardContent className="p-6 sm:p-8 space-y-6">
                                <div className="border-b pb-4">
                                    <Badge className="bg-emerald-100 text-emerald-800 font-bold text-[11px] mb-2">
                                        Step 1 of 4 — Seller Space Application
                                    </Badge>
                                    <h2 className="text-xl font-black text-gray-900">
                                        Apply for a Camp Business Space
                                    </h2>
                                    <p className="text-xs text-gray-500 mt-1">
                                        Every prospective seller must apply through the portal, declare all goods/items to be sold, and sign the TMC Terms & Islamic Marketing Etiquette Undertaking.
                                    </p>
                                </div>

                                <form onSubmit={handleSubmitApplication} className="space-y-6">
                                    {/* Business & Seller Details */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="space-y-1.5 sm:col-span-2">
                                            <Label className="text-xs font-bold text-gray-700">
                                                Business / Brand Name *
                                            </Label>
                                            <Input
                                                required
                                                value={businessName}
                                                onChange={(e) => setBusinessName(e.target.value)}
                                                placeholder="e.g. Al-Bayan Islamic Bookshop & Modest Wear"
                                                className="h-10 text-xs rounded-xl"
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-bold text-gray-700">
                                                Proprietor / Seller Full Name *
                                            </Label>
                                            <Input
                                                required
                                                value={ownerName}
                                                onChange={(e) => {
                                                    setOwnerName(e.target.value)
                                                    if (!undertakingSignatory) setUndertakingSignatory(e.target.value)
                                                }}
                                                placeholder="e.g. Bro. Rasheed Adeleke"
                                                className="h-10 text-xs rounded-xl"
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-bold text-gray-700">
                                                Email Address * (for payment receipt & licence)
                                            </Label>
                                            <Input
                                                type="email"
                                                required
                                                value={email}
                                                onChange={(e) => setEmail(e.target.value)}
                                                placeholder="seller@example.com"
                                                className="h-10 text-xs rounded-xl"
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-bold text-gray-700">
                                                Phone Number *
                                            </Label>
                                            <Input
                                                required
                                                value={phoneNumber}
                                                onChange={(e) => setPhoneNumber(e.target.value)}
                                                placeholder="08012345678"
                                                className="h-10 text-xs rounded-xl"
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-bold text-gray-700">
                                                WhatsApp Number
                                            </Label>
                                            <Input
                                                value={whatsappNumber}
                                                onChange={(e) => setWhatsappNumber(e.target.value)}
                                                placeholder="08012345678"
                                                className="h-10 text-xs rounded-xl"
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-bold text-gray-700">
                                                Business Category *
                                            </Label>
                                            <select
                                                value={category}
                                                onChange={(e) => setCategory(e.target.value)}
                                                className="w-full h-10 rounded-xl border border-gray-300 bg-white px-3 text-xs font-medium focus:ring-2 focus:ring-emerald-500"
                                            >
                                                {VENDOR_CATEGORIES.filter((c) => c.value !== "ALL").map((c) => (
                                                    <option key={c.value} value={c.value}>
                                                        {c.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-bold text-gray-700">
                                                Requested Space Type *
                                            </Label>
                                            <select
                                                value={spaceType}
                                                onChange={(e) => setSpaceType(e.target.value)}
                                                className="w-full h-10 rounded-xl border border-gray-300 bg-white px-3 text-xs font-medium focus:ring-2 focus:ring-emerald-500"
                                            >
                                                {SPACE_TYPES.map((s) => (
                                                    <option key={s.value} value={s.value}>
                                                        {s.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className="space-y-1.5 sm:col-span-2">
                                            <Label className="text-xs font-bold text-gray-700">
                                                Type of Goods / Items to be Sold *
                                            </Label>
                                            <Textarea
                                                required
                                                value={goodsToSell}
                                                onChange={(e) => setGoodsToSell(e.target.value)}
                                                placeholder="Explicitly list all goods, merchandise, or services you intend to sell on camp (e.g., Mushaf/Qurans, Tafseer & Hadith books, Hijabs/Abayas, Miswak, Non-alcoholic Attar/Perfumes, Natural Honey, Halal Snacks)..."
                                                rows={3}
                                                className="text-xs rounded-xl"
                                            />
                                        </div>

                                        <div className="space-y-1.5 sm:col-span-2">
                                            <Label className="text-xs font-bold text-gray-700">
                                                Additional Notes / Special Space Requirements (Optional)
                                            </Label>
                                            <Textarea
                                                value={description}
                                                onChange={(e) => setDescription(e.target.value)}
                                                placeholder="Any power/lighting, refrigeration, or setup notes for the Business Officer..."
                                                rows={2}
                                                className="text-xs rounded-xl"
                                            />
                                        </div>
                                    </div>

                                    {/* TMC Specific Terms & Conditions */}
                                    <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 sm:p-5 space-y-3">
                                        <div className="flex items-center gap-2 text-amber-900 font-black text-sm">
                                            <ShieldCheck className="w-4 h-4 text-amber-700" />
                                            TMC Camp Business Terms & Conditions
                                        </div>
                                        <ul className="list-disc pl-5 space-y-1.5 text-xs text-gray-700 leading-relaxed">
                                            <li>
                                                <strong>Authorised Goods Only:</strong> Only goods and items expressly declared in this application and approved by the Assigned Business Officer may be displayed or sold on camp.
                                            </li>
                                            <li>
                                                <strong>Observance of Prayer & Programme Hours:</strong> All stalls must suspend commercial activity during congregational Solat (prayers), Jumu&apos;ah, and mandatory plenary sessions as directed by camp leadership.
                                            </li>
                                            <li>
                                                <strong>Space Discipline & Non-Transferability:</strong> Allocated stall spaces and Seller Licences are strictly non-transferable and must remain within demarcated boundaries.
                                            </li>
                                            <li>
                                                <strong>Hygiene, Safety & Security:</strong> Sellers must maintain clean surroundings, dispose of waste properly, avoid unauthorized open flames/electrical tampering, and submit to camp security vetting.
                                            </li>
                                            <li>
                                                <strong>Revocation Rights:</strong> The Muslim Congress (TMC) Business Committee reserves the right to revoke a Seller Licence without refund if any stipulated camp condition is violated.
                                            </li>
                                        </ul>
                                        <label className="flex items-start gap-2.5 pt-2 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={acceptedTerms}
                                                onChange={(e) => setAcceptedTerms(e.target.checked)}
                                                className="mt-0.5 h-4 w-4 rounded border-amber-400 text-emerald-700 focus:ring-emerald-600"
                                            />
                                            <span className="text-xs font-bold text-gray-800">
                                                I have read and agree to abide strictly by all TMC Camp Business Terms &amp; Conditions stipulated above. *
                                            </span>
                                        </label>
                                    </div>

                                    {/* Undertaking on Islamic Marketing Etiquette */}
                                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 sm:p-5 space-y-3">
                                        <div className="flex items-center gap-2 text-emerald-900 font-black text-sm">
                                            <Sparkles className="w-4 h-4 text-emerald-700" />
                                            Seller Undertaking on Islamic Marketing Etiquette (Adab al-Bay&apos;)
                                        </div>
                                        <ul className="list-disc pl-5 space-y-1.5 text-xs text-gray-700 leading-relaxed">
                                            <li>
                                                <strong>Halal &amp; Wholesome Merchandise:</strong> I undertake to sell exclusively Halal, Tayyib, and Shari&apos;ah-compliant items, free from prohibited, counterfeit, or expired products.
                                            </li>
                                            <li>
                                                <strong>Truthfulness &amp; Transparency:</strong> I undertake to be truthful in product descriptions, disclose any defects honestly, avoid deceptive marketing (<em>Gharar</em>/<em>Ghashsh</em>), and uphold fair weights, measures, and reasonable pricing.
                                            </li>
                                            <li>
                                                <strong>Modesty &amp; Islamic Conduct:</strong> I and my stall attendants will observe Islamic dress code, courteous speech, and proper gender decorum at all times within the camp premises.
                                            </li>
                                            <li>
                                                <strong>Amicable Dispute Resolution:</strong> I undertake to resolve any customer or vendor concern peacefully and submit to the arbitration of the TMC Business Committee.
                                            </li>
                                        </ul>
                                        <label className="flex items-start gap-2.5 pt-2 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={acceptedIslamicEtiquette}
                                                onChange={(e) => setAcceptedIslamicEtiquette(e.target.checked)}
                                                className="mt-0.5 h-4 w-4 rounded border-emerald-400 text-emerald-700 focus:ring-emerald-600"
                                            />
                                            <span className="text-xs font-bold text-gray-800">
                                                I solemnly undertake to abide by Islamic marketing etiquette and all conditions stipulated by The Muslim Congress (TMC). *
                                            </span>
                                        </label>

                                        <div className="pt-2 space-y-1.5">
                                            <Label className="text-xs font-bold text-emerald-900">
                                                Digital Signature (Type your Full Name to execute this Undertaking) *
                                            </Label>
                                            <Input
                                                required
                                                value={undertakingSignatory}
                                                onChange={(e) => setUndertakingSignatory(e.target.value)}
                                                placeholder="Type your full legal name as signature"
                                                className="h-10 text-xs rounded-xl bg-white"
                                            />
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-end gap-3 pt-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => setActiveTab("directory")}
                                            className="rounded-xl text-xs font-semibold"
                                        >
                                            Cancel
                                        </Button>
                                        <Button
                                            type="submit"
                                            disabled={submitting}
                                            className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black px-6 h-10 shadow-sm"
                                        >
                                            {submitting ? (
                                                <>
                                                    <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Submitting Application...
                                                </>
                                            ) : (
                                                "Submit Space Application"
                                            )}
                                        </Button>
                                    </div>
                                </form>
                            </CardContent>
                        </Card>
                    )}
                </div>
            )}

            {/* TAB 3: TRACK APPLICATION / PAY / DOWNLOAD LICENCE */}
            {activeTab === "track" && (
                <div className="space-y-5">
                    {verifyingPayment && (
                        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 flex items-center gap-3 text-indigo-900 text-xs font-bold">
                            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                            Verifying your space fee payment with Paystack...
                        </div>
                    )}

                    {paymentBanner && (
                        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3 text-emerald-900 text-xs">
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                            <div>
                                <p className="font-black">Payment Successful &amp; Forwarded to Assigned Officer!</p>
                                <p className="mt-0.5">{paymentBanner}</p>
                            </div>
                        </div>
                    )}

                    <Card className="rounded-2xl border border-gray-200 bg-white shadow-2xs">
                        <CardContent className="p-5 space-y-3">
                            <div>
                                <h2 className="text-base font-black text-gray-900">
                                    Track Your Business Space Application
                                </h2>
                                <p className="text-xs text-gray-500">
                                    Enter your Application Code, Allocation Code, Licence Number, Phone Number, or Email to view your review status, pay your approved space fee, or print your Official Seller Licence.
                                </p>
                            </div>
                            <form onSubmit={handleLookupSubmit} className="flex flex-col sm:flex-row gap-2">
                                <div className="relative flex-1">
                                    <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <Input
                                        value={lookupQuery}
                                        onChange={(e) => setLookupQuery(e.target.value)}
                                        placeholder="e.g. BIZ-2026-XXXXXX, ALLOC-..., phone, or email"
                                        className="pl-9 h-10 text-xs rounded-xl"
                                    />
                                </div>
                                <Button
                                    type="submit"
                                    disabled={searching}
                                    className="bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-bold h-10 px-5"
                                >
                                    {searching ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        "Check Status"
                                    )}
                                </Button>
                            </form>
                        </CardContent>
                    </Card>

                    {trackedApps.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-10 text-center space-y-2">
                            <Clock className="w-10 h-10 text-gray-300 mx-auto" />
                            <p className="text-sm font-bold text-gray-700">No applications found</p>
                            <p className="text-xs text-gray-500 max-w-sm mx-auto">
                                Enter the phone number, email, or Application Code used during submission, or apply for a new business space.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {trackedApps.map((app) => {
                                const status = app.applicationStatus || "LICENSED"
                                const feeAmt = parseFloat(app.feeAmount || "0")

                                return (
                                    <Card
                                        key={app.id}
                                        className="rounded-3xl border border-gray-200 bg-white shadow-xs overflow-hidden"
                                    >
                                        <CardContent className="p-5 sm:p-6 space-y-5">
                                            {/* Header */}
                                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b pb-4">
                                                <div>
                                                    <div className="flex items-center gap-2 flex-wrap mb-1">
                                                        {app.applicationCode && (
                                                            <Badge variant="outline" className="font-mono text-[11px]">
                                                                {app.applicationCode}
                                                            </Badge>
                                                        )}
                                                        <StatusBadge status={status} />
                                                    </div>
                                                    <h3 className="text-lg font-black text-gray-900">
                                                        {app.businessName}
                                                    </h3>
                                                    <p className="text-xs text-gray-500">
                                                        Proprietor: {app.ownerName} • {app.category?.replace("_", " ")}
                                                    </p>
                                                </div>

                                                {app.allocationCode && (
                                                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-left sm:text-right">
                                                        <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                                                            Allocation Code
                                                        </p>
                                                        <div className="flex items-center gap-1.5 justify-start sm:justify-end">
                                                            <span className="font-mono font-black text-sm text-emerald-900">
                                                                {app.allocationCode}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => copyText(app.allocationCode, "Allocation Code")}
                                                                className="text-emerald-700 hover:text-emerald-900"
                                                            >
                                                                <Copy className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            {/* 4-Stage Progress Bar */}
                                            <WorkflowStepper status={status} />

                                            {/* Stage-Specific Action / Information Box */}
                                            {status === "PENDING_REVIEW" && (
                                                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-amber-900">
                                                    <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                                                    <div>
                                                        <p className="font-black">Awaiting Business Officer Review</p>
                                                        <p className="mt-0.5 text-amber-800">
                                                            Your application is currently on the desk of{" "}
                                                            <strong>{app.assignedOfficerName || assignedOfficer.name}</strong>.
                                                            Once approved, your Allocation Code will be generated and payment will be unlocked here.
                                                        </p>
                                                    </div>
                                                </div>
                                            )}

                                            {status === "REJECTED" && (
                                                <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-red-900">
                                                    <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                                                    <div className="space-y-1">
                                                        <p className="font-black">Application Disapproved</p>
                                                        <p className="text-red-800">
                                                            <strong>Reason for Rejection:</strong>{" "}
                                                            {app.rejectionReason || "Disapproved by the Assigned Business Officer."}
                                                        </p>
                                                        {app.reviewedBy && (
                                                            <p className="text-[11px] text-red-700/80">
                                                                Reviewed by: {app.reviewedBy}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            )}

                                            {status === "APPROVED_AWAITING_PAYMENT" && (
                                                <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                                    <div className="space-y-1 text-xs text-blue-950">
                                                        <p className="font-black flex items-center gap-1.5 text-sm">
                                                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                                            Approved! Proceed to Pay Space Fee
                                                        </p>
                                                        <p className="text-blue-900">
                                                            Allocation Code:{" "}
                                                            <strong className="font-mono">{app.allocationCode}</strong> • Approved Fee:{" "}
                                                            <strong>₦{feeAmt.toLocaleString()}</strong>
                                                        </p>
                                                        <p className="text-[11px] text-blue-800">
                                                            Once payment is completed, your application moves automatically to the next stage on{" "}
                                                            <strong>{app.assignedOfficerName || assignedOfficer.name}&apos;s</strong> desk for Official Seller Licence issuance.
                                                        </p>
                                                    </div>
                                                    <Button
                                                        onClick={() => handleProceedToPay(app.id)}
                                                        disabled={payingId === app.id}
                                                        className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black h-10 px-5 shrink-0 shadow-sm"
                                                    >
                                                        {payingId === app.id ? (
                                                            <>
                                                                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Redirecting...
                                                            </>
                                                        ) : (
                                                            <>
                                                                <CreditCard className="w-4 h-4 mr-1.5" /> Proceed to Pay ₦{feeAmt.toLocaleString()}
                                                            </>
                                                        )}
                                                    </Button>
                                                </div>
                                            )}

                                            {status === "PAID_AWAITING_ALLOCATION" && (
                                                <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-indigo-950">
                                                    <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                                                    <div className="space-y-1">
                                                        <p className="font-black">
                                                            Payment Confirmed — On Assigned Officer&apos;s Desk for Final Licensing
                                                        </p>
                                                        <p className="text-indigo-900">
                                                            Your payment ({app.paymentStatus}) has been verified and your application has moved to the next stage on the desk of{" "}
                                                            <strong>{app.assignedOfficerName || assignedOfficer.name}</strong>. Your Allocation Code is{" "}
                                                            <strong className="font-mono">{app.allocationCode}</strong>. Please check back shortly to download your Official Seller Licence.
                                                        </p>
                                                    </div>
                                                </div>
                                            )}

                                            {status === "LICENSED" && (
                                                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                                    <div className="space-y-1 text-xs text-emerald-950">
                                                        <p className="font-black flex items-center gap-1.5 text-sm">
                                                            <Award className="w-4 h-4 text-emerald-700" />
                                                            Authorised Camp Seller Licence Issued!
                                                        </p>
                                                        <p className="text-emerald-900">
                                                            Licence No: <strong className="font-mono">{app.licenceNumber || "ISSUED"}</strong> • Stall:{" "}
                                                            <strong className="font-mono">{app.stallNumber || "Assigned"}</strong> • Allocation Code:{" "}
                                                            <strong className="font-mono">{app.allocationCode || "N/A"}</strong>
                                                        </p>
                                                    </div>
                                                    <Button
                                                        asChild
                                                        className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black h-10 px-5 shrink-0 shadow-sm"
                                                    >
                                                        <Link href={`/programmes/${programme.id}/vendors/licence/${app.id}`}>
                                                            <Printer className="w-4 h-4 mr-1.5" /> View / Print Seller Licence
                                                        </Link>
                                                    </Button>
                                                </div>
                                            )}

                                            {/* Summary Details */}
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-gray-50 p-3.5 rounded-2xl border border-gray-100">
                                                <div>
                                                    <span className="text-gray-400 font-semibold block">Declared Goods / Items:</span>
                                                    <span className="text-gray-800 font-medium">
                                                        {app.goodsToSell || app.description || "—"}
                                                    </span>
                                                </div>
                                                <div>
                                                    <span className="text-gray-400 font-semibold block">Undertaking Signed:</span>
                                                    <span className="text-emerald-700 font-semibold">
                                                        {app.acceptedTerms && app.acceptedIslamicEtiquette
                                                            ? `Yes (${app.undertakingSignatory || app.ownerName})`
                                                            : "Recorded"}
                                                    </span>
                                                </div>
                                            </div>
                                        </CardContent>
                                    </Card>
                                )
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

function StatusBadge({ status }: { status: string }) {
    switch (status) {
        case "PENDING_REVIEW":
            return <Badge className="bg-amber-100 text-amber-800 font-bold text-[10px]">Pending Officer Review</Badge>
        case "APPROVED_AWAITING_PAYMENT":
            return <Badge className="bg-blue-100 text-blue-800 font-bold text-[10px]">Approved — Awaiting Payment</Badge>
        case "PAID_AWAITING_ALLOCATION":
            return <Badge className="bg-indigo-100 text-indigo-800 font-bold text-[10px]">Paid — On Officer Desk for Licence</Badge>
        case "LICENSED":
            return <Badge className="bg-emerald-100 text-emerald-800 font-bold text-[10px]">Authorised &amp; Licensed</Badge>
        case "REJECTED":
            return <Badge className="bg-red-100 text-red-800 font-bold text-[10px]">Disapproved</Badge>
        default:
            return <Badge variant="outline" className="text-[10px]">{status}</Badge>
    }
}

function WorkflowStepper({ status }: { status: string }) {
    const steps = [
        { key: "APPLIED", label: "Applied" },
        { key: "REVIEWED", label: status === "REJECTED" ? "Disapproved" : "Approved & Code" },
        { key: "PAID", label: "Paid (Next Stage)" },
        { key: "LICENSED", label: "Licence Issued" },
    ]

    const currentIdx =
        status === "PENDING_REVIEW"
            ? 0
            : status === "REJECTED"
            ? 1
            : status === "APPROVED_AWAITING_PAYMENT"
            ? 1
            : status === "PAID_AWAITING_ALLOCATION"
            ? 2
            : 3

    return (
        <div className="grid grid-cols-4 gap-2">
            {steps.map((step, idx) => {
                const isRejectedStep = status === "REJECTED" && idx === 1
                const isComplete = !isRejectedStep && idx <= currentIdx
                return (
                    <div key={step.key} className="space-y-1.5">
                        <div
                            className={`h-2 rounded-full ${
                                isRejectedStep
                                    ? "bg-red-500"
                                    : isComplete
                                    ? "bg-emerald-600"
                                    : "bg-gray-200"
                            }`}
                        />
                        <p
                            className={`text-[10px] sm:text-[11px] font-bold text-center ${
                                isRejectedStep
                                    ? "text-red-700"
                                    : isComplete
                                    ? "text-emerald-800"
                                    : "text-gray-400"
                            }`}
                        >
                            {idx + 1}. {step.label}
                        </p>
                    </div>
                )
            })}
        </div>
    )
}
