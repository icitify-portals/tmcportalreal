"use client"

import { useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
    DoorOpen,
    ShieldCheck,
    UserCheck,
    Clock,
    CheckCircle2,
    XCircle,
    Search,
    Printer,
    MapPin,
    FileText,
    Send,
    Building2,
    AlertTriangle,
    ArrowRight,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
    submitDelegateExitRequest,
    lookupDelegateExitRequests,
} from "@/lib/actions/programme-camp-ops"

interface CampExitPortalProps {
    programme: {
        id: string
        title: string
        venue?: string | null
    }
    initialRequests: any[]
    registrationProfile: {
        id: string
        name: string
        email: string
        phone: string | null
        state: string | null
        lga: string | null
        branch: string | null
    } | null
    defaultUser: {
        name?: string | null
        email?: string | null
    } | null
}

const EXIT_REASONS = [
    "Medical Attention / Pharmacy",
    "Official Assignment",
    "Urgent Family Matter",
    "ATM / Bank / Logistics",
    "Camp Procurement / Market",
    "Early Departure / Final Exit",
    "Emergency Recall",
    "Other",
]

function formatDateTime(val?: string | Date | null) {
    if (!val) return "—"
    const d = new Date(val)
    if (Number.isNaN(d.getTime())) return "—"
    return d.toLocaleString([], {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    })
}

function getStatusBadge(status: string) {
    switch (status) {
        case "PENDING_WAKIL":
            return <Badge className="bg-amber-100 text-amber-800 border-amber-200 font-bold text-[11px]">Awaiting LG Wakil Approval</Badge>
        case "WAKIL_APPROVED":
            return <Badge className="bg-blue-100 text-blue-800 border-blue-200 font-bold text-[11px]">Wakil Approved — Pending Security Permit</Badge>
        case "ACTIVE":
            return <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 font-bold text-[11px]">Exit Permit Issued (Outside Camp)</Badge>
        case "EXITED_FINAL":
            return <Badge className="bg-indigo-100 text-indigo-800 border-indigo-200 font-bold text-[11px]">Final Exit Permit Issued</Badge>
        case "RETURNED":
            return <Badge className="bg-teal-100 text-teal-800 border-teal-200 font-bold text-[11px]">Returned to Camp (On Time)</Badge>
        case "RETURNED_LATE":
            return <Badge className="bg-orange-100 text-orange-800 border-orange-200 font-bold text-[11px]">Returned to Camp (Late)</Badge>
        case "WAKIL_REJECTED":
            return <Badge className="bg-red-100 text-red-800 border-red-200 font-bold text-[11px]">Declined by LG Wakil</Badge>
        case "SECURITY_REJECTED":
            return <Badge className="bg-red-100 text-red-800 border-red-200 font-bold text-[11px]">Declined by Security Unit</Badge>
        case "CANCELLED":
            return <Badge className="bg-gray-100 text-gray-600 border-gray-200 font-bold text-[11px]">Cancelled</Badge>
        default:
            return <Badge className="bg-gray-100 text-gray-700 font-bold text-[11px]">{status}</Badge>
    }
}

