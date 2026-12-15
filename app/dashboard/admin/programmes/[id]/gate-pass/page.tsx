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
    ShieldCheck,
    ArrowLeft,
    DoorOpen,
    CheckCircle2,
    Clock,
    AlertTriangle,
    Search,
    Plus,
    Printer,
    MapPin,
    UserCheck,
    Ban,
    FileSpreadsheet,
    Calendar,
    Copy,
    ExternalLink,
    XCircle,
    Building2,
    FileText,
    ClipboardCheck,
} from "lucide-react"
import Link from "next/link"
import { toast } from "sonner"
import {
    getProgrammeGatePasses,
    createProgrammeGatePass,
    recordGatePassReturn,
    cancelProgrammeGatePass,
    wakilReviewExitRequest,
    securityIssueExitPermit,
    getDailyExitPermitReport,
} from "@/lib/actions/programme-camp-ops"
import { CampZoneSwitcher } from "@/components/programmes/camp-zone-switcher"

type WorkspaceTab = "WAKIL" | "SECURITY" | "REGISTRY" | "REPORTS"

function todayDateKey() {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

function fmtTime(dt?: string | Date | null) {
    if (!dt) return "—"
    const d = new Date(dt)
    if (Number.isNaN(d.getTime())) return "—"
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

function fmtDate(dt?: string | Date | null) {
    if (!dt) return "—"
    const d = new Date(dt)
    if (Number.isNaN(d.getTime())) return "—"
    return d.toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" })
}

function fmtDateTime(dt?: string | Date | null) {
    if (!dt) return "—"
    const d = new Date(dt)
    if (Number.isNaN(d.getTime())) return "—"
    return d.toLocaleString([], {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
    })
}

export default function AdminProgrammeGatePassPage() {
    const params = useParams()
    const id = params.id as string

    const [activeTab, setActiveTab] = useState<WorkspaceTab>("WAKIL")
    const [passes, setPasses] = useState<any[]>([])
    const [loading, setLoading] = useState(true)
    const [searchQuery, setSearchQuery] = useState("")
    const [lgaFilter, setLgaFilter] = useState("ALL")
    const [statusFilter, setStatusFilter] = useState("ACTIVE")

    // Modals
    const [showCreateModal, setShowCreateModal] = useState(false)
    const [wakilReviewTarget, setWakilReviewTarget] = useState<any | null>(null)
    const [securityReviewTarget, setSecurityReviewTarget] = useState<any | null>(null)

    // Wakil review form
    const [wakilName, setWakilName] = useState("")
    const [wakilNotes, setWakilNotes] = useState("")
    const [wakilRejectionReason, setWakilRejectionReason] = useState("")

    // Security issuance form
    const [securityOfficerName, setSecurityOfficerName] = useState("")
    const [securityNotes, setSecurityNotes] = useState("")
    const [securityRejectionReason, setSecurityRejectionReason] = useState("")

    // Direct Walk-in Desk Issuance Form
    const [delegateName, setDelegateName] = useState("")
    const [phoneNumber, setPhoneNumber] = useState("")
    const [stateName, setStateName] = useState("")
    const [localGovernment, setLocalGovernment] = useState("")
    const [walkinWakilName, setWalkinWakilName] = useState("")
    const [exitType, setExitType] = useState<"TEMPORARY" | "FINAL_EXIT">("TEMPORARY")
    const [reason, setReason] = useState("Official Assignment")
    const [destination, setDestination] = useState("")
    const [expectedHours, setExpectedHours] = useState("2")
    const [notes, setNotes] = useState("")
    const [isSubmitting, setIsSubmitting] = useState(false)

    // Daily Reports state
    const [reportDate, setReportDate] = useState(todayDateKey())
    const [dailyReport, setDailyReport] = useState<any | null>(null)
    const [loadingReport, setLoadingReport] = useState(false)
    const [activeZoneId, setActiveZoneId] = useState<string | null>(null)

    const loadData = useCallback(async () => {
        setLoading(true)
        const res = await getProgrammeGatePasses(id, activeZoneId)
        if (res.success) {
            setPasses(res.data)
        } else {
            toast.error(res.error || "Failed to load camp exit records")
        }
        setLoading(false)
    }, [id, activeZoneId])

    const loadDailyReport = useCallback(async (dateStr: string) => {
        setLoadingReport(true)
        const res = await getDailyExitPermitReport(id, dateStr)
        if (res.success && res.data) {
            setDailyReport(res.data)
        } else {
            toast.error(res.error || "Failed to load daily report")
        }
        setLoadingReport(false)
    }, [id])

    useEffect(() => {
        if (id) {
            loadData()
        }
    }, [id, loadData])

    useEffect(() => {
        if (id && activeTab === "REPORTS") {
            loadDailyReport(reportDate)
        }
    }, [id, activeTab, reportDate, loadDailyReport])

    const copyDelegatePortalLink = async () => {
        const url = `${window.location.origin}/programmes/${id}/gate-pass`
        try {
            await navigator.clipboard.writeText(url)
            toast.success("Delegate Exit Request Portal link copied!")
        } catch {
            toast.error("Failed to copy link")
        }
    }

    // Stage 2: Local Government Wakil decision
    const handleWakilDecision = async (decision: "APPROVE" | "REJECT") => {
        if (!wakilReviewTarget) return
        if (decision === "REJECT" && !wakilRejectionReason.trim()) {
            toast.error("Please provide a reason for declining this request.")
            return
        }
        setIsSubmitting(true)
        const res = await wakilReviewExitRequest({
            passId: wakilReviewTarget.id,
            decision,
            wakilName: wakilName.trim() || undefined,
            wakilNotes: wakilNotes.trim() || undefined,
            rejectionReason: wakilRejectionReason.trim() || undefined,
        })
        if (res.success) {
            toast.success(
                decision === "APPROVE"
                    ? `Approved by LG Wakil! Routed to Security Unit for permit issuance.`
                    : `Exit request declined by LG Wakil.`
            )
            setWakilReviewTarget(null)
            setWakilNotes("")
            setWakilRejectionReason("")
            await loadData()
        } else {
            toast.error(res.error || "Failed to record Wakil decision")
        }
        setIsSubmitting(false)
    }

    // Stage 3: Security Unit permit issuance
    const handleSecurityDecision = async (decision: "ISSUE" | "REJECT") => {
        if (!securityReviewTarget) return
        if (decision === "REJECT" && !securityRejectionReason.trim()) {
            toast.error("Please provide a security reason for declining.")
            return
        }
        setIsSubmitting(true)
        const res = await securityIssueExitPermit({
            passId: securityReviewTarget.id,
            decision,
            securityOfficerName: securityOfficerName.trim() || undefined,
            securityNotes: securityNotes.trim() || undefined,
            rejectionReason: securityRejectionReason.trim() || undefined,
        })
        if (res.success) {
            toast.success(
                decision === "ISSUE"
                    ? `Official Exit Permit ${res.permitNumber} issued and archived!`
                    : `Exit request declined by Security Unit.`
            )
            setSecurityReviewTarget(null)
            setSecurityNotes("")
            setSecurityRejectionReason("")
            await loadData()
        } else {
            toast.error(res.error || "Failed to process Security Unit action")
        }
        setIsSubmitting(false)
    }

    // Direct walk-in desk issuance
    const handleCreateWalkInPass = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!delegateName.trim() || !phoneNumber.trim() || !destination.trim()) {
            toast.error("Please fill out delegate name, phone, and destination")
            return
        }

        setIsSubmitting(true)
        let expectedReturnIso: string | undefined = undefined
        if (exitType === "TEMPORARY") {
            const expectedReturnDate = new Date()
            expectedReturnDate.setHours(expectedReturnDate.getHours() + parseFloat(expectedHours || "2"))
            expectedReturnIso = expectedReturnDate.toISOString()
        }

        const res = await createProgrammeGatePass({
            programmeId: id,
            delegateName,
            phoneNumber,
            state: stateName,
            localGovernment,
            exitType,
            wakilApprovedBy: walkinWakilName,
            reason,
            destination,
            expectedReturnTime: expectedReturnIso,
            notes,
        })

        if (res.success) {
            toast.success(`Official Exit Permit ${res.permitNumber} issued!`)
            setShowCreateModal(false)
            setDelegateName("")
            setPhoneNumber("")
            setStateName("")
            setLocalGovernment("")
            setWalkinWakilName("")
            setDestination("")
            setReason("Official Assignment")
            setExpectedHours("2")
            setNotes("")
            await loadData()
        } else {
            toast.error(res.error || "Failed to issue exit permit")
        }
        setIsSubmitting(false)
    }

    const handleReturn = async (passId: string, name: string) => {
        if (!confirm(`Confirm gate return check-in for delegate: ${name}?`)) return
        const res = await recordGatePassReturn(passId)
        if (res.success) {
            if (res.isOverdue) {
                toast.warning(`${name} checked in (RETURNED LATE / OVERDUE)`)
            } else {
                toast.success(`${name} checked back into camp successfully`)
            }
            loadData()
        } else {
            toast.error(res.error || "Failed to record return")
        }
    }

    const handleCancel = async (passId: string) => {
        if (!confirm("Are you sure you want to cancel this exit request/permit?")) return
        const res = await cancelProgrammeGatePass(passId)
        if (res.success) {
            toast.success("Record cancelled")
            loadData()
        } else {
            toast.error(res.error || "Failed to cancel")
        }
    }

    const exportDailyReportCsv = () => {
        if (!dailyReport) return
        const headers = [
            "Permit Number",
            "Request Code",
            "Delegate Name",
            "Phone",
            "State",
            "Local Government",
            "Exit Type",
            "Reason",
            "Destination",
            "Status",
            "Wakil Approved By",
            "Wakil Approved At",
            "Security Issued By",
            "Permit Issued At",
            "Expected Return",
            "Actual Return",
            "Return Security Officer",
        ]
        const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`
        const rows = (dailyReport.records || []).map((r: any) => [
            r.permitNumber || r.passNumber || "",
            r.requestCode || "",
            r.delegateName || "",
            r.phoneNumber || "",
            r.state || "",
            r.localGovernment || "",
            r.exitType || "TEMPORARY",
            r.reason || "",
            r.destination || "",
            r.status || "",
            r.wakilApprovedBy || r.approvedBy || "",
            r.wakilApprovedAt ? new Date(r.wakilApprovedAt).toISOString() : "",
            r.permitIssuedBy || r.securityOfficerExit || "",
            r.permitIssuedAt ? new Date(r.permitIssuedAt).toISOString() : "",
            r.expectedReturnTime ? new Date(r.expectedReturnTime).toISOString() : "",
            r.actualReturnTime ? new Date(r.actualReturnTime).toISOString() : "",
            r.securityOfficerReturn || "",
        ])

        const csv = [headers.map(esc).join(","), ...rows.map((row: any[]) => row.map(esc).join(","))].join("\n")
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = `camp-exit-daily-report-${dailyReport.reportDate}.csv`
        a.click()
        URL.revokeObjectURL(url)
        toast.success(`Exported daily report for ${dailyReport.reportDate}`)
    }

    const now = new Date()
    const pendingWakilList = passes.filter((p) => p.status === "PENDING_WAKIL")
    const securityQueueList = passes.filter((p) => p.status === "WAKIL_APPROVED")
    const activePasses = passes.filter((p) => p.status === "ACTIVE")
    const overduePasses = activePasses.filter((p) => p.expectedReturnTime && new Date(p.expectedReturnTime) < now)
    const finalExitPasses = passes.filter((p) => p.status === "EXITED_FINAL")
    const returnedPasses = passes.filter((p) => p.status === "RETURNED" || p.status === "RETURNED_LATE")
    const issuedPermitsCount = passes.filter(
        (p) => Boolean(p.permitNumber) || ["ACTIVE", "EXITED_FINAL", "RETURNED", "RETURNED_LATE"].includes(p.status)
    ).length

    // Unique LGAs for Wakil filtering
    const uniqueLgas = Array.from(
        new Set(passes.map((p) => p.localGovernment?.trim()).filter(Boolean))
    ).sort() as string[]

    const matchesSearch = (p: any) => {
        if (!searchQuery.trim()) return true
        const q = searchQuery.toLowerCase()
        return (
            (p.delegateName || "").toLowerCase().includes(q) ||
            (p.phoneNumber || "").includes(q) ||
            (p.passNumber || "").toLowerCase().includes(q) ||
            (p.permitNumber || "").toLowerCase().includes(q) ||
            (p.requestCode || "").toLowerCase().includes(q) ||
            (p.localGovernment || "").toLowerCase().includes(q) ||
            (p.destination || "").toLowerCase().includes(q) ||
            (p.reason || "").toLowerCase().includes(q)
        )
    }

    const filteredWakilQueue = pendingWakilList.filter((p) => {
        if (lgaFilter !== "ALL" && (p.localGovernment || "").trim() !== lgaFilter) return false
        return matchesSearch(p)
    })

    const filteredSecurityQueue = securityQueueList.filter(matchesSearch)

    const filteredRegistry = passes.filter((p) => {
        if (!matchesSearch(p)) return false
        if (statusFilter === "ALL") return true
        if (statusFilter === "OVERDUE") return p.status === "ACTIVE" && p.expectedReturnTime && new Date(p.expectedReturnTime) < now
        if (statusFilter === "RETURNED") return p.status === "RETURNED" || p.status === "RETURNED_LATE"
        if (statusFilter === "REJECTED") return ["WAKIL_REJECTED", "SECURITY_REJECTED", "CANCELLED"].includes(p.status)
        return p.status === statusFilter
    })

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
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5 print:hidden">
                    <div className="flex items-center gap-3">
                        <Link href={`/dashboard/admin/programmes`}>
                            <Button variant="ghost" size="icon" className="rounded-xl">
                                <ArrowLeft className="w-5 h-5" />
                            </Button>
                        </Link>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <h1 className="text-2xl font-black text-gray-900 tracking-tight">
                                    Camp Exit Procedures & Permit Desk
                                </h1>
                                <Badge className="bg-emerald-700 text-white font-bold text-xs">
                                    Wakil → Security Workflow
                                </Badge>
                            </div>
                            <p className="text-xs text-gray-500 mt-0.5">
                                Delegate exit request → Local Government Wakil approval → Security Unit exit permit issuance → Archived records & daily reports.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                        <Button
                            variant="outline"
                            onClick={copyDelegatePortalLink}
                            className="rounded-xl text-xs font-bold gap-1.5 h-9"
                        >
                            <Copy className="w-3.5 h-3.5" /> Copy Delegate Exit Link
                        </Button>
                        <Link href={`/programmes/${id}/gate-pass`} target="_blank">
                            <Button variant="outline" className="rounded-xl text-xs font-bold gap-1.5 h-9">
                                <ExternalLink className="w-3.5 h-3.5" /> Delegate Portal
                            </Button>
                        </Link>
                        <Button
                            onClick={() => setShowCreateModal(true)}
                            className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl gap-1.5 shadow-sm h-9 text-xs"
                        >
                            <Plus className="w-4 h-4" /> Walk-In Permit
                        </Button>
                    </div>
                </div>

                {/* KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 print:hidden">
                    <Card
                        onClick={() => setActiveTab("WAKIL")}
                        className="rounded-2xl border border-amber-200 shadow-xs bg-amber-50/40 cursor-pointer hover:shadow-md transition-all"
                    >
                        <CardContent className="p-4">
                            <p className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">1. Pending LG Wakil</p>
                            <p className="text-2xl font-black text-amber-700 mt-1">{pendingWakilList.length}</p>
                            <p className="text-[10px] text-amber-700/80 mt-0.5">Awaiting LG approval</p>
                        </CardContent>
                    </Card>

                    <Card
                        onClick={() => setActiveTab("SECURITY")}
                        className="rounded-2xl border border-blue-200 shadow-xs bg-blue-50/40 cursor-pointer hover:shadow-md transition-all"
                    >
                        <CardContent className="p-4">
                            <p className="text-[11px] font-bold text-blue-800 uppercase tracking-wider">2. Security Queue</p>
                            <p className="text-2xl font-black text-blue-700 mt-1">{securityQueueList.length}</p>
                            <p className="text-[10px] text-blue-700/80 mt-0.5">Wakil-approved, issue permit</p>
                        </CardContent>
                    </Card>

                    <Card
                        onClick={() => { setActiveTab("REGISTRY"); setStatusFilter("ACTIVE") }}
                        className="rounded-2xl border border-gray-200 shadow-xs bg-white cursor-pointer hover:shadow-md transition-all"
                    >
                        <CardContent className="p-4">
                            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Outside Camp</p>
                            <div className="flex items-baseline gap-2 mt-1">
                                <p className="text-2xl font-black text-gray-900">{activePasses.length}</p>
                                {overduePasses.length > 0 && (
                                    <span className="text-[10px] font-black text-red-600 bg-red-100 px-1.5 py-0.5 rounded-md">
                                        {overduePasses.length} overdue
                                    </span>
                                )}
                            </div>
                            <p className="text-[10px] text-gray-400 mt-0.5">Active temporary permits</p>
                        </CardContent>
                    </Card>

                    <Card
                        onClick={() => { setActiveTab("REGISTRY"); setStatusFilter("RETURNED") }}
                        className="rounded-2xl border border-emerald-200 shadow-xs bg-emerald-50/30 cursor-pointer hover:shadow-md transition-all"
                    >
                        <CardContent className="p-4">
                            <p className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">Returned / Final</p>
                            <p className="text-2xl font-black text-emerald-700 mt-1">
                                {returnedPasses.length + finalExitPasses.length}
                            </p>
                            <p className="text-[10px] text-emerald-700/80 mt-0.5">
                                {returnedPasses.length} returned • {finalExitPasses.length} final exit
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        onClick={() => setActiveTab("REPORTS")}
                        className="rounded-2xl border border-gray-200 shadow-xs bg-white cursor-pointer hover:shadow-md transition-all"
                    >
                        <CardContent className="p-4">
                            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Permits Archived</p>
                            <p className="text-2xl font-black text-gray-800 mt-1">{issuedPermitsCount}</p>
                            <p className="text-[10px] text-gray-400 mt-0.5">View daily reports →</p>
                        </CardContent>
                    </Card>
                </div>

                {/* Workspace Navigation Tabs */}
                <div className="flex flex-wrap items-center gap-2 bg-white p-1.5 rounded-2xl border border-gray-200 shadow-2xs print:hidden">
                    <Button
                        size="sm"
                        variant={activeTab === "WAKIL" ? "default" : "ghost"}
                        onClick={() => setActiveTab("WAKIL")}
                        className={`rounded-xl text-xs font-bold gap-1.5 ${activeTab === "WAKIL" ? "bg-amber-600 hover:bg-amber-700 text-white" : "text-gray-600"}`}
                    >
                        <UserCheck className="w-3.5 h-3.5" />
                        1. LG Wakil Approval ({pendingWakilList.length})
                    </Button>
                    <Button
                        size="sm"
                        variant={activeTab === "SECURITY" ? "default" : "ghost"}
                        onClick={() => setActiveTab("SECURITY")}
                        className={`rounded-xl text-xs font-bold gap-1.5 ${activeTab === "SECURITY" ? "bg-blue-700 hover:bg-blue-800 text-white" : "text-gray-600"}`}
                    >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        2. Security Unit Issuance ({securityQueueList.length})
                    </Button>
                    <Button
                        size="sm"
                        variant={activeTab === "REGISTRY" ? "default" : "ghost"}
                        onClick={() => setActiveTab("REGISTRY")}
                        className={`rounded-xl text-xs font-bold gap-1.5 ${activeTab === "REGISTRY" ? "bg-emerald-700 hover:bg-emerald-800 text-white" : "text-gray-600"}`}
                    >
                        <DoorOpen className="w-3.5 h-3.5" />
                        3. Gate Movement & Records ({passes.length})
                    </Button>
                    <Button
                        size="sm"
                        variant={activeTab === "REPORTS" ? "default" : "ghost"}
                        onClick={() => setActiveTab("REPORTS")}
                        className={`rounded-xl text-xs font-bold gap-1.5 ${activeTab === "REPORTS" ? "bg-slate-900 hover:bg-slate-800 text-white" : "text-gray-600"}`}
                    >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        4. Daily Reports
                    </Button>
                </div>

                {/* ===================================================================== */}
                {/* TAB 1: LOCAL GOVERNMENT WAKIL APPROVAL DESK */}
                {/* ===================================================================== */}
                {activeTab === "WAKIL" && (
                    <div className="space-y-4">
                        <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
                            <div className="relative w-full sm:w-80">
                                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <Input
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search delegate, request code, LGA..."
                                    className="pl-9 h-9 text-xs rounded-xl"
                                />
                            </div>
                            <div className="flex items-center gap-2 w-full sm:w-auto">
                                <Label className="text-xs font-bold text-gray-500 shrink-0">Filter LGA:</Label>
                                <select
                                    value={lgaFilter}
                                    onChange={(e) => setLgaFilter(e.target.value)}
                                    className="h-9 rounded-xl border border-gray-300 bg-white px-3 text-xs font-semibold"
                                >
                                    <option value="ALL">All Local Governments ({pendingWakilList.length})</option>
                                    {uniqueLgas.map((lga) => (
                                        <option key={lga} value={lga}>{lga}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {loading ? (
                            <div className="bg-white rounded-2xl p-12 text-center text-gray-400 text-xs">Loading pending requests...</div>
                        ) : filteredWakilQueue.length === 0 ? (
                            <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center space-y-2">
                                <UserCheck className="w-10 h-10 text-gray-300 mx-auto" />
                                <p className="text-sm font-bold text-gray-700">No Pending Requests for Local Government Wakil</p>
                                <p className="text-xs text-gray-400 max-w-md mx-auto">
                                    When delegates submit camp exit requests via the Delegate Exit Portal, they appear here for their Local Government Wakil to review and approve.
                                </p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {filteredWakilQueue.map((req) => (
                                    <Card key={req.id} className="rounded-2xl border border-amber-200/80 bg-white shadow-xs">
                                        <CardContent className="p-5 space-y-3">
                                            <div className="flex items-start justify-between gap-3">
                                                <div>
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="font-mono text-[11px] font-black px-2 py-0.5 bg-amber-100 text-amber-900 rounded-md">
                                                            {req.requestCode || req.passNumber}
                                                        </span>
                                                        <Badge variant="outline" className="text-[10px] font-bold">
                                                            {req.exitType === "FINAL_EXIT" ? "Final Exit" : "Temporary Exit"}
                                                        </Badge>
                                                    </div>
                                                    <h3 className="font-black text-gray-900 text-base mt-1">{req.delegateName}</h3>
                                                    <p className="text-xs text-gray-500">{req.phoneNumber}</p>
                                                </div>
                                                <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-[10px] font-bold shrink-0">
                                                    Pending Wakil
                                                </Badge>
                                            </div>

                                            <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 text-xs space-y-1">
                                                <div className="flex items-center gap-1.5">
                                                    <Building2 className="w-3.5 h-3.5 text-amber-700" />
                                                    <span className="text-gray-500">Local Government:</span>
                                                    <strong className="text-gray-900">{req.localGovernment || "Unspecified"}</strong>
                                                    {req.state && <span className="text-gray-400">({req.state})</span>}
                                                </div>
                                                <div>
                                                    <span className="text-gray-500">Reason: </span>
                                                    <strong className="text-gray-800">{req.reason}</strong>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <MapPin className="w-3.5 h-3.5 text-gray-400" />
                                                    <span className="text-gray-500">Destination:</span>
                                                    <strong className="text-gray-800">{req.destination}</strong>
                                                </div>
                                                {req.exitType !== "FINAL_EXIT" && req.expectedReturnTime && (
                                                    <div>
                                                        <span className="text-gray-500">Expected Return: </span>
                                                        <strong className="text-gray-800">{fmtDateTime(req.expectedReturnTime)}</strong>
                                                    </div>
                                                )}
                                                {req.notes && (
                                                    <p className="text-[11px] text-gray-600 italic pt-1 border-t border-gray-200 mt-1">
                                                        &ldquo;{req.notes}&rdquo;
                                                    </p>
                                                )}
                                            </div>

                                            <div className="flex items-center justify-between pt-2 border-t">
                                                <span className="text-[11px] text-gray-400">
                                                    Submitted {fmtDateTime(req.createdAt)}
                                                </span>
                                                <Button
                                                    size="sm"
                                                    onClick={() => {
                                                        setWakilReviewTarget(req)
                                                        setWakilNotes("")
                                                        setWakilRejectionReason("")
                                                    }}
                                                    className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl h-8 gap-1.5"
                                                >
                                                    <ClipboardCheck className="w-3.5 h-3.5" /> Review & Decide
                                                </Button>
                                            </div>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* ===================================================================== */}
                {/* TAB 2: SECURITY UNIT EXIT PERMIT ISSUANCE QUEUE */}
                {/* ===================================================================== */}
                {activeTab === "SECURITY" && (
                    <div className="space-y-4">
                        <div className="rounded-2xl bg-blue-50 border border-blue-200 p-4 text-xs text-blue-900 flex items-center gap-3">
                            <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0" />
                            <div>
                                <p className="font-black">Security Unit Permit Issuance Queue</p>
                                <p className="text-blue-800/80">
                                    Every request below has been verified and approved by the delegate&apos;s Local Government Wakil. Issue the official Exit Permit to authorize gate exit and record it in the daily log.
                                </p>
                            </div>
                        </div>

                        {loading ? (
                            <div className="bg-white rounded-2xl p-12 text-center text-gray-400 text-xs">Loading Security queue...</div>
                        ) : filteredSecurityQueue.length === 0 ? (
                            <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center space-y-2">
                                <ShieldCheck className="w-10 h-10 text-gray-300 mx-auto" />
                                <p className="text-sm font-bold text-gray-700">No Wakil-Approved Requests Awaiting Permit Issuance</p>
                                <p className="text-xs text-gray-400 max-w-md mx-auto">
                                    Once a Local Government Wakil approves a delegate&apos;s exit request, it automatically arrives here for the Security Unit to issue the official Exit Permit.
                                </p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {filteredSecurityQueue.map((req) => (
                                    <Card key={req.id} className="rounded-2xl border border-blue-200 bg-white shadow-xs">
                                        <CardContent className="p-5 space-y-3">
                                            <div className="flex items-start justify-between gap-3">
                                                <div>
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="font-mono text-[11px] font-black px-2 py-0.5 bg-blue-100 text-blue-900 rounded-md">
                                                            {req.requestCode || req.passNumber}
                                                        </span>
                                                        <Badge variant="outline" className="text-[10px] font-bold">
                                                            {req.exitType === "FINAL_EXIT" ? "Final Exit" : "Temporary Exit"}
                                                        </Badge>
                                                    </div>
                                                    <h3 className="font-black text-gray-900 text-base mt-1">{req.delegateName}</h3>
                                                    <p className="text-xs text-gray-500">
                                                        {req.phoneNumber} • LG: <strong>{req.localGovernment || "—"}</strong>
                                                    </p>
                                                </div>
                                                <Badge className="bg-blue-100 text-blue-800 border-blue-200 text-[10px] font-bold shrink-0">
                                                    Wakil Approved
                                                </Badge>
                                            </div>

                                            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs space-y-1">
                                                <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                                                    <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                                                    Approved by LG Wakil: {req.wakilApprovedBy}
                                                </div>
                                                <p className="text-[11px] text-emerald-800/80">
                                                    Approved at {fmtDateTime(req.wakilApprovedAt)}
                                                </p>
                                                {req.wakilNotes && (
                                                    <p className="text-[11px] text-emerald-900 italic">Note: &ldquo;{req.wakilNotes}&rdquo;</p>
                                                )}
                                            </div>

                                            <div className="text-xs space-y-1 text-gray-700">
                                                <div><span className="text-gray-500">Reason:</span> <strong>{req.reason}</strong></div>
                                                <div><span className="text-gray-500">Destination:</span> <strong>{req.destination}</strong></div>
                                                {req.exitType !== "FINAL_EXIT" && req.expectedReturnTime && (
                                                    <div><span className="text-gray-500">Expected Return:</span> <strong>{fmtDateTime(req.expectedReturnTime)}</strong></div>
                                                )}
                                            </div>

                                            <div className="flex items-center justify-end pt-2 border-t">
                                                <Button
                                                    size="sm"
                                                    onClick={() => {
                                                        setSecurityReviewTarget(req)
                                                        setSecurityNotes("")
                                                        setSecurityRejectionReason("")
                                                    }}
                                                    className="bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs rounded-xl h-8 gap-1.5"
                                                >
                                                    <ShieldCheck className="w-3.5 h-3.5" /> Issue Exit Permit
                                                </Button>
                                            </div>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* ===================================================================== */}
                {/* TAB 3: GATE MOVEMENT & PERMANENT PERMIT REGISTRY */}
                {/* ===================================================================== */}
                {activeTab === "REGISTRY" && (
                    <div className="space-y-4">
                        <div className="bg-white p-3 rounded-2xl border border-gray-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
                            <div className="relative w-full sm:w-80">
                                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <Input
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search delegate, permit #, LGA, destination..."
                                    className="pl-9 h-9 text-xs rounded-xl"
                                />
                            </div>

                            <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto">
                                {[
                                    { key: "ACTIVE", label: `Outside (${activePasses.length})` },
                                    { key: "OVERDUE", label: `Overdue (${overduePasses.length})` },
                                    { key: "EXITED_FINAL", label: `Final Exit (${finalExitPasses.length})` },
                                    { key: "RETURNED", label: `Returned (${returnedPasses.length})` },
                                    { key: "REJECTED", label: "Declined/Cancelled" },
                                    { key: "ALL", label: `All (${passes.length})` },
                                ].map((f) => (
                                    <Button
                                        key={f.key}
                                        size="sm"
                                        variant={statusFilter === f.key ? "default" : "outline"}
                                        onClick={() => setStatusFilter(f.key)}
                                        className="rounded-xl text-xs h-8 font-semibold shrink-0"
                                    >
                                        {f.label}
                                    </Button>
                                ))}
                            </div>
                        </div>

                        {loading ? (
                            <div className="bg-white rounded-2xl p-12 text-center text-gray-400 text-xs">Loading permit registry...</div>
                        ) : filteredRegistry.length === 0 ? (
                            <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center space-y-2">
                                <DoorOpen className="w-10 h-10 text-gray-300 mx-auto" />
                                <p className="text-sm font-semibold text-gray-700">No records match this filter</p>
                            </div>
                        ) : (
                            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse">
                                        <thead>
                                            <tr className="bg-gray-50/80 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                                                <th className="py-3 px-4">Permit # / Delegate</th>
                                                <th className="py-3 px-4">LGA & Reason</th>
                                                <th className="py-3 px-4">Authorization Chain</th>
                                                <th className="py-3 px-4">Exit / Return</th>
                                                <th className="py-3 px-4">Status</th>
                                                <th className="py-3 px-4 text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 text-xs">
                                            {filteredRegistry.map((p) => {
                                                const isOverdue = p.status === "ACTIVE" && p.expectedReturnTime && new Date(p.expectedReturnTime) < now
                                                const hasPermit = Boolean(p.permitNumber) || ["ACTIVE", "EXITED_FINAL", "RETURNED", "RETURNED_LATE"].includes(p.status)
                                                return (
                                                    <tr key={p.id} className={`hover:bg-gray-50/50 transition-colors ${isOverdue ? "bg-red-50/30" : ""}`}>
                                                        <td className="py-3.5 px-4">
                                                            <div className="font-bold text-gray-900">{p.delegateName}</div>
                                                            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                                                <span className="px-2 py-0.5 bg-blue-50 text-blue-800 font-mono text-[10px] rounded-md font-bold">
                                                                    {p.permitNumber || p.passNumber}
                                                                </span>
                                                                <span className="text-[11px] text-gray-500">{p.phoneNumber}</span>
                                                            </div>
                                                        </td>
                                                        <td className="py-3.5 px-4">
                                                            <div className="font-semibold text-gray-800">{p.reason}</div>
                                                            <div className="text-[11px] text-gray-500">
                                                                {p.localGovernment ? `LG: ${p.localGovernment} • ` : ""}{p.destination}
                                                            </div>
                                                        </td>
                                                        <td className="py-3.5 px-4 text-[11px] text-gray-600 space-y-0.5">
                                                            <div>
                                                                <span className="text-gray-400">Wakil: </span>
                                                                <span className="font-semibold text-gray-800">{p.wakilApprovedBy || "Pending"}</span>
                                                            </div>
                                                            <div>
                                                                <span className="text-gray-400">Security: </span>
                                                                <span className="font-semibold text-gray-800">{p.permitIssuedBy || p.securityOfficerExit || "Pending"}</span>
                                                            </div>
                                                        </td>
                                                        <td className="py-3.5 px-4 text-[11px] text-gray-600">
                                                            <div>Out: <strong>{fmtDateTime(p.exitTime)}</strong></div>
                                                            {p.exitType === "FINAL_EXIT" ? (
                                                                <div className="text-indigo-700 font-semibold">Final Departure</div>
                                                            ) : p.actualReturnTime ? (
                                                                <div className="text-emerald-700 font-semibold">In: {fmtDateTime(p.actualReturnTime)}</div>
                                                            ) : (
                                                                <div className={isOverdue ? "text-red-700 font-bold" : "text-gray-500"}>
                                                                    Due: {fmtDateTime(p.expectedReturnTime)}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="py-3.5 px-4">
                                                            {isOverdue ? (
                                                                <Badge className="bg-red-100 text-red-800 border-red-200 font-bold text-[10px]">OVERDUE</Badge>
                                                            ) : p.status === "ACTIVE" ? (
                                                                <Badge className="bg-amber-100 text-amber-800 border-amber-200 font-bold text-[10px]">Outside Camp</Badge>
                                                            ) : p.status === "EXITED_FINAL" ? (
                                                                <Badge className="bg-indigo-100 text-indigo-800 border-indigo-200 font-bold text-[10px]">Final Exit</Badge>
                                                            ) : p.status === "RETURNED" ? (
                                                                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 font-bold text-[10px]">Returned</Badge>
                                                            ) : p.status === "RETURNED_LATE" ? (
                                                                <Badge className="bg-orange-100 text-orange-800 border-orange-200 font-bold text-[10px]">Returned Late</Badge>
                                                            ) : p.status === "PENDING_WAKIL" ? (
                                                                <Badge className="bg-amber-50 text-amber-800 border-amber-200 font-bold text-[10px]">Pending Wakil</Badge>
                                                            ) : p.status === "WAKIL_APPROVED" ? (
                                                                <Badge className="bg-blue-50 text-blue-800 border-blue-200 font-bold text-[10px]">Awaiting Security</Badge>
                                                            ) : (
                                                                <Badge className="bg-gray-100 text-gray-600 border-gray-200 font-bold text-[10px]">{p.status}</Badge>
                                                            )}
                                                        </td>
                                                        <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                                                            {hasPermit && (
                                                                <Link href={`/programmes/${id}/gate-pass/permit/${p.id}`} target="_blank">
                                                                    <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs rounded-lg font-semibold">
                                                                        <Printer className="w-3.5 h-3.5 mr-1" /> Permit
                                                                    </Button>
                                                                </Link>
                                                            )}
                                                            {p.status === "ACTIVE" && (
                                                                <Button
                                                                    size="sm"
                                                                    onClick={() => handleReturn(p.id, p.delegateName)}
                                                                    className="h-8 px-2.5 text-xs rounded-lg font-bold bg-emerald-700 hover:bg-emerald-800 text-white"
                                                                >
                                                                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Check In
                                                                </Button>
                                                            )}
                                                            {["PENDING_WAKIL", "WAKIL_APPROVED", "ACTIVE"].includes(p.status) && (
                                                                <Button
                                                                    size="sm"
                                                                    variant="ghost"
                                                                    onClick={() => handleCancel(p.id)}
                                                                    className="h-8 px-2 text-xs rounded-lg text-gray-400 hover:text-red-600"
                                                                >
                                                                    <Ban className="w-3.5 h-3.5" />
                                                                </Button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                )
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* ===================================================================== */}
                {/* TAB 4: DAILY EXIT PERMITS & MOVEMENT REPORT */}
                {/* ===================================================================== */}
                {activeTab === "REPORTS" && (
                    <div className="space-y-6">
                        {/* Report Controls */}
                        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
                            <div className="flex items-center gap-3 flex-wrap">
                                <div className="flex items-center gap-2">
                                    <Calendar className="w-4 h-4 text-emerald-700" />
                                    <Label className="text-xs font-bold text-gray-700">Report Date:</Label>
                                </div>
                                <Input
                                    type="date"
                                    value={reportDate}
                                    onChange={(e) => setReportDate(e.target.value)}
                                    className="w-44 h-9 text-xs rounded-xl"
                                />
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setReportDate(todayDateKey())}
                                    className="h-9 rounded-xl text-xs font-semibold"
                                >
                                    Today
                                </Button>
                            </div>

                            <div className="flex items-center gap-2">
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={exportDailyReportCsv}
                                    disabled={!dailyReport || (dailyReport.records || []).length === 0}
                                    className="h-9 rounded-xl text-xs font-bold gap-1.5"
                                >
                                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" /> Export Daily CSV
                                </Button>
                                <Button
                                    size="sm"
                                    onClick={() => window.print()}
                                    className="h-9 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white gap-1.5"
                                >
                                    <Printer className="w-3.5 h-3.5" /> Print / Save PDF Report
                                </Button>
                            </div>
                        </div>

                        {loadingReport || !dailyReport ? (
                            <div className="bg-white rounded-2xl p-12 text-center text-gray-400 text-xs">
                                Generating daily camp exit report...
                            </div>
                        ) : (
                            <div className="space-y-6">
                                {/* Printable Report Header */}
                                <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-5 shadow-xs">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
                                        <div>
                                            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-700">
                                                The Muslim Congress • Camp Security Daily Log
                                            </p>
                                            <h2 className="text-xl font-black text-gray-900 mt-0.5">
                                                Daily Delegate Camp Exit Permits Report — {dailyReport.reportDate}
                                            </h2>
                                            <p className="text-xs text-gray-500 mt-0.5">
                                                {dailyReport.programme?.title || "Camp Programme"} • Generated {fmtDateTime(dailyReport.generatedAt)}
                                            </p>
                                        </div>
                                        <Badge className="bg-emerald-100 text-emerald-900 border-emerald-200 font-bold text-xs px-3 py-1 w-fit">
                                            {dailyReport.summary.permitsIssued} Permits Issued
                                        </Badge>
                                    </div>

                                    {/* Selected Day KPI Grid */}
                                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                                        <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                                            <p className="text-[10px] font-bold uppercase text-gray-500">Total Requests</p>
                                            <p className="text-xl font-black text-gray-900 mt-0.5">{dailyReport.summary.totalRequests}</p>
                                        </div>
                                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                                            <p className="text-[10px] font-bold uppercase text-emerald-700">Permits Issued</p>
                                            <p className="text-xl font-black text-emerald-900 mt-0.5">{dailyReport.summary.permitsIssued}</p>
                                        </div>
                                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                                            <p className="text-[10px] font-bold uppercase text-amber-700">Still Outside</p>
                                            <p className="text-xl font-black text-amber-900 mt-0.5">{dailyReport.summary.currentlyOutside}</p>
                                        </div>
                                        <div className="p-3 rounded-xl bg-teal-50 border border-teal-200">
                                            <p className="text-[10px] font-bold uppercase text-teal-700">Returned</p>
                                            <p className="text-xl font-black text-teal-900 mt-0.5">
                                                {dailyReport.summary.returnedOnTime + dailyReport.summary.returnedLate}
                                            </p>
                                        </div>
                                        <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                                            <p className="text-[10px] font-bold uppercase text-indigo-700">Final Exits</p>
                                            <p className="text-xl font-black text-indigo-900 mt-0.5">{dailyReport.summary.finalExits}</p>
                                        </div>
                                        <div className="p-3 rounded-xl bg-red-50 border border-red-200">
                                            <p className="text-[10px] font-bold uppercase text-red-700">Overdue / Declined</p>
                                            <p className="text-xl font-black text-red-900 mt-0.5">
                                                {dailyReport.summary.overdue} / {dailyReport.summary.rejectedOrCancelled}
                                            </p>
                                        </div>
                                    </div>

                                    {/* LGA & Reason Breakdown */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="rounded-xl border border-gray-200 p-4 space-y-2">
                                            <h3 className="text-xs font-black uppercase tracking-wider text-gray-600">
                                                Breakdown by Local Government
                                            </h3>
                                            {dailyReport.lgaBreakdown.length === 0 ? (
                                                <p className="text-xs text-gray-400">No exits recorded for this date.</p>
                                            ) : (
                                                <table className="w-full text-xs text-left">
                                                    <thead>
                                                        <tr className="border-b text-[10px] text-gray-400 uppercase">
                                                            <th className="py-1.5">Local Government</th>
                                                            <th className="py-1.5 text-right">Requests</th>
                                                            <th className="py-1.5 text-right">Issued</th>
                                                            <th className="py-1.5 text-right">Outside</th>
                                                            <th className="py-1.5 text-right">Returned</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-gray-100">
                                                        {dailyReport.lgaBreakdown.map((row: any) => (
                                                            <tr key={row.lga}>
                                                                <td className="py-1.5 font-semibold text-gray-800">{row.lga}</td>
                                                                <td className="py-1.5 text-right">{row.total}</td>
                                                                <td className="py-1.5 text-right font-bold text-emerald-700">{row.issued}</td>
                                                                <td className="py-1.5 text-right">{row.outside}</td>
                                                                <td className="py-1.5 text-right">{row.returned}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            )}
                                        </div>

                                        <div className="rounded-xl border border-gray-200 p-4 space-y-2">
                                            <h3 className="text-xs font-black uppercase tracking-wider text-gray-600">
                                                Breakdown by Exit Reason
                                            </h3>
                                            {dailyReport.reasonBreakdown.length === 0 ? (
                                                <p className="text-xs text-gray-400">No exits recorded for this date.</p>
                                            ) : (
                                                <div className="space-y-1.5">
                                                    {dailyReport.reasonBreakdown.map((r: any) => (
                                                        <div key={r.reason} className="flex items-center justify-between text-xs py-1 border-b border-gray-100 last:border-0">
                                                            <span className="font-medium text-gray-700">{r.reason}</span>
                                                            <Badge variant="outline" className="font-bold text-[11px]">{r.count}</Badge>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Detailed Daily Permit Log */}
                                    <div className="space-y-2">
                                        <h3 className="text-xs font-black uppercase tracking-wider text-gray-600">
                                            Detailed Exit Permit Register ({dailyReport.reportDate})
                                        </h3>
                                        {dailyReport.records.length === 0 ? (
                                            <div className="p-8 text-center rounded-xl border border-dashed border-gray-200 text-xs text-gray-400">
                                                No exit requests or permits recorded on {dailyReport.reportDate}.
                                            </div>
                                        ) : (
                                            <div className="overflow-x-auto border border-gray-200 rounded-xl">
                                                <table className="w-full text-left border-collapse text-xs">
                                                    <thead>
                                                        <tr className="bg-gray-50 border-b text-[10px] font-bold text-gray-500 uppercase">
                                                            <th className="py-2.5 px-3">Permit #</th>
                                                            <th className="py-2.5 px-3">Delegate & LGA</th>
                                                            <th className="py-2.5 px-3">Type / Reason</th>
                                                            <th className="py-2.5 px-3">LG Wakil Approval</th>
                                                            <th className="py-2.5 px-3">Security Unit</th>
                                                            <th className="py-2.5 px-3">Time Out / In</th>
                                                            <th className="py-2.5 px-3">Status</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-gray-100">
                                                        {dailyReport.records.map((r: any) => (
                                                            <tr key={r.id}>
                                                                <td className="py-2.5 px-3 font-mono font-bold text-blue-900">
                                                                    {r.permitNumber || r.requestCode || r.passNumber}
                                                                </td>
                                                                <td className="py-2.5 px-3">
                                                                    <div className="font-bold text-gray-900">{r.delegateName}</div>
                                                                    <div className="text-[10px] text-gray-500">{r.localGovernment || "—"} • {r.phoneNumber}</div>
                                                                </td>
                                                                <td className="py-2.5 px-3">
                                                                    <div className="font-semibold text-gray-800">{r.reason}</div>
                                                                    <div className="text-[10px] text-gray-500">{r.exitType === "FINAL_EXIT" ? "Final Exit" : "Temporary"} → {r.destination}</div>
                                                                </td>
                                                                <td className="py-2.5 px-3 text-[11px]">
                                                                    <div>{r.wakilApprovedBy || "—"}</div>
                                                                    <div className="text-[10px] text-gray-400">{fmtTime(r.wakilApprovedAt)}</div>
                                                                </td>
                                                                <td className="py-2.5 px-3 text-[11px]">
                                                                    <div>{r.permitIssuedBy || r.securityOfficerExit || "—"}</div>
                                                                    <div className="text-[10px] text-gray-400">{fmtTime(r.permitIssuedAt)}</div>
                                                                </td>
                                                                <td className="py-2.5 px-3 text-[11px]">
                                                                    <div>Out: {fmtTime(r.exitTime)}</div>
                                                                    <div className="text-[10px] text-gray-500">
                                                                        {r.actualReturnTime ? `In: ${fmtTime(r.actualReturnTime)}` : r.exitType === "FINAL_EXIT" ? "Final" : `Due: ${fmtTime(r.expectedReturnTime)}`}
                                                                    </div>
                                                                </td>
                                                                <td className="py-2.5 px-3 font-bold text-[10px]">
                                                                    {r.status}
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Historical Daily Summaries Table */}
                                {dailyReport.dailySummaries.length > 0 && (
                                    <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs space-y-3 print:hidden">
                                        <h3 className="text-xs font-black uppercase tracking-wider text-gray-600">
                                            Daily Report Archive (Click any date to inspect)
                                        </h3>
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left border-collapse text-xs">
                                                <thead>
                                                    <tr className="bg-gray-50 border-b text-[10px] font-bold text-gray-500 uppercase">
                                                        <th className="py-2 px-3">Date</th>
                                                        <th className="py-2 px-3 text-right">Requests</th>
                                                        <th className="py-2 px-3 text-right">Permits Issued</th>
                                                        <th className="py-2 px-3 text-right">Temp Exits</th>
                                                        <th className="py-2 px-3 text-right">Final Exits</th>
                                                        <th className="py-2 px-3 text-right">Returned</th>
                                                        <th className="py-2 px-3 text-right">Still Outside</th>
                                                        <th className="py-2 px-3 text-right">Declined</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-100">
                                                    {dailyReport.dailySummaries.map((day: any) => (
                                                        <tr
                                                            key={day.date}
                                                            onClick={() => setReportDate(day.date)}
                                                            className={`cursor-pointer hover:bg-emerald-50/50 transition-colors ${day.date === reportDate ? "bg-emerald-50 font-bold" : ""}`}
                                                        >
                                                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-900">{day.date}</td>
                                                            <td className="py-2.5 px-3 text-right">{day.totalRequests}</td>
                                                            <td className="py-2.5 px-3 text-right font-bold text-emerald-700">{day.permitsIssued}</td>
                                                            <td className="py-2.5 px-3 text-right">{day.temporaryExits}</td>
                                                            <td className="py-2.5 px-3 text-right">{day.finalExits}</td>
                                                            <td className="py-2.5 px-3 text-right">{day.returnedOnTime + day.returnedLate}</td>
                                                            <td className="py-2.5 px-3 text-right">{day.currentlyOutside}</td>
                                                            <td className="py-2.5 px-3 text-right">{day.rejectedOrCancelled}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* ===================================================================== */}
            {/* MODAL 1: LOCAL GOVERNMENT WAKIL APPROVAL MODAL */}
            {/* ===================================================================== */}
            {wakilReviewTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
                    <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl border border-gray-100 my-8">
                        <div className="flex items-center justify-between border-b pb-3">
                            <div className="flex items-center gap-2">
                                <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
                                    <UserCheck className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-gray-900 text-base">Local Government Wakil Review</h3>
                                    <p className="text-xs text-gray-500">
                                        {wakilReviewTarget.delegateName} • LG: {wakilReviewTarget.localGovernment || "—"}
                                    </p>
                                </div>
                            </div>
                            <Button variant="ghost" size="sm" onClick={() => setWakilReviewTarget(null)} className="rounded-full h-8 w-8 p-0">✕</Button>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200 text-xs space-y-1">
                            <div><span className="text-gray-500">Request Code:</span> <strong className="font-mono">{wakilReviewTarget.requestCode}</strong></div>
                            <div><span className="text-gray-500">Exit Type:</span> <strong>{wakilReviewTarget.exitType === "FINAL_EXIT" ? "Final Camp Exit" : "Temporary Exit"}</strong></div>
                            <div><span className="text-gray-500">Reason:</span> <strong>{wakilReviewTarget.reason}</strong></div>
                            <div><span className="text-gray-500">Destination:</span> <strong>{wakilReviewTarget.destination}</strong></div>
                            {wakilReviewTarget.notes && (
                                <div className="pt-1 border-t mt-1 text-gray-600 italic">&ldquo;{wakilReviewTarget.notes}&rdquo;</div>
                            )}
                        </div>

                        <div className="space-y-3">
                            <div className="space-y-1">
                                <Label className="text-xs font-bold text-gray-700">Wakil Name (optional — defaults to signed-in officer)</Label>
                                <Input
                                    value={wakilName}
                                    onChange={(e) => setWakilName(e.target.value)}
                                    placeholder="e.g. Ustadh Ibrahim (Wakil, Alimosho LG)"
                                    className="h-9 text-xs rounded-xl"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs font-bold text-gray-700">Wakil Endorsement Notes (optional)</Label>
                                <Textarea
                                    value={wakilNotes}
                                    onChange={(e) => setWakilNotes(e.target.value)}
                                    placeholder="Verified delegate identity and reason for exit..."
                                    rows={2}
                                    className="text-xs rounded-xl"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs font-bold text-red-700">Reason for Declining (only if declining)</Label>
                                <Input
                                    value={wakilRejectionReason}
                                    onChange={(e) => setWakilRejectionReason(e.target.value)}
                                    placeholder="State reason if declining request..."
                                    className="h-9 text-xs rounded-xl"
                                />
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-3 border-t">
                            <Button
                                type="button"
                                variant="outline"
                                disabled={isSubmitting}
                                onClick={() => handleWakilDecision("REJECT")}
                                className="rounded-xl text-xs h-9 font-bold text-red-700 border-red-200 hover:bg-red-50 gap-1"
                            >
                                <XCircle className="w-3.5 h-3.5" /> Decline
                            </Button>
                            <div className="flex items-center gap-2">
                                <Button type="button" variant="ghost" onClick={() => setWakilReviewTarget(null)} className="rounded-xl text-xs h-9">
                                    Cancel
                                </Button>
                                <Button
                                    type="button"
                                    disabled={isSubmitting}
                                    onClick={() => handleWakilDecision("APPROVE")}
                                    className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold h-9 gap-1.5"
                                >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    {isSubmitting ? "Processing..." : "Approve & Send to Security"}
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* MODAL 2: SECURITY UNIT EXIT PERMIT ISSUANCE MODAL */}
            {/* ===================================================================== */}
            {securityReviewTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
                    <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl border border-gray-100 my-8">
                        <div className="flex items-center justify-between border-b pb-3">
                            <div className="flex items-center gap-2">
                                <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
                                    <ShieldCheck className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-gray-900 text-base">Security Unit — Issue Exit Permit</h3>
                                    <p className="text-xs text-gray-500">
                                        {securityReviewTarget.delegateName} • Approved by {securityReviewTarget.wakilApprovedBy}
                                    </p>
                                </div>
                            </div>
                            <Button variant="ghost" size="sm" onClick={() => setSecurityReviewTarget(null)} className="rounded-full h-8 w-8 p-0">✕</Button>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs space-y-1">
                            <div className="font-bold text-emerald-900">
                                ✓ Approved by LG Wakil ({securityReviewTarget.localGovernment || "LGA"}): {securityReviewTarget.wakilApprovedBy}
                            </div>
                            <div className="text-gray-700">
                                Reason: <strong>{securityReviewTarget.reason}</strong> → Destination: <strong>{securityReviewTarget.destination}</strong>
                            </div>
                            <div className="text-gray-600">
                                Type: <strong>{securityReviewTarget.exitType === "FINAL_EXIT" ? "Final Camp Exit" : "Temporary Exit"}</strong>
                            </div>
                        </div>

                        <div className="space-y-3">
                            <div className="space-y-1">
                                <Label className="text-xs font-bold text-gray-700">Security Officer Name (optional — defaults to signed-in officer)</Label>
                                <Input
                                    value={securityOfficerName}
                                    onChange={(e) => setSecurityOfficerName(e.target.value)}
                                    placeholder="e.g. Officer Musa (Main Gate Security)"
                                    className="h-9 text-xs rounded-xl"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs font-bold text-gray-700">Security Gate Notes (vehicle plate, gate checkpoint, etc.)</Label>
                                <Textarea
                                    value={securityNotes}
                                    onChange={(e) => setSecurityNotes(e.target.value)}
                                    placeholder="Checked delegate tag and belongings at main gate..."
                                    rows={2}
                                    className="text-xs rounded-xl"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs font-bold text-red-700">Security Hold / Decline Reason (only if declining)</Label>
                                <Input
                                    value={securityRejectionReason}
                                    onChange={(e) => setSecurityRejectionReason(e.target.value)}
                                    placeholder="State security reason if declining..."
                                    className="h-9 text-xs rounded-xl"
                                />
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-3 border-t">
                            <Button
                                type="button"
                                variant="outline"
                                disabled={isSubmitting}
                                onClick={() => handleSecurityDecision("REJECT")}
                                className="rounded-xl text-xs h-9 font-bold text-red-700 border-red-200 hover:bg-red-50 gap-1"
                            >
                                <XCircle className="w-3.5 h-3.5" /> Hold / Decline
                            </Button>
                            <div className="flex items-center gap-2">
                                <Button type="button" variant="ghost" onClick={() => setSecurityReviewTarget(null)} className="rounded-xl text-xs h-9">
                                    Cancel
                                </Button>
                                <Button
                                    type="button"
                                    disabled={isSubmitting}
                                    onClick={() => handleSecurityDecision("ISSUE")}
                                    className="bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold h-9 gap-1.5"
                                >
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    {isSubmitting ? "Issuing Permit..." : "Issue Official Exit Permit"}
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* MODAL 3: WALK-IN SECURITY DESK PERMIT ISSUANCE */}
            {/* ===================================================================== */}
            {showCreateModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
                    <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl border border-gray-100 my-8">
                        <div className="flex items-center justify-between border-b pb-3">
                            <div className="flex items-center gap-2">
                                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                                    <DoorOpen className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-gray-900 text-base">Direct Walk-In Exit Permit</h3>
                                    <p className="text-xs text-gray-500">Issue permit at Security Gate with verified LG Wakil endorsement</p>
                                </div>
                            </div>
                            <Button variant="ghost" size="sm" onClick={() => setShowCreateModal(false)} className="rounded-full h-8 w-8 p-0">✕</Button>
                        </div>

                        <form onSubmit={handleCreateWalkInPass} className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1 sm:col-span-2">
                                    <Label className="text-xs font-bold text-gray-700">Delegate Full Name *</Label>
                                    <Input
                                        required
                                        value={delegateName}
                                        onChange={(e) => setDelegateName(e.target.value)}
                                        placeholder="e.g. Brother AbdulLateef Sanusi"
                                        className="h-9 text-xs rounded-xl"
                                    />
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
                                    <Label className="text-xs font-bold text-gray-700">Local Government *</Label>
                                    <Input
                                        required
                                        value={localGovernment}
                                        onChange={(e) => setLocalGovernment(e.target.value)}
                                        placeholder="e.g. Alimosho LG"
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">Approving LG Wakil *</Label>
                                    <Input
                                        required
                                        value={walkinWakilName}
                                        onChange={(e) => setWalkinWakilName(e.target.value)}
                                        placeholder="Name of approving LG Wakil"
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">Exit Type *</Label>
                                    <select
                                        value={exitType}
                                        onChange={(e) => setExitType(e.target.value as "TEMPORARY" | "FINAL_EXIT")}
                                        className="w-full h-9 rounded-xl border border-gray-300 bg-white px-3 text-xs"
                                    >
                                        <option value="TEMPORARY">Temporary Exit (Returning)</option>
                                        <option value="FINAL_EXIT">Final Camp Exit</option>
                                    </select>
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">Reason for Exit *</Label>
                                    <select
                                        value={reason}
                                        onChange={(e) => setReason(e.target.value)}
                                        className="w-full h-9 rounded-xl border border-gray-300 bg-white px-3 text-xs"
                                    >
                                        <option value="Official Assignment">Official Assignment</option>
                                        <option value="Medical Attention / Pharmacy">Medical Attention / Pharmacy</option>
                                        <option value="Urgent Family Matter">Urgent Family Matter</option>
                                        <option value="ATM / Bank / Logistics">ATM / Bank / Logistics</option>
                                        <option value="Camp Procurement">Camp Procurement / Market</option>
                                        <option value="Early Departure / Final Exit">Early Departure / Final Exit</option>
                                        <option value="Other">Other</option>
                                    </select>
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">Destination *</Label>
                                    <Input
                                        required
                                        value={destination}
                                        onChange={(e) => setDestination(e.target.value)}
                                        placeholder="e.g. General Hospital / Town"
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>

                                {exitType === "TEMPORARY" && (
                                    <div className="space-y-1 sm:col-span-2">
                                        <Label className="text-xs font-bold text-gray-700">Expected Absence Duration *</Label>
                                        <select
                                            value={expectedHours}
                                            onChange={(e) => setExpectedHours(e.target.value)}
                                            className="w-full h-9 rounded-xl border border-gray-300 bg-white px-3 text-xs"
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

                                <div className="space-y-1 sm:col-span-2">
                                    <Label className="text-xs font-bold text-gray-700">Gate Notes</Label>
                                    <Textarea
                                        value={notes}
                                        onChange={(e) => setNotes(e.target.value)}
                                        placeholder="Vehicle plate number, accompanying officers, etc."
                                        rows={2}
                                        className="text-xs rounded-xl"
                                    />
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-3 pt-3 border-t">
                                <Button type="button" variant="outline" onClick={() => setShowCreateModal(false)} className="rounded-xl text-xs h-9 font-semibold">
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold h-9"
                                >
                                    {isSubmitting ? "Issuing..." : "Issue Official Exit Permit"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </DashboardLayout>
    )
}
