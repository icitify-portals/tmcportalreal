"use client"

import { useState, useEffect, useCallback } from "react"
import { useParams } from "next/navigation"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
    Store,
    ArrowLeft,
    Search,
    Plus,
    Phone,
    MessageSquare,
    CheckCircle2,
    XCircle,
    DollarSign,
    ShieldCheck,
    Trash2,
    Edit,
    ExternalLink,
    Clock,
    Award,
    CreditCard,
    Printer,
    FileCheck2,
    Copy,
} from "lucide-react"
import Link from "next/link"
import { toast } from "sonner"
import {
    getProgrammeVendors,
    createProgrammeVendor,
    updateProgrammeVendor,
    deleteProgrammeVendor,
    reviewVendorApplication,
    confirmVendorManualPayment,
    issueVendorLicence,
} from "@/lib/actions/programme-camp-ops"
import { CampZoneSwitcher } from "@/components/programmes/camp-zone-switcher"

const VENDOR_CATEGORIES = [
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

type StageFilter =
    | "ALL"
    | "PENDING_REVIEW"
    | "APPROVED_AWAITING_PAYMENT"
    | "PAID_AWAITING_ALLOCATION"
    | "LICENSED"
    | "REJECTED"

export default function AdminProgrammeVendorsPage() {
    const params = useParams()
    const id = params.id as string

    const [vendors, setVendors] = useState<any[]>([])
    const [loading, setLoading] = useState(true)
    const [searchQuery, setSearchQuery] = useState("")
    const [categoryFilter, setCategoryFilter] = useState("ALL")
    const [stageFilter, setStageFilter] = useState<StageFilter>("ALL")

    // Create / Edit modal
    const [showCreateModal, setShowCreateModal] = useState(false)
    const [editingVendor, setEditingVendor] = useState<any | null>(null)
    const [businessName, setBusinessName] = useState("")
    const [ownerName, setOwnerName] = useState("")
    const [phoneNumber, setPhoneNumber] = useState("")
    const [whatsappNumber, setWhatsappNumber] = useState("")
    const [email, setEmail] = useState("")
    const [category, setCategory] = useState("BOOKS_MEDIA")
    const [goodsToSell, setGoodsToSell] = useState("")
    const [description, setDescription] = useState("")
    const [stallNumber, setStallNumber] = useState("")
    const [feePaid, setFeePaid] = useState("0")
    const [paymentStatus, setPaymentStatus] = useState("PAID")
    const [securityClearance, setSecurityClearance] = useState("APPROVED")
    const [isSubmitting, setIsSubmitting] = useState(false)

    // Review (Approve / Disapprove) modal
    const [reviewModal, setReviewModal] = useState<{
        vendor: any
        decision: "APPROVE" | "REJECT"
    } | null>(null)
    const [reviewFeeAmount, setReviewFeeAmount] = useState("5000")
    const [reviewStallNumber, setReviewStallNumber] = useState("")
    const [reviewNotes, setReviewNotes] = useState("")
    const [rejectionReason, setRejectionReason] = useState("")

    // Manual payment confirmation modal
    const [paymentModalVendor, setPaymentModalVendor] = useState<any | null>(null)
    const [manualFeePaid, setManualFeePaid] = useState("")
    const [manualPayRef, setManualPayRef] = useState("")
    const [manualPayNotes, setManualPayNotes] = useState("")

    // Issue Licence modal
    const [licenceModalVendor, setLicenceModalVendor] = useState<any | null>(null)
    const [licenceStallNumber, setLicenceStallNumber] = useState("")
    const [licenceNotes, setLicenceNotes] = useState("")
    const [activeZoneId, setActiveZoneId] = useState<string | null>(null)

    const loadData = useCallback(async () => {
        setLoading(true)
        const res = await getProgrammeVendors(id, { campZoneId: activeZoneId })
        if (res.success) {
            setVendors(res.data)
        } else {
            toast.error(res.error || "Failed to load business applications")
        }
        setLoading(false)
    }, [id, activeZoneId])

    useEffect(() => {
        if (id) loadData()
    }, [id, loadData])

    const resetForm = () => {
        setBusinessName("")
        setOwnerName("")
        setPhoneNumber("")
        setWhatsappNumber("")
        setEmail("")
        setCategory("BOOKS_MEDIA")
        setGoodsToSell("")
        setDescription("")
        setStallNumber("")
        setFeePaid("0")
        setPaymentStatus("PAID")
        setSecurityClearance("APPROVED")
    }

    const handleCreateVendor = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!businessName.trim() || !ownerName.trim() || !phoneNumber.trim()) {
            toast.error("Business name, owner name, and phone are required")
            return
        }

        setIsSubmitting(true)
        const res = await createProgrammeVendor({
            programmeId: id,
            businessName,
            ownerName,
            phoneNumber,
            whatsappNumber,
            email,
            category,
            goodsToSell,
            description,
            stallNumber,
            feeAmount: feePaid,
            feePaid,
            paymentStatus,
            securityClearance,
        })

        if (res.success) {
            toast.success("Camp business registered successfully!")
            setShowCreateModal(false)
            resetForm()
            loadData()
        } else {
            toast.error(res.error || "Failed to register business")
        }
        setIsSubmitting(false)
    }

    const handleUpdateVendor = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!editingVendor) return

        setIsSubmitting(true)
        const res = await updateProgrammeVendor(editingVendor.id, {
            businessName,
            ownerName,
            phoneNumber,
            whatsappNumber,
            email,
            category,
            goodsToSell,
            description,
            stallNumber,
            feePaid,
            paymentStatus,
            securityClearance,
        })

        if (res.success) {
            toast.success("Business details updated!")
            setEditingVendor(null)
            resetForm()
            loadData()
        } else {
            toast.error(res.error || "Failed to update business")
        }
        setIsSubmitting(false)
    }

    const handleDeleteVendor = async (vendorId: string, name: string) => {
        if (!confirm(`Are you sure you want to remove ${name} from the Camp Business roster?`)) return
        const res = await deleteProgrammeVendor(vendorId)
        if (res.success) {
            toast.success("Business record removed")
            loadData()
        } else {
            toast.error(res.error || "Failed to remove record")
        }
    }

    const openReviewModal = (vendor: any, decision: "APPROVE" | "REJECT") => {
        setReviewModal({ vendor, decision })
        setReviewFeeAmount(vendor.feeAmount && Number(vendor.feeAmount) > 0 ? String(vendor.feeAmount) : "5000")
        setReviewStallNumber(vendor.stallNumber || "")
        setReviewNotes(vendor.reviewNotes || "")
        setRejectionReason(vendor.rejectionReason || "")
    }

    const handleReviewSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!reviewModal) return

        setIsSubmitting(true)
        const res = await reviewVendorApplication(reviewModal.vendor.id, {
            decision: reviewModal.decision,
            feeAmount: reviewModal.decision === "APPROVE" ? reviewFeeAmount : undefined,
            stallNumber: reviewModal.decision === "APPROVE" ? reviewStallNumber : undefined,
            reviewNotes,
            rejectionReason: reviewModal.decision === "REJECT" ? rejectionReason : undefined,
        })

        if (res.success) {
            if (reviewModal.decision === "APPROVE") {
                toast.success(`Approved! Allocation Code generated: ${res.allocationCode}`)
            } else {
                toast.success("Application disapproved and rejection reason recorded.")
            }
            setReviewModal(null)
            loadData()
        } else {
            toast.error(res.error || "Review action failed")
        }
        setIsSubmitting(false)
    }

    const openManualPaymentModal = (vendor: any) => {
        setPaymentModalVendor(vendor)
        setManualFeePaid(String(vendor.feeAmount || "0"))
        setManualPayRef("")
        setManualPayNotes("")
    }

    const handleConfirmManualPayment = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!paymentModalVendor) return

        setIsSubmitting(true)
        const res = await confirmVendorManualPayment(paymentModalVendor.id, {
            feePaid: manualFeePaid,
            paymentReference: manualPayRef,
            notes: manualPayNotes,
        })

        if (res.success) {
            toast.success("Payment confirmed! Application moved to 'Paid — Ready for Licence' stage.")
            setPaymentModalVendor(null)
            loadData()
        } else {
            toast.error(res.error || "Failed to confirm payment")
        }
        setIsSubmitting(false)
    }

    const openLicenceModal = (vendor: any) => {
        setLicenceModalVendor(vendor)
        setLicenceStallNumber(vendor.stallNumber || "")
        setLicenceNotes("")
    }

    const handleIssueLicence = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!licenceModalVendor) return

        setIsSubmitting(true)
        const res = await issueVendorLicence(licenceModalVendor.id, {
            stallNumber: licenceStallNumber,
            notes: licenceNotes,
        })

        if (res.success) {
            toast.success(`Authorised Seller Licence issued! Licence No: ${res.licenceNumber}`)
            setLicenceModalVendor(null)
            loadData()
        } else {
            toast.error(res.error || "Failed to issue licence")
        }
        setIsSubmitting(false)
    }

    const openEdit = (v: any) => {
        setEditingVendor(v)
        setBusinessName(v.businessName)
        setOwnerName(v.ownerName)
        setPhoneNumber(v.phoneNumber)
        setWhatsappNumber(v.whatsappNumber || v.phoneNumber)
        setEmail(v.email || "")
        setCategory(v.category)
        setGoodsToSell(v.goodsToSell || "")
        setDescription(v.description || "")
        setStallNumber(v.stallNumber || "")
        setFeePaid(v.feePaid || "0")
        setPaymentStatus(v.paymentStatus || "PENDING")
        setSecurityClearance(v.securityClearance || "APPROVED")
    }

    const normalizeStatus = (v: any): StageFilter => {
        if (v.applicationStatus) return v.applicationStatus as StageFilter
        return "LICENSED"
    }

    const counts = {
        ALL: vendors.length,
        PENDING_REVIEW: vendors.filter((v) => normalizeStatus(v) === "PENDING_REVIEW").length,
        APPROVED_AWAITING_PAYMENT: vendors.filter((v) => normalizeStatus(v) === "APPROVED_AWAITING_PAYMENT").length,
        PAID_AWAITING_ALLOCATION: vendors.filter((v) => normalizeStatus(v) === "PAID_AWAITING_ALLOCATION").length,
        LICENSED: vendors.filter((v) => normalizeStatus(v) === "LICENSED").length,
        REJECTED: vendors.filter((v) => normalizeStatus(v) === "REJECTED").length,
    }

    const totalFees = vendors.reduce((acc, v) => acc + parseFloat(v.feePaid || "0"), 0)

    const filteredVendors = vendors.filter((v) => {
        const status = normalizeStatus(v)
        const matchesStage = stageFilter === "ALL" || status === stageFilter
        const q = searchQuery.toLowerCase()
        const matchesQuery =
            !q ||
            v.businessName?.toLowerCase().includes(q) ||
            v.ownerName?.toLowerCase().includes(q) ||
            v.phoneNumber?.includes(searchQuery) ||
            v.applicationCode?.toLowerCase().includes(q) ||
            v.allocationCode?.toLowerCase().includes(q) ||
            v.licenceNumber?.toLowerCase().includes(q) ||
            v.stallNumber?.toLowerCase().includes(q) ||
            v.goodsToSell?.toLowerCase().includes(q)
        const matchesCategory = categoryFilter === "ALL" || v.category === categoryFilter
        return matchesStage && matchesQuery && matchesCategory
    })

    const copyPublicLink = async () => {
        const url = `${window.location.origin}/programmes/${id}/vendors?tab=apply`
        try {
            await navigator.clipboard.writeText(url)
            toast.success("Seller Application link copied!")
        } catch {
            toast.error("Failed to copy link")
        }
    }

    return (
        <DashboardLayout>
            <div className="space-y-6 max-w-7xl mx-auto pb-12">
                <CampZoneSwitcher
                    programmeId={id}
                    mode="admin"
                    selectedZoneId={activeZoneId}
                    onZoneChange={(zId) => setActiveZoneId(zId)}
                />
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
                    <div className="flex items-center gap-3">
                        <Link href={`/dashboard/admin/programmes`}>
                            <Button variant="ghost" size="icon" className="rounded-xl">
                                <ArrowLeft className="w-5 h-5" />
                            </Button>
                        </Link>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <h1 className="text-2xl font-black text-gray-900 tracking-tight">
                                    Camp Business &amp; Vendor Hub
                                </h1>
                                <Badge className="bg-purple-600 text-white font-bold text-xs">
                                    Business Officer Desk
                                </Badge>
                            </div>
                            <p className="text-xs text-gray-500 mt-0.5">
                                Review seller space applications, approve with allocation codes or disapprove with reasons, verify payments, and issue Authorised Camp Seller Licences.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                        <Button
                            variant="outline"
                            onClick={copyPublicLink}
                            className="rounded-xl text-xs font-semibold gap-1.5"
                        >
                            <Copy className="w-3.5 h-3.5" /> Copy Application Link
                        </Button>
                        <Link href={`/programmes/${id}/vendors`} target="_blank">
                            <Button variant="outline" className="rounded-xl text-xs font-semibold gap-1.5">
                                <ExternalLink className="w-3.5 h-3.5" /> Public Directory
                            </Button>
                        </Link>
                        <Button
                            onClick={() => {
                                resetForm()
                                setShowCreateModal(true)
                            }}
                            className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl gap-2 shadow-sm text-xs"
                        >
                            <Plus className="w-4 h-4" /> Direct Register
                        </Button>
                    </div>
                </div>

                {/* Metrics */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                    <Card className="rounded-2xl border border-amber-200/80 shadow-xs bg-white">
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
                                    Pending Review
                                </p>
                                <p className="text-2xl font-black text-amber-600 mt-1">{counts.PENDING_REVIEW}</p>
                            </div>
                            <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center text-amber-600">
                                <Clock className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="rounded-2xl border border-blue-200/80 shadow-xs bg-white">
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
                                    Awaiting Payment
                                </p>
                                <p className="text-2xl font-black text-blue-600 mt-1">
                                    {counts.APPROVED_AWAITING_PAYMENT}
                                </p>
                            </div>
                            <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600">
                                <CreditCard className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="rounded-2xl border border-indigo-200/80 shadow-xs bg-white">
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
                                    Paid (Issue Licence)
                                </p>
                                <p className="text-2xl font-black text-indigo-700 mt-1">
                                    {counts.PAID_AWAITING_ALLOCATION}
                                </p>
                            </div>
                            <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600">
                                <FileCheck2 className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="rounded-2xl border border-emerald-200/80 shadow-xs bg-white">
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
                                    Licensed Sellers
                                </p>
                                <p className="text-2xl font-black text-emerald-700 mt-1">{counts.LICENSED}</p>
                            </div>
                            <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600">
                                <Award className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="rounded-2xl border border-gray-200/80 shadow-xs bg-white col-span-2 lg:col-span-1">
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
                                    Fees Collected
                                </p>
                                <p className="text-xl font-black text-gray-900 mt-1">
                                    ₦{totalFees.toLocaleString()}
                                </p>
                            </div>
                            <div className="w-10 h-10 bg-purple-50 rounded-xl flex items-center justify-center text-purple-600">
                                <DollarSign className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Stage Queue Tabs */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {(
                        [
                            { key: "ALL", label: `All (${counts.ALL})` },
                            { key: "PENDING_REVIEW", label: `1. Pending Review (${counts.PENDING_REVIEW})` },
                            {
                                key: "APPROVED_AWAITING_PAYMENT",
                                label: `2. Approved / Awaiting Payment (${counts.APPROVED_AWAITING_PAYMENT})`,
                            },
                            {
                                key: "PAID_AWAITING_ALLOCATION",
                                label: `3. Paid / Ready for Licence (${counts.PAID_AWAITING_ALLOCATION})`,
                            },
                            { key: "LICENSED", label: `4. Licensed Sellers (${counts.LICENSED})` },
                            { key: "REJECTED", label: `Disapproved (${counts.REJECTED})` },
                        ] as Array<{ key: StageFilter; label: string }>
                    ).map((tab) => (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setStageFilter(tab.key)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all border ${
                                stageFilter === tab.key
                                    ? "bg-purple-700 text-white border-purple-700 shadow-xs"
                                    : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Search & Category Filter */}
                <div className="bg-white p-3 rounded-2xl border border-gray-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="relative w-full sm:w-96">
                        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search business, owner, code, allocation, licence, stall..."
                            className="pl-9 h-9 text-xs rounded-xl"
                        />
                    </div>

                    <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="h-9 w-full sm:w-auto rounded-xl border border-gray-300 bg-white px-3 text-xs focus:ring-2 focus:ring-emerald-500 font-medium"
                    >
                        {VENDOR_CATEGORIES.map((c) => (
                            <option key={c.value} value={c.value}>
                                {c.label}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Vendors / Applications Grid */}
                {loading ? (
                    <div className="bg-white rounded-2xl p-12 text-center text-gray-400 text-xs">
                        Loading Camp Business applications...
                    </div>
                ) : filteredVendors.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center space-y-3">
                        <Store className="w-10 h-10 text-gray-300 mx-auto" />
                        <p className="text-sm font-semibold text-gray-700">
                            No business applications in this stage
                        </p>
                        <p className="text-xs text-gray-400 max-w-md mx-auto">
                            Share the public Camp Business application link with prospective sellers so they can apply, declare their goods, and sign the Islamic marketing undertaking.
                        </p>
                        <div className="flex items-center justify-center gap-2 pt-1">
                            <Button
                                onClick={copyPublicLink}
                                size="sm"
                                variant="outline"
                                className="rounded-xl text-xs font-bold"
                            >
                                <Copy className="w-3.5 h-3.5 mr-1.5" /> Copy Seller Application Link
                            </Button>
                            <Button
                                onClick={() => {
                                    resetForm()
                                    setShowCreateModal(true)
                                }}
                                size="sm"
                                className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs"
                            >
                                <Plus className="w-3.5 h-3.5 mr-1.5" /> Direct Register
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredVendors.map((v) => {
                            const status = normalizeStatus(v)
                            return (
                                <Card
                                    key={v.id}
                                    className="rounded-2xl border border-gray-200/90 shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col justify-between bg-white"
                                >
                                    <CardContent className="p-5 space-y-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                                                    <AdminStatusBadge status={status} />
                                                    <Badge className="bg-purple-100 text-purple-800 font-bold text-[10px]">
                                                        {v.category?.replace("_", " ")}
                                                    </Badge>
                                                </div>
                                                <h3 className="text-base font-black text-gray-900 leading-tight truncate">
                                                    {v.businessName}
                                                </h3>
                                                <p className="text-xs text-gray-500 font-medium mt-0.5">
                                                    Proprietor: {v.ownerName}
                                                </p>
                                            </div>
                                            <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 font-mono text-[11px] rounded-xl font-black border border-emerald-200 shrink-0">
                                                {v.stallNumber || v.allocationCode?.slice(-6) || "NEW"}
                                            </span>
                                        </div>

                                        {/* Goods to sell */}
                                        {(v.goodsToSell || v.description) && (
                                            <div className="text-xs text-gray-700 bg-gray-50 p-2.5 rounded-xl border border-gray-100">
                                                <span className="font-bold text-gray-500 text-[10px] uppercase block mb-0.5">
                                                    Goods / Items to Sell
                                                </span>
                                                <p className="line-clamp-3">{v.goodsToSell || v.description}</p>
                                            </div>
                                        )}

                                        {/* Undertaking & Codes */}
                                        <div className="space-y-1.5 text-xs text-gray-600 pt-1 border-t">
                                            {v.applicationCode && (
                                                <div className="flex items-center justify-between">
                                                    <span className="text-gray-400">App Code:</span>
                                                    <span className="font-mono font-bold text-gray-800">
                                                        {v.applicationCode}
                                                    </span>
                                                </div>
                                            )}
                                            {v.allocationCode && (
                                                <div className="flex items-center justify-between">
                                                    <span className="text-gray-400">Allocation Code:</span>
                                                    <span className="font-mono font-black text-emerald-700">
                                                        {v.allocationCode}
                                                    </span>
                                                </div>
                                            )}
                                            {v.licenceNumber && (
                                                <div className="flex items-center justify-between">
                                                    <span className="text-gray-400">Licence No:</span>
                                                    <span className="font-mono font-black text-indigo-700">
                                                        {v.licenceNumber}
                                                    </span>
                                                </div>
                                            )}
                                            <div className="flex items-center justify-between">
                                                <span className="text-gray-400">Phone:</span>
                                                <span className="font-semibold text-gray-800">{v.phoneNumber}</span>
                                            </div>
                                            <div className="flex items-center justify-between">
                                                <span className="text-gray-400">Space Fee:</span>
                                                <span className="font-bold text-gray-900">
                                                    ₦{parseFloat(v.feePaid && Number(v.feePaid) > 0 ? v.feePaid : v.feeAmount || "0").toLocaleString()}
                                                    <Badge
                                                        className={`ml-1.5 text-[9px] ${
                                                            v.paymentStatus === "PAID" || v.paymentStatus === "WAIVED"
                                                                ? "bg-emerald-100 text-emerald-800"
                                                                : "bg-amber-100 text-amber-800"
                                                        }`}
                                                    >
                                                        {v.paymentStatus}
                                                    </Badge>
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between">
                                                <span className="text-gray-400">Islamic Undertaking:</span>
                                                <span className="font-semibold text-emerald-700">
                                                    {v.acceptedTerms && v.acceptedIslamicEtiquette
                                                        ? `Signed (${v.undertakingSignatory || v.ownerName})`
                                                        : "Legacy / Desk"}
                                                </span>
                                            </div>
                                        </div>

                                        {status === "REJECTED" && v.rejectionReason && (
                                            <div className="bg-red-50 border border-red-200 rounded-xl p-2.5 text-xs text-red-800">
                                                <strong className="block text-[10px] uppercase">Rejection Reason:</strong>
                                                {v.rejectionReason}
                                            </div>
                                        )}

                                        {/* Stage-Specific Officer Actions */}
                                        <div className="pt-2 space-y-2">
                                            {status === "PENDING_REVIEW" && (
                                                <div className="grid grid-cols-2 gap-2">
                                                    <Button
                                                        size="sm"
                                                        onClick={() => openReviewModal(v, "APPROVE")}
                                                        className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold h-8"
                                                    >
                                                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Approve
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => openReviewModal(v, "REJECT")}
                                                        className="border-red-200 text-red-700 hover:bg-red-50 rounded-xl text-xs font-bold h-8"
                                                    >
                                                        <XCircle className="w-3.5 h-3.5 mr-1" /> Disapprove
                                                    </Button>
                                                </div>
                                            )}

                                            {status === "APPROVED_AWAITING_PAYMENT" && (
                                                <Button
                                                    size="sm"
                                                    onClick={() => openManualPaymentModal(v)}
                                                    className="w-full bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold h-8"
                                                >
                                                    <CreditCard className="w-3.5 h-3.5 mr-1.5" /> Confirm Desk Payment
                                                </Button>
                                            )}

                                            {status === "PAID_AWAITING_ALLOCATION" && (
                                                <Button
                                                    size="sm"
                                                    onClick={() => openLicenceModal(v)}
                                                    className="w-full bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-black h-9 shadow-xs"
                                                >
                                                    <Award className="w-4 h-4 mr-1.5" /> Allocate Stall &amp; Issue Licence
                                                </Button>
                                            )}

                                            {status === "LICENSED" && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    asChild
                                                    className="w-full border-emerald-200 text-emerald-800 hover:bg-emerald-50 rounded-xl text-xs font-bold h-8"
                                                >
                                                    <Link
                                                        href={`/programmes/${id}/vendors/licence/${v.id}`}
                                                        target="_blank"
                                                    >
                                                        <Printer className="w-3.5 h-3.5 mr-1.5" /> View / Print Seller Licence
                                                    </Link>
                                                </Button>
                                            )}

                                            {status === "REJECTED" && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => openReviewModal(v, "APPROVE")}
                                                    className="w-full border-emerald-200 text-emerald-700 hover:bg-emerald-50 rounded-xl text-xs font-bold h-8"
                                                >
                                                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Reconsider &amp; Approve
                                                </Button>
                                            )}
                                        </div>
                                    </CardContent>

                                    <div className="p-3 bg-gray-50/80 border-t flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5">
                                            <a
                                                href={`https://wa.me/${v.whatsappNumber?.replace(/\+/g, "") || v.phoneNumber}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-green-100 text-green-700 hover:bg-green-200 transition-colors"
                                                title="WhatsApp"
                                            >
                                                <MessageSquare className="w-4 h-4" />
                                            </a>
                                            <a
                                                href={`tel:${v.phoneNumber}`}
                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-100 text-blue-700 hover:bg-blue-200 transition-colors"
                                                title="Call"
                                            >
                                                <Phone className="w-4 h-4" />
                                            </a>
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => openEdit(v)}
                                                className="h-8 px-2 text-xs font-semibold text-gray-600 hover:text-gray-900"
                                            >
                                                <Edit className="w-3.5 h-3.5 mr-1" /> Edit
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => handleDeleteVendor(v.id, v.businessName)}
                                                className="h-8 px-2 text-xs font-semibold text-red-500 hover:text-red-700"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </Button>
                                        </div>
                                    </div>
                                </Card>
                            )
                        })}
                    </div>
                )}
            </div>

            {/* APPROVE / DISAPPROVE REVIEW MODAL */}
            {reviewModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
                    <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-5 shadow-2xl border border-gray-100 my-8">
                        <div className="flex items-center justify-between border-b pb-3">
                            <div>
                                <h3 className="font-black text-gray-900 text-base">
                                    {reviewModal.decision === "APPROVE"
                                        ? "Approve Application & Generate Allocation Code"
                                        : "Disapprove Space Application"}
                                </h3>
                                <p className="text-xs text-gray-500">{reviewModal.vendor.businessName}</p>
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setReviewModal(null)}
                                className="rounded-full h-8 w-8 p-0"
                            >
                                ✕
                            </Button>
                        </div>

                        <form onSubmit={handleReviewSubmit} className="space-y-4">
                            {reviewModal.decision === "APPROVE" ? (
                                <>
                                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900">
                                        Approving this application will automatically generate a unique{" "}
                                        <strong>Allocation Code</strong> and unlock payment for the applicant (or move directly to Licence Issuance if fee is ₦0).
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-gray-700">
                                            Approved Space / Stall Fee (₦) *
                                        </Label>
                                        <Input
                                            type="number"
                                            min="0"
                                            required
                                            value={reviewFeeAmount}
                                            onChange={(e) => setReviewFeeAmount(e.target.value)}
                                            placeholder="e.g. 5000 (enter 0 if waived)"
                                            className="h-9 text-xs rounded-xl"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-gray-700">
                                            Tentative Stall / Space Number (Optional)
                                        </Label>
                                        <Input
                                            value={reviewStallNumber}
                                            onChange={(e) => setReviewStallNumber(e.target.value)}
                                            placeholder="e.g. STALL-A05"
                                            className="h-9 text-xs rounded-xl font-mono"
                                        />
                                    </div>
                                </>
                            ) : (
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-red-700">
                                        Reason for Rejection (Shown to Applicant) *
                                    </Label>
                                    <Textarea
                                        required
                                        value={rejectionReason}
                                        onChange={(e) => setRejectionReason(e.target.value)}
                                        placeholder="State clearly why this application is disapproved (e.g., prohibited goods, duplicate stall request, incomplete item list)..."
                                        rows={3}
                                        className="text-xs rounded-xl"
                                    />
                                </div>
                            )}

                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-gray-700">
                                    Officer Review Notes (Optional)
                                </Label>
                                <Textarea
                                    value={reviewNotes}
                                    onChange={(e) => setReviewNotes(e.target.value)}
                                    placeholder="Internal Business Officer remarks..."
                                    rows={2}
                                    className="text-xs rounded-xl"
                                />
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-2 border-t">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setReviewModal(null)}
                                    className="rounded-xl text-xs h-9 font-semibold"
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className={`rounded-xl text-xs font-bold h-9 text-white ${
                                        reviewModal.decision === "APPROVE"
                                            ? "bg-emerald-700 hover:bg-emerald-800"
                                            : "bg-red-600 hover:bg-red-700"
                                    }`}
                                >
                                    {isSubmitting
                                        ? "Processing..."
                                        : reviewModal.decision === "APPROVE"
                                        ? "Approve & Generate Code"
                                        : "Confirm Disapproval"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MANUAL / DESK PAYMENT CONFIRMATION MODAL */}
            {paymentModalVendor && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
                    <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-5 shadow-2xl border border-gray-100 my-8">
                        <div className="flex items-center justify-between border-b pb-3">
                            <div>
                                <h3 className="font-black text-gray-900 text-base">
                                    Confirm Desk / Bank Payment
                                </h3>
                                <p className="text-xs text-gray-500">
                                    {paymentModalVendor.businessName} • {paymentModalVendor.allocationCode}
                                </p>
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setPaymentModalVendor(null)}
                                className="rounded-full h-8 w-8 p-0"
                            >
                                ✕
                            </Button>
                        </div>

                        <form onSubmit={handleConfirmManualPayment} className="space-y-4">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-gray-700">Amount Paid (₦) *</Label>
                                <Input
                                    type="number"
                                    min="0"
                                    required
                                    value={manualFeePaid}
                                    onChange={(e) => setManualFeePaid(e.target.value)}
                                    className="h-9 text-xs rounded-xl"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-gray-700">
                                    Receipt / Transfer Reference
                                </Label>
                                <Input
                                    value={manualPayRef}
                                    onChange={(e) => setManualPayRef(e.target.value)}
                                    placeholder="e.g. POS-10293 or Cash Receipt #14"
                                    className="h-9 text-xs rounded-xl font-mono"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-gray-700">Notes (Optional)</Label>
                                <Input
                                    value={manualPayNotes}
                                    onChange={(e) => setManualPayNotes(e.target.value)}
                                    placeholder="Confirmed by Finance / Business Desk"
                                    className="h-9 text-xs rounded-xl"
                                />
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-2 border-t">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setPaymentModalVendor(null)}
                                    className="rounded-xl text-xs h-9 font-semibold"
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold h-9"
                                >
                                    {isSubmitting ? "Confirming..." : "Confirm Payment & Move to Next Stage"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ISSUE SELLER LICENCE MODAL */}
            {licenceModalVendor && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
                    <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-5 shadow-2xl border border-gray-100 my-8">
                        <div className="flex items-center justify-between border-b pb-3">
                            <div>
                                <h3 className="font-black text-gray-900 text-base">
                                    Allocate Space &amp; Issue Seller Licence
                                </h3>
                                <p className="text-xs text-gray-500">
                                    {licenceModalVendor.businessName} • {licenceModalVendor.allocationCode}
                                </p>
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setLicenceModalVendor(null)}
                                className="rounded-full h-8 w-8 p-0"
                            >
                                ✕
                            </Button>
                        </div>

                        <form onSubmit={handleIssueLicence} className="space-y-4">
                            <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 text-xs text-indigo-900">
                                Issuing the Licence generates an official{" "}
                                <strong>Authorised Camp Seller Licence Number</strong>, makes the printable Licence available to the seller, and publishes their business in the Camp Business Directory.
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-gray-700">
                                    Final Allocated Stall / Space Number *
                                </Label>
                                <Input
                                    required
                                    value={licenceStallNumber}
                                    onChange={(e) => setLicenceStallNumber(e.target.value)}
                                    placeholder="e.g. STALL-A12 or PAVILION-B03"
                                    className="h-9 text-xs rounded-xl font-mono"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-gray-700">
                                    Allocation / Licence Notes (Optional)
                                </Label>
                                <Textarea
                                    value={licenceNotes}
                                    onChange={(e) => setLicenceNotes(e.target.value)}
                                    placeholder="Any final allocation instructions..."
                                    rows={2}
                                    className="text-xs rounded-xl"
                                />
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-2 border-t">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setLicenceModalVendor(null)}
                                    className="rounded-xl text-xs h-9 font-semibold"
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black h-9"
                                >
                                    {isSubmitting ? "Issuing..." : "Issue Official Seller Licence"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* DIRECT CREATE / EDIT MODAL */}
            {(showCreateModal || editingVendor) && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
                    <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl border border-gray-100 my-8">
                        <div className="flex items-center justify-between border-b pb-3">
                            <div className="flex items-center gap-2">
                                <div className="p-2 bg-purple-100 text-purple-700 rounded-xl">
                                    <Store className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-gray-900 text-base">
                                        {editingVendor ? "Edit Camp Business" : "Direct Register Camp Business"}
                                    </h3>
                                    <p className="text-xs text-gray-500">Camp Business &amp; Commercial Desk</p>
                                </div>
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                    setShowCreateModal(false)
                                    setEditingVendor(null)
                                }}
                                className="rounded-full h-8 w-8 p-0"
                            >
                                ✕
                            </Button>
                        </div>

                        <form
                            onSubmit={editingVendor ? handleUpdateVendor : handleCreateVendor}
                            className="space-y-4"
                        >
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1 sm:col-span-2">
                                    <Label className="text-xs font-bold text-gray-700">
                                        Business / Brand Name *
                                    </Label>
                                    <Input
                                        required
                                        value={businessName}
                                        onChange={(e) => setBusinessName(e.target.value)}
                                        placeholder="e.g. Al-Bayan Islamic Bookshop & Attire"
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">
                                        Proprietor / Owner Name *
                                    </Label>
                                    <Input
                                        required
                                        value={ownerName}
                                        onChange={(e) => setOwnerName(e.target.value)}
                                        placeholder="e.g. Bro. Rasheed Adeleke"
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">Category *</Label>
                                    <select
                                        value={category}
                                        onChange={(e) => setCategory(e.target.value)}
                                        className="w-full h-9 rounded-xl border border-gray-300 bg-white px-3 text-xs focus:ring-2 focus:ring-purple-500 font-medium"
                                    >
                                        {VENDOR_CATEGORIES.filter((c) => c.value !== "ALL").map((c) => (
                                            <option key={c.value} value={c.value}>
                                                {c.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">Phone Number *</Label>
                                    <Input
                                        required
                                        value={phoneNumber}
                                        onChange={(e) => setPhoneNumber(e.target.value)}
                                        placeholder="08012345678"
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">WhatsApp Number</Label>
                                    <Input
                                        value={whatsappNumber}
                                        onChange={(e) => setWhatsappNumber(e.target.value)}
                                        placeholder="08012345678"
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>

                                <div className="space-y-1 sm:col-span-2">
                                    <Label className="text-xs font-bold text-gray-700">Email Address</Label>
                                    <Input
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="seller@example.com"
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">
                                        Assigned Stall / Space Number
                                    </Label>
                                    <Input
                                        value={stallNumber}
                                        onChange={(e) => setStallNumber(e.target.value)}
                                        placeholder="e.g. STALL-A14"
                                        className="h-9 text-xs rounded-xl font-mono"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">Stall Fee Paid (₦)</Label>
                                    <Input
                                        type="number"
                                        value={feePaid}
                                        onChange={(e) => setFeePaid(e.target.value)}
                                        placeholder="e.g. 5000"
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>

                                <div className="space-y-1 sm:col-span-2">
                                    <Label className="text-xs font-bold text-gray-700">
                                        Type of Goods / Items to be Sold
                                    </Label>
                                    <Textarea
                                        value={goodsToSell}
                                        onChange={(e) => setGoodsToSell(e.target.value)}
                                        placeholder="Qurans, Tafseer books, jilbaabs, miswak, organic honey..."
                                        rows={2}
                                        className="text-xs rounded-xl"
                                    />
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-3 pt-3 border-t">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => {
                                        setShowCreateModal(false)
                                        setEditingVendor(null)
                                    }}
                                    className="rounded-xl text-xs h-9 font-semibold"
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="bg-purple-700 hover:bg-purple-800 text-white rounded-xl text-xs font-bold h-9"
                                >
                                    {isSubmitting
                                        ? "Saving..."
                                        : editingVendor
                                        ? "Update Business"
                                        : "Register & Licence Business"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </DashboardLayout>
    )
}

function AdminStatusBadge({ status }: { status: StageFilter }) {
    switch (status) {
        case "PENDING_REVIEW":
            return <Badge className="bg-amber-100 text-amber-800 font-bold text-[10px]">Pending Review</Badge>
        case "APPROVED_AWAITING_PAYMENT":
            return <Badge className="bg-blue-100 text-blue-800 font-bold text-[10px]">Approved — Awaiting Pay</Badge>
        case "PAID_AWAITING_ALLOCATION":
            return <Badge className="bg-indigo-100 text-indigo-800 font-bold text-[10px]">Paid — Ready for Licence</Badge>
        case "LICENSED":
            return <Badge className="bg-emerald-100 text-emerald-800 font-bold text-[10px]">Licensed Seller</Badge>
        case "REJECTED":
            return <Badge className="bg-red-100 text-red-800 font-bold text-[10px]">Disapproved</Badge>
        default:
            return <Badge variant="outline" className="text-[10px]">{status}</Badge>
    }
}