export function CampExitPortal({
    programme,
    initialRequests,
    registrationProfile,
    defaultUser,
}: CampExitPortalProps) {
    const [activeTab, setActiveTab] = useState<"REQUEST" | "TRACK">("REQUEST")
    const [requests, setRequests] = useState<any[]>(initialRequests || [])
    const [lookupQuery, setLookupQuery] = useState("")
    const [isSearching, setIsSearching] = useState(false)

    // Form state
    const [delegateName, setDelegateName] = useState(
        registrationProfile?.name || defaultUser?.name || ""
    )
    const [phoneNumber, setPhoneNumber] = useState(registrationProfile?.phone || "")
    const [delegateEmail, setDelegateEmail] = useState(
        registrationProfile?.email || defaultUser?.email || ""
    )
    const [stateName, setStateName] = useState(registrationProfile?.state || "")
    const [localGovernment, setLocalGovernment] = useState(registrationProfile?.lga || "")
    const [branch, setBranch] = useState(registrationProfile?.branch || "")
    const [exitType, setExitType] = useState<"TEMPORARY" | "FINAL_EXIT">("TEMPORARY")
    const [reason, setReason] = useState(EXIT_REASONS[0])
    const [destination, setDestination] = useState("")
    const [expectedHours, setExpectedHours] = useState("2")
    const [notes, setNotes] = useState("")
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [lastSubmittedCode, setLastSubmittedCode] = useState<string | null>(null)

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!delegateName.trim() || !phoneNumber.trim() || !localGovernment.trim() || !destination.trim()) {
            toast.error("Please fill in your name, phone number, Local Government, and destination.")
            return
        }

        setIsSubmitting(true)
        let expectedReturnIso: string | undefined = undefined
        if (exitType === "TEMPORARY") {
            const ret = new Date()
            ret.setHours(ret.getHours() + parseFloat(expectedHours || "2"))
            expectedReturnIso = ret.toISOString()
        }

        const res = await submitDelegateExitRequest({
            programmeId: programme.id,
            registrationId: registrationProfile?.id,
            delegateName,
            phoneNumber,
            delegateEmail,
            state: stateName,
            localGovernment,
            branch,
            exitType,
            reason,
            destination,
            expectedReturnTime: expectedReturnIso,
            notes,
        })

        if (res.success && res.requestCode) {
            toast.success(`Exit request ${res.requestCode} submitted to your Local Government Wakil!`)
            setLastSubmittedCode(res.requestCode)
            setDestination("")
            setNotes("")
            // Refresh tracker with the newly submitted request
            const refreshed = await lookupDelegateExitRequests(programme.id, res.requestCode)
            if (refreshed.success) {
                setRequests((prev) => {
                    const existingIds = new Set(refreshed.data.map((r: any) => r.id))
                    return [...refreshed.data, ...prev.filter((r: any) => !existingIds.has(r.id))]
                })
            }
            setActiveTab("TRACK")
        } else {
            toast.error(res.error || "Could not submit camp exit request")
        }
        setIsSubmitting(false)
    }

    const handleSearch = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!lookupQuery.trim()) {
            toast.error("Enter your Request Code, Permit #, Phone Number, or Email to search")
            return
        }
        setIsSearching(true)
        const res = await lookupDelegateExitRequests(programme.id, lookupQuery)
        if (res.success) {
            setRequests(res.data)
            if (res.data.length === 0) {
                toast.info("No exit requests found matching that query.")
            }
        } else {
            toast.error(res.error || "Search failed")
        }
        setIsSearching(false)
    }

    return (
        <div className="space-y-6">
            {/* Hero Banner */}
            <div className="rounded-3xl bg-gradient-to-br from-emerald-950 via-teal-900 to-slate-900 p-6 md:p-8 text-white shadow-xl">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-2 max-w-2xl">
                        <Badge className="bg-emerald-500/20 text-emerald-200 border-emerald-400/30 font-bold text-xs">
                            Camp Exit & Security Protocol
                        </Badge>
                        <h1 className="text-2xl md:text-3xl font-black tracking-tight">
                            Delegate Camp Exit Request & Permit Portal
                        </h1>
                        <p className="text-xs sm:text-sm text-emerald-100/80">
                            {programme.title} {programme.venue ? `• ${programme.venue}` : ""}
                        </p>
                    </div>
                </div>

                {/* 3-Step Workflow Explainer */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-6">
                    <div className="rounded-2xl bg-white/10 border border-white/10 p-3.5 flex items-start gap-3">
                        <div className="w-8 h-8 rounded-xl bg-emerald-500/25 text-emerald-200 flex items-center justify-center font-black text-sm shrink-0">
                            1
                        </div>
                        <div>
                            <p className="text-xs font-black text-white">Delegate Initiates Request</p>
                            <p className="text-[11px] text-emerald-100/75 mt-0.5">
                                Submit your Local Government, exit reason, destination, and return duration.
                            </p>
                        </div>
                    </div>
                    <div className="rounded-2xl bg-white/10 border border-white/10 p-3.5 flex items-start gap-3">
                        <div className="w-8 h-8 rounded-xl bg-amber-500/25 text-amber-200 flex items-center justify-center font-black text-sm shrink-0">
                            2
                        </div>
                        <div>
                            <p className="text-xs font-black text-white">LG Wakil Reviews & Approves</p>
                            <p className="text-[11px] text-emerald-100/75 mt-0.5">
                                Your Local Government Wakil verifies and approves your request, forwarding it to Security.
                            </p>
                        </div>
                    </div>
                    <div className="rounded-2xl bg-white/10 border border-white/10 p-3.5 flex items-start gap-3">
                        <div className="w-8 h-8 rounded-xl bg-blue-500/25 text-blue-200 flex items-center justify-center font-black text-sm shrink-0">
                            3
                        </div>
                        <div>
                            <p className="text-xs font-black text-white">Security Unit Issues Exit Permit</p>
                            <p className="text-[11px] text-emerald-100/75 mt-0.5">
                                Security generates your official Exit Permit for gate clearance, records & daily reports.
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-gray-200 shadow-2xs w-fit">
                <Button
                    type="button"
                    size="sm"
                    variant={activeTab === "REQUEST" ? "default" : "ghost"}
                    onClick={() => setActiveTab("REQUEST")}
                    className={`rounded-xl text-xs font-bold gap-1.5 ${activeTab === "REQUEST" ? "bg-emerald-700 hover:bg-emerald-800 text-white" : "text-gray-600"}`}
                >
                    <Send className="w-3.5 h-3.5" /> Initiate Exit Request
                </Button>
                <Button
                    type="button"
                    size="sm"
                    variant={activeTab === "TRACK" ? "default" : "ghost"}
                    onClick={() => setActiveTab("TRACK")}
                    className={`rounded-xl text-xs font-bold gap-1.5 ${activeTab === "TRACK" ? "bg-emerald-700 hover:bg-emerald-800 text-white" : "text-gray-600"}`}
                >
                    <FileText className="w-3.5 h-3.5" /> Track Request & Permits ({requests.length})
                </Button>
            </div>

            {/* TAB 1: INITIATE REQUEST */}
            {activeTab === "REQUEST" && (
                <Card className="rounded-3xl border border-gray-200 bg-white shadow-xs">
                    <CardContent className="p-6 md:p-8 space-y-6">
                        <div className="border-b pb-4">
                            <h2 className="text-lg font-black text-gray-900">Camp Exit Request Form</h2>
                            <p className="text-xs text-gray-500 mt-0.5">
                                Complete this form to request permission to leave the camp site. Your Local Government Wakil will review before Security issues your Exit Permit.
                            </p>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-5">
                            {/* Exit Type Selector */}
                            <div className="space-y-2">
                                <Label className="text-xs font-bold text-gray-700">Exit Type *</Label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setExitType("TEMPORARY")}
                                        className={`p-3.5 rounded-2xl border text-left transition-all ${
                                            exitType === "TEMPORARY"
                                                ? "border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/20"
                                                : "border-gray-200 hover:border-gray-300 bg-white"
                                        }`}
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-black text-gray-900">Temporary Exit (Returning)</span>
                                            <Clock className="w-4 h-4 text-emerald-700" />
                                        </div>
                                        <p className="text-[11px] text-gray-500 mt-1">
                                            Leaving camp briefly for medical, errand, or official duty and returning.
                                        </p>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setExitType("FINAL_EXIT")}
                                        className={`p-3.5 rounded-2xl border text-left transition-all ${
                                            exitType === "FINAL_EXIT"
                                                ? "border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-500/20"
                                                : "border-gray-200 hover:border-gray-300 bg-white"
                                        }`}
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-black text-gray-900">Final Camp Exit (Early Departure)</span>
                                            <DoorOpen className="w-4 h-4 text-indigo-700" />
                                        </div>
                                        <p className="text-[11px] text-gray-500 mt-1">
                                            Leaving the camp permanently before the official closing ceremony.
                                        </p>
                                    </button>
                                </div>
                            </div>

                            {/* Delegate Details */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-gray-700">Delegate Full Name *</Label>
                                    <Input
                                        required
                                        value={delegateName}
                                        onChange={(e) => setDelegateName(e.target.value)}
                                        placeholder="e.g. Brother Abdullahi Musa"
                                        className="h-10 text-xs rounded-xl"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-gray-700">Phone Number *</Label>
                                    <Input
                                        required
                                        value={phoneNumber}
                                        onChange={(e) => setPhoneNumber(e.target.value)}
                                        placeholder="08012345678"
                                        className="h-10 text-xs rounded-xl"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-gray-700">Email Address</Label>
                                    <Input
                                        type="email"
                                        value={delegateEmail}
                                        onChange={(e) => setDelegateEmail(e.target.value)}
                                        placeholder="delegate@example.com"
                                        className="h-10 text-xs rounded-xl"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-gray-700">State</Label>
                                    <Input
                                        value={stateName}
                                        onChange={(e) => setStateName(e.target.value)}
                                        placeholder="e.g. Lagos State"
                                        className="h-10 text-xs rounded-xl"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-gray-700">
                                        Local Government (for Wakil Approval) *
                                    </Label>
                                    <Input
                                        required
                                        value={localGovernment}
                                        onChange={(e) => setLocalGovernment(e.target.value)}
                                        placeholder="e.g. Alimosho, Ikeja, Ibadan North..."
                                        className="h-10 text-xs rounded-xl border-emerald-300 focus-visible:ring-emerald-500"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-gray-700">Branch (Optional)</Label>
                                    <Input
                                        value={branch}
                                        onChange={(e) => setBranch(e.target.value)}
                                        placeholder="e.g. Egbeda Branch"
                                        className="h-10 text-xs rounded-xl"
                                    />
                                </div>
                            </div>

                            {/* Movement Details */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t">
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-gray-700">Reason for Leaving Camp *</Label>
                                    <select
                                        value={reason}
                                        onChange={(e) => setReason(e.target.value)}
                                        className="w-full h-10 rounded-xl border border-gray-300 bg-white px-3 text-xs focus:ring-2 focus:ring-emerald-500"
                                    >
                                        {EXIT_REASONS.map((r) => (
                                            <option key={r} value={r}>{r}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-gray-700">Destination *</Label>
                                    <Input
                                        required
                                        value={destination}
                                        onChange={(e) => setDestination(e.target.value)}
                                        placeholder="e.g. General Hospital / Town / Home Address"
                                        className="h-10 text-xs rounded-xl"
                                    />
                                </div>

                                {exitType === "TEMPORARY" && (
                                    <div className="space-y-1.5 sm:col-span-2">
                                        <Label className="text-xs font-bold text-gray-700">Expected Return Duration *</Label>
                                        <select
                                            value={expectedHours}
                                            onChange={(e) => setExpectedHours(e.target.value)}
                                            className="w-full h-10 rounded-xl border border-gray-300 bg-white px-3 text-xs focus:ring-2 focus:ring-emerald-500"
                                        >
                                            <option value="1">1 Hour</option>
                                            <option value="2">2 Hours</option>
                                            <option value="3">3 Hours</option>
                                            <option value="4">4 Hours</option>
                                            <option value="6">6 Hours</option>
                                            <option value="12">12 Hours (Half Day)</option>
                                            <option value="24">24 Hours (Full Day)</option>
                                        </select>
                                    </div>
                                )}

                                <div className="space-y-1.5 sm:col-span-2">
                                    <Label className="text-xs font-bold text-gray-700">Additional Details / Justification</Label>
                                    <Textarea
                                        value={notes}
                                        onChange={(e) => setNotes(e.target.value)}
                                        placeholder="Provide any relevant context for your Local Government Wakil and the Security Unit..."
                                        rows={3}
                                        className="text-xs rounded-xl"
                                    />
                                </div>
                            </div>

                            <div className="flex items-center justify-end pt-3 border-t">
                                <Button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl h-10 px-6 text-xs gap-2"
                                >
                                    <Send className="w-3.5 h-3.5" />
                                    {isSubmitting ? "Submitting Request..." : "Submit Exit Request to LG Wakil"}
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>
            )}

            {/* TAB 2: TRACK REQUESTS & PERMITS */}
            {activeTab === "TRACK" && (
                <div className="space-y-4">
                    {lastSubmittedCode && (
                        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-3">
                                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                                <div className="text-xs">
                                    <p className="font-black text-emerald-950">
                                        Exit Request Submitted — Reference: <span className="font-mono">{lastSubmittedCode}</span>
                                    </p>
                                    <p className="text-emerald-800 mt-0.5">
                                        Your request has been routed to your Local Government Wakil for approval. Once approved, proceed to the Security Unit for your Exit Permit.
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Search Bar */}
                    <Card className="rounded-2xl border border-gray-200 bg-white shadow-2xs">
                        <CardContent className="p-4">
                            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2">
                                <div className="relative flex-1">
                                    <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <Input
                                        value={lookupQuery}
                                        onChange={(e) => setLookupQuery(e.target.value)}
                                        placeholder="Search by Request Code (EXIT-...), Permit # (EP-...), Phone Number, or Email..."
                                        className="pl-9 h-10 text-xs rounded-xl"
                                    />
                                </div>
                                <Button
                                    type="submit"
                                    disabled={isSearching}
                                    className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl h-10 px-5"
                                >
                                    {isSearching ? "Searching..." : "Track Request"}
                                </Button>
                            </form>
                        </CardContent>
                    </Card>

                    {/* Results List */}
                    {requests.length === 0 ? (
                        <Card className="rounded-3xl border border-dashed border-gray-300 bg-white">
                            <CardContent className="p-10 text-center space-y-3">
                                <DoorOpen className="w-10 h-10 text-gray-300 mx-auto" />
                                <p className="text-sm font-bold text-gray-700">No Exit Requests Found</p>
                                <p className="text-xs text-gray-500 max-w-sm mx-auto">
                                    Submit a new exit request or search using your Request Code, Permit Number, or Phone Number.
                                </p>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => setActiveTab("REQUEST")}
                                    className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold"
                                >
                                    Initiate Exit Request
                                </Button>
                            </CardContent>
                        </Card>
                    ) : (
                        <div className="space-y-4">
                            {requests.map((req) => {
                                const hasPermit = Boolean(req.permitNumber) || ["ACTIVE", "EXITED_FINAL", "RETURNED", "RETURNED_LATE"].includes(req.status)
                                const wakilDone = Boolean(req.wakilApprovedAt) || ["WAKIL_APPROVED", "ACTIVE", "EXITED_FINAL", "RETURNED", "RETURNED_LATE"].includes(req.status)
                                const isRejected = req.status === "WAKIL_REJECTED" || req.status === "SECURITY_REJECTED" || req.status === "CANCELLED"

                                return (
                                    <Card key={req.id} className="rounded-3xl border border-gray-200 bg-white shadow-xs overflow-hidden">
                                        <CardContent className="p-5 md:p-6 space-y-4">
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3">
                                                <div>
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="font-mono text-xs font-black px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-800">
                                                            {req.requestCode || req.passNumber}
                                                        </span>
                                                        {req.permitNumber && (
                                                            <span className="font-mono text-xs font-black px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-900">
                                                                Permit: {req.permitNumber}
                                                            </span>
                                                        )}
                                                        <Badge variant="outline" className="text-[10px] font-bold">
                                                            {req.exitType === "FINAL_EXIT" ? "Final Exit" : "Temporary Exit"}
                                                        </Badge>
                                                    </div>
                                                    <h3 className="font-black text-gray-900 text-base mt-1.5">{req.delegateName}</h3>
                                                    <p className="text-xs text-gray-500 flex items-center gap-2 flex-wrap mt-0.5">
                                                        <span className="inline-flex items-center gap-1">
                                                            <Building2 className="w-3.5 h-3.5 text-gray-400" />
                                                            {req.localGovernment || "Unspecified LGA"}{req.state ? `, ${req.state}` : ""}
                                                        </span>
                                                        <span>•</span>
                                                        <span className="inline-flex items-center gap-1">
                                                            <MapPin className="w-3.5 h-3.5 text-gray-400" />
                                                            {req.destination}
                                                        </span>
                                                    </p>
                                                </div>
                                                <div className="flex flex-col items-start sm:items-end gap-2">
                                                    {getStatusBadge(req.status)}
                                                    {hasPermit && (
                                                        <Link href={`/programmes/${programme.id}/gate-pass/permit/${req.id}`}>
                                                            <Button size="sm" className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold gap-1.5 h-8">
                                                                <Printer className="w-3.5 h-3.5" /> View / Print Exit Permit
                                                            </Button>
                                                        </Link>
                                                    )}
                                                </div>
                                            </div>

                                            {/* 3-Step Visual Progress */}
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                                                <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/80">
                                                    <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                                                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                                        1. Request Initiated
                                                    </div>
                                                    <p className="text-[11px] text-gray-600 mt-1">{formatDateTime(req.createdAt)}</p>
                                                    <p className="text-[11px] text-gray-500 mt-0.5 truncate">Reason: {req.reason}</p>
                                                </div>

                                                <div className={`p-3 rounded-2xl border ${
                                                    req.status === "WAKIL_REJECTED"
                                                        ? "bg-red-50/70 border-red-200"
                                                        : wakilDone
                                                            ? "bg-emerald-50/70 border-emerald-200/80"
                                                            : "bg-amber-50/60 border-amber-200"
                                                }`}>
                                                    <div className="flex items-center gap-1.5 font-bold text-gray-900">
                                                        {req.status === "WAKIL_REJECTED" ? (
                                                            <XCircle className="w-4 h-4 text-red-600" />
                                                        ) : wakilDone ? (
                                                            <UserCheck className="w-4 h-4 text-emerald-600" />
                                                        ) : (
                                                            <Clock className="w-4 h-4 text-amber-600" />
                                                        )}
                                                        2. LG Wakil Approval
                                                    </div>
                                                    <p className="text-[11px] text-gray-600 mt-1">
                                                        {wakilDone
                                                            ? `Approved by ${req.wakilApprovedBy || "LG Wakil"}`
                                                            : req.status === "WAKIL_REJECTED"
                                                                ? `Declined by ${req.rejectedBy || "LG Wakil"}`
                                                                : "Pending review by Local Government Wakil"}
                                                    </p>
                                                    {req.wakilApprovedAt && (
                                                        <p className="text-[10px] text-gray-400 mt-0.5">{formatDateTime(req.wakilApprovedAt)}</p>
                                                    )}
                                                </div>

                                                <div className={`p-3 rounded-2xl border ${
                                                    req.status === "SECURITY_REJECTED"
                                                        ? "bg-red-50/70 border-red-200"
                                                        : hasPermit
                                                            ? "bg-emerald-50/70 border-emerald-200/80"
                                                            : "bg-gray-50 border-gray-200"
                                                }`}>
                                                    <div className="flex items-center gap-1.5 font-bold text-gray-900">
                                                        {req.status === "SECURITY_REJECTED" ? (
                                                            <XCircle className="w-4 h-4 text-red-600" />
                                                        ) : hasPermit ? (
                                                            <ShieldCheck className="w-4 h-4 text-emerald-600" />
                                                        ) : (
                                                            <Clock className="w-4 h-4 text-gray-400" />
                                                        )}
                                                        3. Security Exit Permit
                                                    </div>
                                                    <p className="text-[11px] text-gray-600 mt-1">
                                                        {hasPermit
                                                            ? `Issued by ${req.permitIssuedBy || req.securityOfficerExit || "Security Unit"}`
                                                            : req.status === "WAKIL_APPROVED"
                                                                ? "Ready at Security Unit for permit issuance"
                                                                : req.status === "SECURITY_REJECTED"
                                                                    ? `Declined by ${req.rejectedBy || "Security Unit"}`
                                                                    : "Awaiting Wakil approval first"}
                                                    </p>
                                                    {req.permitIssuedAt && (
                                                        <p className="text-[10px] text-gray-400 mt-0.5">{formatDateTime(req.permitIssuedAt)}</p>
                                                    )}
                                                </div>
                                            </div>

                                            {isRejected && req.rejectionReason && (
                                                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800 flex items-start gap-2">
                                                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                                                    <div>
                                                        <span className="font-bold">Decision Note: </span>
                                                        {req.rejectionReason}
                                                    </div>
                                                </div>
                                            )}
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
