"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
    ArrowLeft,
    AlertTriangle,
    Search,
    RefreshCw,
    CreditCard,
    Users,
    Layers,
    HeartHandshake,
    History,
    CheckCircle2,
    Wrench,
    Mail,
    Trash2,
    UserPlus,
    IdCard,
    Loader2,
    Download,
    ChevronDown,
    ChevronUp,
    SlidersHorizontal,
    Link2,
} from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import {
    inspectPaystackRefAction,
    resolveIndividualReverifyPaystack,
    resolveIndividualManualPayment,
    resolveIndividualAdjustFeeOrStatus,
    resolveIndividualDeleteDuplicate,
    resolveBulkReverifyPaystack,
    resolveBulkManualActivate,
    resolveBulkUpdateSeat,
    resolveBulkLinkPendingDelegate,
    resolveBulkResendLinksAction,
    resolveSponsorReverifyPaystack,
    resolveSponsorManualActivate,
    resolveSponsorAssignSeat,
    resolveSponsorRevokeSeat,
    resolveSponsorAdjustSeats,
    resolveSponsorResendCodeAction,
} from "@/lib/actions/programme-payment-resolution"

interface OverviewData {
    programme: { id: string; title: string; amount: number }
    zones: { id: string; code: string; name: string }[]
    individuals: any[]
    bulkGroups: any[]
    sponsorPools: any[]
    anomalies: any[]
    auditLogs: any[]
}

function fmtNaira(n: number) {
    return `₦${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
}

function todayIsoDate() {
    return new Date().toISOString().slice(0, 10)
}

export function PaymentResolutionCenter({ initialData }: { initialData: OverviewData }) {
    const router = useRouter()
    const { programme, zones, individuals, bulkGroups, sponsorPools, anomalies, auditLogs } = initialData

    const [busyId, setBusyId] = useState<string | null>(null)
    const [activeTab, setActiveTab] = useState<string>(anomalies.length > 0 ? "anomalies" : "individual")

    // Search & filters
    const [indSearch, setIndSearch] = useState("")
    const [indStatus, setIndStatus] = useState("ALL_ISSUES")
    const [bulkSearch, setBulkSearch] = useState("")
    const [bulkStatus, setBulkStatus] = useState("ALL")
    const [poolSearch, setPoolSearch] = useState("")
    const [poolStatus, setPoolStatus] = useState("ALL")

    // Expanded accordions
    const [expandedBulkId, setExpandedBulkId] = useState<string | null>(null)
    const [expandedPoolId, setExpandedPoolId] = useState<string | null>(null)

    // Paystack Inspector state
    const [psRef, setPsRef] = useState("")
    const [psLoading, setPsLoading] = useState(false)
    const [psResult, setPsResult] = useState<any>(null)
    const [bindTargetType, setBindTargetType] = useState<"INDIVIDUAL" | "BULK" | "SPONSOR">("INDIVIDUAL")
    const [bindTargetId, setBindTargetId] = useState("")

    // Individual Manual Payment Modal
    const [manualInd, setManualInd] = useState<any>(null)
    const [manualAmt, setManualAmt] = useState("")
    const [manualMode, setManualMode] = useState<"ADD" | "SET">("ADD")
    const [manualDate, setManualDate] = useState(todayIsoDate())
    const [manualMethod, setManualMethod] = useState("Bank Transfer")
    const [manualRef, setManualRef] = useState("")
    const [manualReason, setManualReason] = useState("")

    // Individual Adjust Fee/Status Modal
    const [adjustInd, setAdjustInd] = useState<any>(null)
    const [adjLocked, setAdjLocked] = useState("")
    const [adjStatus, setAdjStatus] = useState("")
    const [adjWaiver, setAdjWaiver] = useState(false)
    const [adjZone, setAdjZone] = useState("")
    const [adjReason, setAdjReason] = useState("")

    // Bulk Manual Activate Modal
    const [activateBulk, setActivateBulk] = useState<any>(null)
    const [bulkActDate, setBulkActDate] = useState(todayIsoDate())
    const [bulkActRef, setBulkActRef] = useState("")
    const [bulkActAmt, setBulkActAmt] = useState("")
    const [bulkActReason, setBulkActReason] = useState("")

    // Bulk Edit Seat Modal
    const [editSeat, setEditSeat] = useState<any>(null)
    const [seatName, setSeatName] = useState("")
    const [seatEmail, setSeatEmail] = useState("")
    const [seatPhone, setSeatPhone] = useState("")
    const [seatState, setSeatState] = useState("")
    const [seatLga, setSeatLga] = useState("")
    const [seatZone, setSeatZone] = useState("")
    const [seatReason, setSeatReason] = useState("")

    // Bulk Link Pending Modal
    const [linkBulk, setLinkBulk] = useState<any>(null)
    const [linkRegId, setLinkRegId] = useState("")
    const [linkReason, setLinkReason] = useState("")

    // Sponsor Manual Activate Modal
    const [activatePool, setActivatePool] = useState<any>(null)
    const [poolActDate, setPoolActDate] = useState(todayIsoDate())
    const [poolActRef, setPoolActRef] = useState("")
    const [poolActAmt, setPoolActAmt] = useState("")
    const [poolActReason, setPoolActReason] = useState("")

    // Sponsor Assign Seat Modal
    const [assignPool, setAssignPool] = useState<any>(null)
    const [assignMode, setAssignMode] = useState<"EXISTING" | "NEW">("EXISTING")
    const [assignRegId, setAssignRegId] = useState("")
    const [assignName, setAssignName] = useState("")
    const [assignEmail, setAssignEmail] = useState("")
    const [assignPhone, setAssignPhone] = useState("")
    const [assignState, setAssignState] = useState("")
    const [assignZone, setAssignZone] = useState("")
    const [assignReason, setAssignReason] = useState("")

    // Sponsor Adjust Capacity Modal
    const [capPool, setCapPool] = useState<any>(null)
    const [capCount, setCapCount] = useState("")
    const [capReason, setCapReason] = useState("")

    const refreshData = () => {
        router.refresh()
        setTimeout(() => window.location.reload(), 350)
    }

    const pendingOrPartialIndividuals = useMemo(
        () => individuals.filter((i) => i.status === "PENDING_PAYMENT" || i.status === "PARTIALLY_PAID"),
        [individuals]
    )

    const filteredIndividuals = useMemo(() => {
        const q = indSearch.trim().toLowerCase()
        return individuals.filter((i) => {
            if (indStatus === "ALL_ISSUES") {
                if (i.status !== "PENDING_PAYMENT" && i.status !== "PARTIALLY_PAID") return false
            } else if (indStatus !== "ALL") {
                if (i.status !== indStatus) return false
            }
            if (q) {
                const hay = [i.name, i.email, i.phone, i.paymentReference, i.memberIdCode, i.state, i.zoneCode]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase()
                if (!hay.includes(q)) return false
            }
            return true
        })
    }, [individuals, indSearch, indStatus])

    const filteredBulks = useMemo(() => {
        const q = bulkSearch.trim().toLowerCase()
        return bulkGroups.filter((b) => {
            if (bulkStatus !== "ALL" && b.status !== bulkStatus) return false
            if (q) {
                const hay = [b.paymasterName, b.paymasterEmail, b.paymasterPhone, b.paymentRef, b.id]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase()
                if (!hay.includes(q)) return false
            }
            return true
        })
    }, [bulkGroups, bulkSearch, bulkStatus])

    const filteredPools = useMemo(() => {
        const q = poolSearch.trim().toLowerCase()
        return sponsorPools.filter((p) => {
            if (poolStatus !== "ALL" && p.status !== poolStatus) return false
            if (q) {
                const hay = [p.sponsorName, p.sponsorEmail, p.sponsorPhone, p.sponsorCode, p.paymentRef, p.id]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase()
                if (!hay.includes(q)) return false
            }
            return true
        })
    }, [sponsorPools, poolSearch, poolStatus])

    // Summary stats
    const indPendingCount = individuals.filter((i) => i.status === "PENDING_PAYMENT").length
    const indPartialCount = individuals.filter((i) => i.status === "PARTIALLY_PAID").length
    const bulkPendingCount = bulkGroups.filter((b) => b.status === "PENDING").length
    const poolPendingCount = sponsorPools.filter((p) => p.status === "PENDING").length

    // Handlers
    async function handleInspectPaystack(e: React.FormEvent) {
        e.preventDefault()
        if (!psRef.trim()) return
        setPsLoading(true)
        setPsResult(null)
        try {
            const res = await inspectPaystackRefAction(programme.id, psRef)
            if (res.success) {
                setPsResult(res)
            } else {
                toast.error(res.error || "Lookup failed")
            }
        } finally {
            setPsLoading(false)
        }
    }

    async function handleBindPaystackRef() {
        if (!psRef.trim() || !bindTargetId) {
            toast.error("Select a target record to bind this Paystack reference to.")
            return
        }
        setBusyId("bind-ps")
        try {
            let res: any
            if (bindTargetType === "INDIVIDUAL") {
                res = await resolveIndividualReverifyPaystack(bindTargetId, psRef.trim())
            } else if (bindTargetType === "BULK") {
                res = await resolveBulkReverifyPaystack(bindTargetId, psRef.trim())
            } else {
                res = await resolveSponsorReverifyPaystack(bindTargetId, psRef.trim())
            }
            if (res.success) {
                toast.success(res.message)
                refreshData()
            } else {
                toast.error(res.error || "Failed to bind reference")
            }
        } finally {
            setBusyId(null)
        }
    }

    async function runQuickReverify(targetType: "INDIVIDUAL" | "BULK" | "SPONSOR", targetId: string) {
        setBusyId(`rev-${targetId}`)
        try {
            let res: any
            if (targetType === "INDIVIDUAL") res = await resolveIndividualReverifyPaystack(targetId)
            else if (targetType === "BULK") res = await resolveBulkReverifyPaystack(targetId)
            else res = await resolveSponsorReverifyPaystack(targetId)

            if (res.success) {
                toast.success(res.message)
                refreshData()
            } else {
                toast.error(res.error || "Verification failed")
            }
        } finally {
            setBusyId(null)
        }
    }

    async function handleQuickPromotePaid(reg: any) {
        setBusyId(`fix-${reg.id}`)
        try {
            const res = await resolveIndividualAdjustFeeOrStatus({
                registrationId: reg.id,
                status: reg.amountPaid >= reg.expectedAmount ? "PAID" : "PARTIALLY_PAID",
                reason: "Auto-reconciled status mismatch with recorded amountPaid",
            })
            if (res.success) {
                toast.success("Status reconciled.")
                refreshData()
            } else {
                toast.error(res.error || "Failed to update status")
            }
        } finally {
            setBusyId(null)
        }
    }

    async function handleDeleteDuplicate(regId: string, name: string) {
        if (!confirm(`Delete duplicate unpaid registration for ${name}?`)) return
        setBusyId(`del-${regId}`)
        try {
            const res = await resolveIndividualDeleteDuplicate(regId, "Removed duplicate PENDING_PAYMENT registration")
            if (res.success) {
                toast.success(res.message)
                refreshData()
            } else {
                toast.error(res.error || "Delete failed")
            }
        } finally {
            setBusyId(null)
        }
    }

    async function submitManualIndividual(e: React.FormEvent) {
        e.preventDefault()
        if (!manualInd) return
        setBusyId("manual-ind")
        try {
            const res = await resolveIndividualManualPayment({
                registrationId: manualInd.id,
                amount: parseFloat(manualAmt || "0"),
                paymentDate: manualDate,
                paymentMethod: manualMethod,
                reference: manualRef,
                reason: manualReason,
                mode: manualMode,
            })
            if (res.success) {
                toast.success(res.message)
                setManualInd(null)
                refreshData()
            } else {
                toast.error(res.error || "Failed to record payment")
            }
        } finally {
            setBusyId(null)
        }
    }

    async function submitAdjustIndividual(e: React.FormEvent) {
        e.preventDefault()
        if (!adjustInd) return
        setBusyId("adj-ind")
        try {
            const res = await resolveIndividualAdjustFeeOrStatus({
                registrationId: adjustInd.id,
                lockedAmount: adjLocked.trim() === "" ? null : parseFloat(adjLocked),
                status: adjStatus as any,
                checkInWaiver: adjWaiver,
                campZoneId: adjZone || null,
                reason: adjReason,
            })
            if (res.success) {
                toast.success(res.message)
                setAdjustInd(null)
                refreshData()
            } else {
                toast.error(res.error || "Adjustment failed")
            }
        } finally {
            setBusyId(null)
        }
    }

    async function submitBulkManualActivate(e: React.FormEvent) {
        e.preventDefault()
        if (!activateBulk) return
        setBusyId("act-bulk")
        try {
            const res = await resolveBulkManualActivate({
                groupId: activateBulk.id,
                paymentDate: bulkActDate,
                reference: bulkActRef,
                amount: bulkActAmt ? parseFloat(bulkActAmt) : undefined,
                reason: bulkActReason,
            })
            if (res.success) {
                toast.success(res.message)
                setActivateBulk(null)
                refreshData()
            } else {
                toast.error(res.error || "Activation failed")
            }
        } finally {
            setBusyId(null)
        }
    }

    async function submitBulkSeatEdit(e: React.FormEvent) {
        e.preventDefault()
        if (!editSeat) return
        setBusyId("edit-seat")
        try {
            const res = await resolveBulkUpdateSeat({
                registrationId: editSeat.id,
                name: seatName,
                email: seatEmail,
                phone: seatPhone,
                state: seatState,
                lga: seatLga,
                campZoneId: seatZone || null,
                reason: seatReason || "Admin corrected seat details",
            })
            if (res.success) {
                toast.success(res.message)
                setEditSeat(null)
                refreshData()
            } else {
                toast.error(res.error || "Failed to update seat")
            }
        } finally {
            setBusyId(null)
        }
    }

    async function submitBulkLinkDelegate(e: React.FormEvent) {
        e.preventDefault()
        if (!linkBulk || !linkRegId) return
        setBusyId("link-bulk")
        try {
            const res = await resolveBulkLinkPendingDelegate({
                groupId: linkBulk.id,
                registrationId: linkRegId,
                reason: linkReason || "Linked pending delegate to paid bulk group",
            })
            if (res.success) {
                toast.success(res.message)
                setLinkBulk(null)
                refreshData()
            } else {
                toast.error(res.error || "Link failed")
            }
        } finally {
            setBusyId(null)
        }
    }

    async function submitSponsorManualActivate(e: React.FormEvent) {
        e.preventDefault()
        if (!activatePool) return
        setBusyId("act-pool")
        try {
            const res = await resolveSponsorManualActivate({
                poolId: activatePool.id,
                paymentDate: poolActDate,
                reference: poolActRef,
                amount: poolActAmt ? parseFloat(poolActAmt) : undefined,
                reason: poolActReason,
            })
            if (res.success) {
                toast.success(res.message)
                setActivatePool(null)
                refreshData()
            } else {
                toast.error(res.error || "Activation failed")
            }
        } finally {
            setBusyId(null)
        }
    }

    async function submitSponsorAssignSeat(e: React.FormEvent) {
        e.preventDefault()
        if (!assignPool) return
        setBusyId("assign-pool")
        try {
            const res = await resolveSponsorAssignSeat({
                poolId: assignPool.id,
                existingRegistrationId: assignMode === "EXISTING" ? assignRegId : undefined,
                name: assignMode === "NEW" ? assignName : undefined,
                email: assignMode === "NEW" ? assignEmail : undefined,
                phone: assignMode === "NEW" ? assignPhone : undefined,
                state: assignMode === "NEW" ? assignState : undefined,
                campZoneId: assignMode === "NEW" ? assignZone || null : undefined,
                reason: assignReason || "Admin assigned sponsor seat",
            })
            if (res.success) {
                toast.success(res.message)
                setAssignPool(null)
                refreshData()
            } else {
                toast.error(res.error || "Assignment failed")
            }
        } finally {
            setBusyId(null)
        }
    }

    async function handleRevokeSponsorSeat(poolId: string, registrationId: string, name: string) {
        if (!confirm(`Revoke sponsored seat from ${name}? This frees 1 seat in the pool.`)) return
        setBusyId(`revoke-${registrationId}`)
        try {
            const res = await resolveSponsorRevokeSeat({
                poolId,
                registrationId,
                reason: "Admin revoked seat for reassignment",
            })
            if (res.success) {
                toast.success(res.message)
                refreshData()
            } else {
                toast.error(res.error || "Revoke failed")
            }
        } finally {
            setBusyId(null)
        }
    }

    async function submitSponsorAdjustCap(e: React.FormEvent) {
        e.preventDefault()
        if (!capPool) return
        setBusyId("cap-pool")
        try {
            const res = await resolveSponsorAdjustSeats({
                poolId: capPool.id,
                newSeatCount: parseInt(capCount, 10),
                reason: capReason || "Adjusted pool seat capacity",
            })
            if (res.success) {
                toast.success(res.message)
                setCapPool(null)
                refreshData()
            } else {
                toast.error(res.error || "Adjustment failed")
            }
        } finally {
            setBusyId(null)
        }
    }

    function exportAuditCsv() {
        const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`
        const lines = [
            ["Date", "Admin", "Type", "Action", "Amount Delta (NGN)", "Reference", "Target ID", "Reason"].map(esc).join(","),
            ...auditLogs.map((a) =>
                [a.createdAt, a.adminName, a.targetType, a.action, a.amountDelta, a.paymentReference, a.targetId, a.reason]
                    .map(esc)
                    .join(",")
            ),
        ]
        const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" })
        const url = URL.createObjectURL(blob)
        const link = document.createElement("a")
        link.href = url
        link.download = `payment-resolution-audit-${programme.id.slice(0, 8)}.csv`
        link.click()
        URL.revokeObjectURL(url)
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="sm" asChild>
                        <Link href={`/dashboard/admin/programmes/${programme.id}/registrations`}>
                            <ArrowLeft className="w-4 h-4 mr-1.5" />
                            Back
                        </Link>
                    </Button>
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 flex items-center gap-2">
                            <Wrench className="w-6 h-6 text-emerald-700" />
                            Payment Resolution Center
                        </h1>
                        <p className="text-sm text-muted-foreground">{programme.title}</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" asChild>
                        <Link href={`/dashboard/admin/programmes/${programme.id}/tags`} target="_blank">
                            <IdCard className="w-4 h-4 mr-1.5 text-emerald-700" />
                            Bulk Print Tags
                        </Link>
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
                        <RefreshCw className="w-4 h-4 mr-1.5" />
                        Refresh
                    </Button>
                </div>
            </div>

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <Card className={anomalies.length > 0 ? "border-amber-300 bg-amber-50/40" : ""}>
                    <CardContent className="p-4">
                        <p className="text-xs font-semibold text-amber-800 uppercase">Detected Anomalies</p>
                        <p className="text-2xl font-black text-amber-700 mt-1">{anomalies.length}</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <p className="text-xs font-semibold text-muted-foreground uppercase">Individual Pending</p>
                        <p className="text-2xl font-black text-red-600 mt-1">{indPendingCount}</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <p className="text-xs font-semibold text-muted-foreground uppercase">Individual Partial</p>
                        <p className="text-2xl font-black text-amber-600 mt-1">{indPartialCount}</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <p className="text-xs font-semibold text-muted-foreground uppercase">Bulk Groups Pending</p>
                        <p className="text-2xl font-black text-blue-700 mt-1">
                            {bulkPendingCount} <span className="text-xs font-normal text-gray-400">/ {bulkGroups.length}</span>
                        </p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <p className="text-xs font-semibold text-muted-foreground uppercase">Sponsor Pools Pending</p>
                        <p className="text-2xl font-black text-purple-700 mt-1">
                            {poolPendingCount} <span className="text-xs font-normal text-gray-400">/ {sponsorPools.length}</span>
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Main Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
                <TabsList className="flex flex-wrap h-auto gap-1 bg-slate-100 p-1 rounded-xl">
                    <TabsTrigger value="anomalies" className="text-xs sm:text-sm font-semibold">
                        <AlertTriangle className="w-4 h-4 mr-1.5 text-amber-600" />
                        Anomalies ({anomalies.length})
                    </TabsTrigger>
                    <TabsTrigger value="inspector" className="text-xs sm:text-sm font-semibold">
                        <Search className="w-4 h-4 mr-1.5 text-emerald-700" />
                        Paystack Inspector
                    </TabsTrigger>
                    <TabsTrigger value="individual" className="text-xs sm:text-sm font-semibold">
                        <Users className="w-4 h-4 mr-1.5 text-blue-600" />
                        Individual ({individuals.length})
                    </TabsTrigger>
                    <TabsTrigger value="bulk" className="text-xs sm:text-sm font-semibold">
                        <Layers className="w-4 h-4 mr-1.5 text-indigo-600" />
                        Bulk Groups ({bulkGroups.length})
                    </TabsTrigger>
                    <TabsTrigger value="sponsor" className="text-xs sm:text-sm font-semibold">
                        <HeartHandshake className="w-4 h-4 mr-1.5 text-purple-600" />
                        Sponsor Pools ({sponsorPools.length})
                    </TabsTrigger>
                    <TabsTrigger value="audit" className="text-xs sm:text-sm font-semibold">
                        <History className="w-4 h-4 mr-1.5 text-gray-600" />
                        Audit Log ({auditLogs.length})
                    </TabsTrigger>
                </TabsList>

                {/* TAB 1: ANOMALIES */}
                <TabsContent value="anomalies" className="space-y-3">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg">Auto-Detected Payment Anomalies</CardTitle>
                            <CardDescription>
                                Stuck Paystack references, status mismatches (paid money still marked Pending), and duplicate unpaid rows.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-2.5">
                            {anomalies.length === 0 ? (
                                <div className="p-8 text-center text-emerald-700 bg-emerald-50 rounded-xl border border-emerald-200">
                                    <CheckCircle2 className="w-8 h-8 mx-auto mb-2" />
                                    <p className="font-bold">No payment anomalies detected!</p>
                                </div>
                            ) : (
                                anomalies.map((a) => {
                                    const matchedInd = a.targetType === "INDIVIDUAL" ? individuals.find((i) => i.id === a.targetId) : null
                                    return (
                                        <div
                                            key={a.id}
                                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border bg-white hover:bg-gray-50"
                                        >
                                            <div className="space-y-1 min-w-0">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <Badge variant={a.severity === "HIGH" ? "destructive" : "secondary"} className="text-[10px]">
                                                        {a.category.replace(/_/g, " ")}
                                                    </Badge>
                                                    <Badge variant="outline" className="text-[10px]">{a.targetType}</Badge>
                                                    <span className="font-bold text-sm text-gray-900 truncate">{a.title}</span>
                                                </div>
                                                <p className="text-xs text-gray-600">{a.detail}</p>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                                {a.paymentRef && (
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={busyId === `rev-${a.targetId}`}
                                                        onClick={() => runQuickReverify(a.targetType, a.targetId)}
                                                        className="h-8 text-xs border-emerald-600 text-emerald-700"
                                                    >
                                                        {busyId === `rev-${a.targetId}` ? (
                                                            <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
                                                        ) : (
                                                            <RefreshCw className="w-3.5 h-3.5 mr-1" />
                                                        )}
                                                        Verify Paystack
                                                    </Button>
                                                )}
                                                {(a.category === "PENDING_WITH_PAID_AMOUNT" || a.category === "PARTIAL_FULLY_PAID") && matchedInd && (
                                                    <Button
                                                        size="sm"
                                                        disabled={busyId === `fix-${matchedInd.id}`}
                                                        onClick={() => handleQuickPromotePaid(matchedInd)}
                                                        className="h-8 text-xs bg-emerald-700 hover:bg-emerald-800 text-white"
                                                    >
                                                        Fix Status Now
                                                    </Button>
                                                )}
                                                {a.category === "DUPLICATE_PENDING" && matchedInd && (
                                                    <Button
                                                        size="sm"
                                                        variant="destructive"
                                                        disabled={busyId === `del-${matchedInd.id}`}
                                                        onClick={() => handleDeleteDuplicate(matchedInd.id, matchedInd.name)}
                                                        className="h-8 text-xs"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5 mr-1" />
                                                        Delete Duplicate
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                    )
                                })
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* TAB 2: LIVE PAYSTACK INSPECTOR */}
                <TabsContent value="inspector" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg">Live Paystack Reference Inspector &amp; Binder</CardTitle>
                            <CardDescription>
                                Paste any Paystack transaction reference to inspect its live status and bind it to an Individual, Bulk Group, or Sponsor Pool.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <form onSubmit={handleInspectPaystack} className="flex flex-col sm:flex-row gap-2">
                                <Input
                                    value={psRef}
                                    onChange={(e) => setPsRef(e.target.value)}
                                    placeholder="Paste Paystack reference (e.g. TMC-..., BULK-..., or Paystack ref)"
                                    className="flex-1"
                                />
                                <Button type="submit" disabled={psLoading || !psRef.trim()} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                                    {psLoading ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <Search className="w-4 h-4 mr-1.5" />}
                                    Inspect Paystack
                                </Button>
                            </form>

                            {psResult && (
                                <div className="grid md:grid-cols-2 gap-4 pt-2">
                                    <Card className="border-emerald-200 bg-emerald-50/30">
                                        <CardHeader className="pb-2">
                                            <CardTitle className="text-sm uppercase tracking-wider text-emerald-800">Paystack Live Response</CardTitle>
                                        </CardHeader>
                                        <CardContent className="text-sm space-y-1.5">
                                            {psResult.paystack ? (
                                                <>
                                                    <p><strong>Status:</strong> <Badge className={psResult.paystack.status === "success" ? "bg-emerald-600" : "bg-red-600"}>{psResult.paystack.status}</Badge></p>
                                                    <p><strong>Amount:</strong> {fmtNaira(psResult.paystack.amount)} ({psResult.paystack.currency})</p>
                                                    <p><strong>Customer Email:</strong> {psResult.paystack.customerEmail}</p>
                                                    <p><strong>Paid At:</strong> {psResult.paystack.paidAt ? new Date(psResult.paystack.paidAt).toLocaleString() : "N/A"}</p>
                                                    <p><strong>Channel:</strong> {psResult.paystack.channel || "N/A"}</p>
                                                    <p><strong>Gateway Msg:</strong> {psResult.paystack.gatewayResponse || "N/A"}</p>
                                                </>
                                            ) : (
                                                <p className="text-red-600">{psResult.paystackError || "Reference not found on Paystack."}</p>
                                            )}
                                        </CardContent>
                                    </Card>

                                    <Card>
                                        <CardHeader className="pb-2">
                                            <CardTitle className="text-sm uppercase tracking-wider text-gray-600">Bind &amp; Reconcile to NITP Record</CardTitle>
                                        </CardHeader>
                                        <CardContent className="space-y-3 text-sm">
                                            <div className="text-xs text-gray-600">
                                                Local links found: <strong>{psResult.localLinks.registrations.length}</strong> individual,{" "}
                                                <strong>{psResult.localLinks.bulkGroups.length}</strong> bulk,{" "}
                                                <strong>{psResult.localLinks.sponsorPools.length}</strong> sponsor pool(s).
                                            </div>
                                            {psResult.paystack?.status === "success" && (
                                                <div className="space-y-2 border-t pt-3">
                                                    <Label className="text-xs">Bind this verified payment to:</Label>
                                                    <select
                                                        value={bindTargetType}
                                                        onChange={(e) => {
                                                            setBindTargetType(e.target.value as any)
                                                            setBindTargetId("")
                                                        }}
                                                        className="w-full h-9 border rounded-md px-2 text-sm bg-white"
                                                    >
                                                        <option value="INDIVIDUAL">Individual Registration</option>
                                                        <option value="BULK">Bulk Registration Group</option>
                                                        <option value="SPONSOR">Sponsorship Pool</option>
                                                    </select>

                                                    <select
                                                        value={bindTargetId}
                                                        onChange={(e) => setBindTargetId(e.target.value)}
                                                        className="w-full h-9 border rounded-md px-2 text-sm bg-white"
                                                    >
                                                        <option value="">-- Select target record --</option>
                                                        {bindTargetType === "INDIVIDUAL" &&
                                                            individuals.map((i) => (
                                                                <option key={i.id} value={i.id}>
                                                                    [{i.status}] {i.name} — {i.email} (Paid: {fmtNaira(i.amountPaid)})
                                                                </option>
                                                            ))}
                                                        {bindTargetType === "BULK" &&
                                                            bulkGroups.map((b) => (
                                                                <option key={b.id} value={b.id}>
                                                                    [{b.status}] {b.paymasterName} — {b.attendeeCount} seats ({fmtNaira(b.totalAmount)})
                                                                </option>
                                                            ))}
                                                        {bindTargetType === "SPONSOR" &&
                                                            sponsorPools.map((p) => (
                                                                <option key={p.id} value={p.id}>
                                                                    [{p.status}] {p.sponsorCode} — {p.sponsorName} ({p.seatCount} seats, {fmtNaira(p.totalAmount)})
                                                                </option>
                                                            ))}
                                                    </select>

                                                    <Button
                                                        type="button"
                                                        disabled={busyId === "bind-ps" || !bindTargetId}
                                                        onClick={handleBindPaystackRef}
                                                        className="w-full bg-emerald-700 hover:bg-emerald-800 text-white"
                                                    >
                                                        {busyId === "bind-ps" ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <Link2 className="w-4 h-4 mr-1.5" />}
                                                        Bind &amp; Reconcile Payment
                                                    </Button>
                                                </div>
                                            )}
                                        </CardContent>
                                    </Card>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* TAB 3: INDIVIDUAL REGISTRATIONS */}
                <TabsContent value="individual" className="space-y-3">
                    <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <Input
                                value={indSearch}
                                onChange={(e) => setIndSearch(e.target.value)}
                                placeholder="Search individual by name, email, phone, payment ref, member ID..."
                                className="pl-9"
                            />
                        </div>
                        <select
                            value={indStatus}
                            onChange={(e) => setIndStatus(e.target.value)}
                            className="h-10 border rounded-md px-3 text-sm bg-white"
                        >
                            <option value="ALL_ISSUES">Pending &amp; Partial Only ({indPendingCount + indPartialCount})</option>
                            <option value="PENDING_PAYMENT">Pending Payment ({indPendingCount})</option>
                            <option value="PARTIALLY_PAID">Partially Paid ({indPartialCount})</option>
                            <option value="PAID">Paid</option>
                            <option value="ALL">All ({individuals.length})</option>
                        </select>
                    </div>

                    <div className="space-y-2">
                        {filteredIndividuals.slice(0, 120).map((ind) => {
                            const balance = Math.max(0, ind.expectedAmount - ind.amountPaid)
                            return (
                                <Card key={ind.id} className="hover:border-emerald-300 transition-colors">
                                    <CardContent className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                        <div className="space-y-1 min-w-0">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="font-bold text-sm text-gray-900">{ind.name}</span>
                                                <Badge
                                                    className={
                                                        ind.status === "PAID" || ind.status === "ATTENDED"
                                                            ? "bg-emerald-600 text-[10px]"
                                                            : ind.status === "PARTIALLY_PAID"
                                                            ? "bg-amber-600 text-[10px]"
                                                            : "bg-red-600 text-[10px]"
                                                    }
                                                >
                                                    {ind.status}
                                                </Badge>
                                                {ind.zoneCode && <Badge variant="outline" className="text-[10px]">{ind.zoneCode}</Badge>}
                                                {ind.checkInWaiver && <Badge className="bg-amber-100 text-amber-900 text-[10px]">WAIVED</Badge>}
                                                {ind.bulkGroupId && <Badge variant="secondary" className="text-[10px]">BULK</Badge>}
                                                {ind.sponsorPoolId && <Badge variant="secondary" className="text-[10px]">SPONSORED</Badge>}
                                            </div>
                                            <p className="text-xs text-gray-600">
                                                {ind.email} • {ind.phone || "No phone"} • {ind.state || "No state"}
                                            </p>
                                            <p className="text-xs text-gray-700">
                                                Paid: <strong className="text-emerald-700">{fmtNaira(ind.amountPaid)}</strong> / Expected:{" "}
                                                <strong>{fmtNaira(ind.expectedAmount)}</strong>
                                                {balance > 0 && <span className="text-red-600 font-semibold"> (Bal: {fmtNaira(balance)})</span>}
                                                {ind.paymentReference && (
                                                    <span className="ml-2 font-mono text-[11px] text-gray-500">REF: {ind.paymentReference}</span>
                                                )}
                                            </p>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                            {ind.paymentReference && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-8 text-xs"
                                                    disabled={busyId === `rev-${ind.id}`}
                                                    onClick={() => runQuickReverify("INDIVIDUAL", ind.id)}
                                                >
                                                    {busyId === `rev-${ind.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <RefreshCw className="w-3.5 h-3.5 mr-1" />}
                                                    Re-Verify
                                                </Button>
                                            )}
                                            <Button
                                                size="sm"
                                                className="h-8 text-xs bg-emerald-700 hover:bg-emerald-800 text-white"
                                                onClick={() => {
                                                    setManualInd(ind)
                                                    setManualAmt(String(balance > 0 ? balance : ind.expectedAmount))
                                                    setManualMode("ADD")
                                                    setManualDate(todayIsoDate())
                                                    setManualMethod("Bank Transfer")
                                                    setManualRef("")
                                                    setManualReason("")
                                                }}
                                            >
                                                <CreditCard className="w-3.5 h-3.5 mr-1" />
                                                Record Payment
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                className="h-8 text-xs"
                                                onClick={() => {
                                                    setAdjustInd(ind)
                                                    setAdjLocked(ind.lockedAmount !== null ? String(ind.lockedAmount) : "")
                                                    setAdjStatus(ind.status)
                                                    setAdjWaiver(Boolean(ind.checkInWaiver))
                                                    setAdjZone(ind.campZoneId || "")
                                                    setAdjReason("")
                                                }}
                                            >
                                                <SlidersHorizontal className="w-3.5 h-3.5 mr-1" />
                                                Adjust
                                            </Button>
                                            <Button size="sm" variant="ghost" className="h-8 text-xs" asChild>
                                                <Link href={`/programmes/registrations/${ind.id}/tag`} target="_blank">
                                                    <IdCard className="w-3.5 h-3.5 mr-1 text-emerald-700" />
                                                    Tag
                                                </Link>
                                            </Button>
                                            {ind.status === "PENDING_PAYMENT" && ind.amountPaid === 0 && (
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-8 text-xs text-red-600 hover:text-red-700"
                                                    onClick={() => handleDeleteDuplicate(ind.id, ind.name)}
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </Button>
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                            )
                        })}
                        {filteredIndividuals.length > 120 && (
                            <p className="text-xs text-center text-muted-foreground py-2">
                                Showing first 120 of {filteredIndividuals.length} matches. Narrow your search to see specific delegates.
                            </p>
                        )}
                    </div>
                </TabsContent>

                {/* TAB 4: BULK DELEGATION GROUPS */}
                <TabsContent value="bulk" className="space-y-3">
                    <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <Input
                                value={bulkSearch}
                                onChange={(e) => setBulkSearch(e.target.value)}
                                placeholder="Search bulk paymaster name, email, phone, or ref..."
                                className="pl-9"
                            />
                        </div>
                        <select
                            value={bulkStatus}
                            onChange={(e) => setBulkStatus(e.target.value)}
                            className="h-10 border rounded-md px-3 text-sm bg-white"
                        >
                            <option value="ALL">All Bulk Groups ({bulkGroups.length})</option>
                            <option value="PENDING">Pending ({bulkPendingCount})</option>
                            <option value="PAID">Paid ({bulkGroups.length - bulkPendingCount})</option>
                        </select>
                    </div>

                    <div className="space-y-2.5">
                        {filteredBulks.map((bg) => {
                            const isOpen = expandedBulkId === bg.id
                            return (
                                <Card key={bg.id} className={bg.status === "PENDING" ? "border-amber-200" : ""}>
                                    <CardContent className="p-4 space-y-3">
                                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                            <div className="space-y-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-bold text-gray-900">{bg.paymasterName}</span>
                                                    <Badge className={bg.status === "PAID" ? "bg-emerald-600" : "bg-amber-600"}>
                                                        {bg.status}
                                                    </Badge>
                                                    <Badge variant="outline">{bg.attendeeCount} seats ({bg.seats.length} rows)</Badge>
                                                </div>
                                                <p className="text-xs text-gray-600">
                                                    {bg.paymasterEmail} • {bg.paymasterPhone || "No phone"} • Total:{" "}
                                                    <strong>{fmtNaira(bg.totalAmount)}</strong> ({fmtNaira(bg.amountPerAttendee)}/seat)
                                                </p>
                                                {bg.paymentRef && (
                                                    <p className="text-[11px] font-mono text-gray-500">REF: {bg.paymentRef}</p>
                                                )}
                                            </div>

                                            <div className="flex flex-wrap items-center gap-1.5">
                                                {bg.paymentRef && bg.status !== "PAID" && (
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-8 text-xs border-emerald-600 text-emerald-700"
                                                        disabled={busyId === `rev-${bg.id}`}
                                                        onClick={() => runQuickReverify("BULK", bg.id)}
                                                    >
                                                        <RefreshCw className="w-3.5 h-3.5 mr-1" />
                                                        Verify Paystack
                                                    </Button>
                                                )}
                                                {bg.status !== "PAID" && (
                                                    <Button
                                                        size="sm"
                                                        className="h-8 text-xs bg-emerald-700 hover:bg-emerald-800 text-white"
                                                        onClick={() => {
                                                            setActivateBulk(bg)
                                                            setBulkActDate(todayIsoDate())
                                                            setBulkActRef(bg.paymentRef || "")
                                                            setBulkActAmt(String(bg.totalAmount))
                                                            setBulkActReason("")
                                                        }}
                                                    >
                                                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                                        Activate (Manual)
                                                    </Button>
                                                )}
                                                {bg.status === "PAID" && (
                                                    <>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-8 text-xs"
                                                            onClick={() => {
                                                                setLinkBulk(bg)
                                                                setLinkRegId("")
                                                                setLinkReason("")
                                                            }}
                                                        >
                                                            <UserPlus className="w-3.5 h-3.5 mr-1" />
                                                            Link Pending Delegate
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-8 text-xs"
                                                            onClick={async () => {
                                                                const r = await resolveBulkResendLinksAction(bg.id)
                                                                if (r.success) toast.success("Bulk claim links sent!")
                                                                else toast.error(r.error || "Failed to send links")
                                                            }}
                                                        >
                                                            <Mail className="w-3.5 h-3.5 mr-1" />
                                                            Resend Links
                                                        </Button>
                                                    </>
                                                )}
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-8 text-xs"
                                                    onClick={() => setExpandedBulkId(isOpen ? null : bg.id)}
                                                >
                                                    Seats ({bg.seats.length})
                                                    {isOpen ? <ChevronUp className="w-3.5 h-3.5 ml-1" /> : <ChevronDown className="w-3.5 h-3.5 ml-1" />}
                                                </Button>
                                            </div>
                                        </div>

                                        {isOpen && (
                                            <div className="border-t pt-3 space-y-1.5">
                                                {bg.seats.length === 0 ? (
                                                    <p className="text-xs text-muted-foreground">No delegate seat rows linked yet.</p>
                                                ) : (
                                                    bg.seats.map((s: any, idx: number) => (
                                                        <div
                                                            key={s.id}
                                                            className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-gray-50 text-xs"
                                                        >
                                                            <div>
                                                                <span className="font-bold">#{idx + 1} {s.name}</span>{" "}
                                                                <span className="text-gray-500">({s.email})</span>{" "}
                                                                <Badge variant="outline" className="text-[10px]">{s.status}</Badge>
                                                                {s.state && <span className="ml-1 text-emerald-700">{s.state}</span>}
                                                            </div>
                                                            <Button
                                                                size="sm"
                                                                variant="outline"
                                                                className="h-7 text-[11px]"
                                                                onClick={() => {
                                                                    setEditSeat(s)
                                                                    setSeatName(s.name)
                                                                    setSeatEmail(s.email)
                                                                    setSeatPhone(s.phone || "")
                                                                    setSeatState(s.state || "")
                                                                    setSeatLga(s.lga || "")
                                                                    setSeatZone(s.campZoneId || "")
                                                                    setSeatReason("")
                                                                }}
                                                            >
                                                                Edit / Swap Delegate
                                                            </Button>
                                                        </div>
                                                    ))
                                                )}
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>
                            )
                        })}
                    </div>
                </TabsContent>

                {/* TAB 5: SPONSORSHIP POOLS */}
                <TabsContent value="sponsor" className="space-y-3">
                    <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <Input
                                value={poolSearch}
                                onChange={(e) => setPoolSearch(e.target.value)}
                                placeholder="Search sponsor name, email, SP-code, or payment ref..."
                                className="pl-9"
                            />
                        </div>
                        <select
                            value={poolStatus}
                            onChange={(e) => setPoolStatus(e.target.value)}
                            className="h-10 border rounded-md px-3 text-sm bg-white"
                        >
                            <option value="ALL">All Sponsor Pools ({sponsorPools.length})</option>
                            <option value="PENDING">Pending ({poolPendingCount})</option>
                            <option value="PAID">Paid ({sponsorPools.length - poolPendingCount})</option>
                        </select>
                    </div>

                    <div className="space-y-2.5">
                        {filteredPools.map((sp) => {
                            const isOpen = expandedPoolId === sp.id
                            const remaining = Math.max(0, sp.seatCount - sp.seatsClaimed)
                            return (
                                <Card key={sp.id} className={sp.status === "PENDING" ? "border-purple-200" : ""}>
                                    <CardContent className="p-4 space-y-3">
                                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                            <div className="space-y-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-bold text-gray-900">{sp.sponsorName}</span>
                                                    <Badge className="font-mono bg-purple-700 text-white">{sp.sponsorCode}</Badge>
                                                    <Badge className={sp.status === "PAID" ? "bg-emerald-600" : "bg-amber-600"}>
                                                        {sp.status}
                                                    </Badge>
                                                    <Badge variant="outline">
                                                        {sp.seatsClaimed} / {sp.seatCount} claimed ({remaining} left)
                                                    </Badge>
                                                </div>
                                                <p className="text-xs text-gray-600">
                                                    {sp.sponsorEmail} • {sp.sponsorPhone || "No phone"} • Total:{" "}
                                                    <strong>{fmtNaira(sp.totalAmount)}</strong> ({fmtNaira(sp.amountPerSeat)}/seat)
                                                </p>
                                                {sp.paymentRef && (
                                                    <p className="text-[11px] font-mono text-gray-500">REF: {sp.paymentRef}</p>
                                                )}
                                            </div>

                                            <div className="flex flex-wrap items-center gap-1.5">
                                                {sp.paymentRef && sp.status !== "PAID" && (
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-8 text-xs border-emerald-600 text-emerald-700"
                                                        disabled={busyId === `rev-${sp.id}`}
                                                        onClick={() => runQuickReverify("SPONSOR", sp.id)}
                                                    >
                                                        <RefreshCw className="w-3.5 h-3.5 mr-1" />
                                                        Verify Paystack
                                                    </Button>
                                                )}
                                                {sp.status !== "PAID" && (
                                                    <Button
                                                        size="sm"
                                                        className="h-8 text-xs bg-emerald-700 hover:bg-emerald-800 text-white"
                                                        onClick={() => {
                                                            setActivatePool(sp)
                                                            setPoolActDate(todayIsoDate())
                                                            setPoolActRef(sp.paymentRef || "")
                                                            setPoolActAmt(String(sp.totalAmount))
                                                            setPoolActReason("")
                                                        }}
                                                    >
                                                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                                        Activate Pool
                                                    </Button>
                                                )}
                                                {sp.status === "PAID" && remaining > 0 && (
                                                    <Button
                                                        size="sm"
                                                        className="h-8 text-xs bg-purple-700 hover:bg-purple-800 text-white"
                                                        onClick={() => {
                                                            setAssignPool(sp)
                                                            setAssignMode("EXISTING")
                                                            setAssignRegId("")
                                                            setAssignName("")
                                                            setAssignEmail("")
                                                            setAssignPhone("")
                                                            setAssignState("")
                                                            setAssignZone("")
                                                            setAssignReason("")
                                                        }}
                                                    >
                                                        <UserPlus className="w-3.5 h-3.5 mr-1" />
                                                        Assign Seat
                                                    </Button>
                                                )}
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-8 text-xs"
                                                    onClick={() => {
                                                        setCapPool(sp)
                                                        setCapCount(String(sp.seatCount))
                                                        setCapReason("")
                                                    }}
                                                >
                                                    Adjust Seats
                                                </Button>
                                                {sp.status === "PAID" && (
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-8 text-xs"
                                                        onClick={async () => {
                                                            const r = await resolveSponsorResendCodeAction(sp.id)
                                                            if (r.success) toast.success(`Resent code ${sp.sponsorCode} to sponsor!`)
                                                            else toast.error(r.error || "Failed to send email")
                                                        }}
                                                    >
                                                        <Mail className="w-3.5 h-3.5 mr-1" />
                                                        Resend Code
                                                    </Button>
                                                )}
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-8 text-xs"
                                                    onClick={() => setExpandedPoolId(isOpen ? null : sp.id)}
                                                >
                                                    Claims ({sp.claims.length})
                                                    {isOpen ? <ChevronUp className="w-3.5 h-3.5 ml-1" /> : <ChevronDown className="w-3.5 h-3.5 ml-1" />}
                                                </Button>
                                            </div>
                                        </div>

                                        {isOpen && (
                                            <div className="border-t pt-3 space-y-1.5">
                                                {sp.claims.length === 0 ? (
                                                    <p className="text-xs text-muted-foreground">No seats claimed yet in this pool.</p>
                                                ) : (
                                                    sp.claims.map((c: any, idx: number) => (
                                                        <div
                                                            key={c.id}
                                                            className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-gray-50 text-xs"
                                                        >
                                                            <div>
                                                                <span className="font-bold">#{idx + 1} {c.name}</span>{" "}
                                                                <span className="text-gray-500">({c.email})</span>{" "}
                                                                <Badge variant="outline" className="text-[10px]">{c.status}</Badge>
                                                            </div>
                                                            <Button
                                                                size="sm"
                                                                variant="ghost"
                                                                className="h-7 text-[11px] text-red-600 hover:bg-red-50"
                                                                disabled={busyId === `revoke-${c.id}`}
                                                                onClick={() => handleRevokeSponsorSeat(sp.id, c.id, c.name)}
                                                            >
                                                                Revoke Seat
                                                            </Button>
                                                        </div>
                                                    ))
                                                )}
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>
                            )
                        })}
                    </div>
                </TabsContent>

                {/* TAB 6: AUDIT LOG */}
                <TabsContent value="audit" className="space-y-3">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle className="text-lg">Payment Resolution Audit Log</CardTitle>
                                <CardDescription>Every manual payment override, Paystack bind, and seat adjustment is logged here.</CardDescription>
                            </div>
                            <Button variant="outline" size="sm" onClick={exportAuditCsv} disabled={auditLogs.length === 0}>
                                <Download className="w-4 h-4 mr-1.5" />
                                Export CSV
                            </Button>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            {auditLogs.length === 0 ? (
                                <p className="text-sm text-muted-foreground text-center py-8">No resolution actions recorded yet.</p>
                            ) : (
                                auditLogs.map((log) => (
                                    <div key={log.id} className="p-3 rounded-xl border bg-gray-50/70 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div className="space-y-0.5">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <Badge variant="outline" className="text-[10px]">{log.targetType}</Badge>
                                                <Badge className="bg-emerald-700 text-[10px]">{log.action}</Badge>
                                                <span className="font-bold text-gray-800">{log.adminName}</span>
                                                {log.amountDelta !== 0 && (
                                                    <span className="font-bold text-emerald-700">
                                                        ({log.amountDelta > 0 ? "+" : ""}{fmtNaira(log.amountDelta)})
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-gray-600">{log.reason}</p>
                                            {log.paymentReference && (
                                                <p className="font-mono text-[10px] text-gray-500">REF: {log.paymentReference}</p>
                                            )}
                                        </div>
                                        <span className="text-[11px] text-gray-400 shrink-0">
                                            {log.createdAt ? new Date(log.createdAt).toLocaleString() : ""}
                                        </span>
                                    </div>
                                ))
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            {/* MODAL: Individual Manual Payment */}
            <Dialog open={!!manualInd} onOpenChange={(o) => !o && setManualInd(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Record Manual / Offline Payment</DialogTitle>
                        <DialogDescription>
                            {manualInd?.name} ({manualInd?.email}) — Currently paid: {fmtNaira(manualInd?.amountPaid || 0)}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitManualIndividual} className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <Label>Mode</Label>
                                <select
                                    value={manualMode}
                                    onChange={(e) => setManualMode(e.target.value as any)}
                                    className="w-full h-9 border rounded-md px-2 text-sm"
                                >
                                    <option value="ADD">Add to Paid (Top-Up)</option>
                                    <option value="SET">Set Exact Total Paid</option>
                                </select>
                            </div>
                            <div>
                                <Label>Amount (NGN) *</Label>
                                <Input type="number" step="0.01" required value={manualAmt} onChange={(e) => setManualAmt(e.target.value)} />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <Label>Date of Payment *</Label>
                                <Input type="date" required value={manualDate} onChange={(e) => setManualDate(e.target.value)} />
                            </div>
                            <div>
                                <Label>Payment Method</Label>
                                <select
                                    value={manualMethod}
                                    onChange={(e) => setManualMethod(e.target.value)}
                                    className="w-full h-9 border rounded-md px-2 text-sm"
                                >
                                    <option value="Bank Transfer">Bank Transfer</option>
                                    <option value="Cash">Cash</option>
                                    <option value="POS">POS</option>
                                    <option value="Paystack Manual">Paystack Manual</option>
                                </select>
                            </div>
                        </div>
                        <div>
                            <Label>Receipt / Bank Reference</Label>
                            <Input value={manualRef} onChange={(e) => setManualRef(e.target.value)} placeholder="Optional — auto-generated if blank" />
                        </div>
                        <div>
                            <Label>Audit Reason *</Label>
                            <Input required value={manualReason} onChange={(e) => setManualReason(e.target.value)} placeholder="e.g. Confirmed GTBank transfer alert from delegate" />
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setManualInd(null)}>Cancel</Button>
                            <Button type="submit" disabled={busyId === "manual-ind"} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                                {busyId === "manual-ind" ? "Saving..." : "Save Payment"}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* MODAL: Individual Adjust Fee/Status */}
            <Dialog open={!!adjustInd} onOpenChange={(o) => !o && setAdjustInd(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Adjust Registration Fee, Status &amp; Zone</DialogTitle>
                        <DialogDescription>{adjustInd?.name} ({adjustInd?.email})</DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitAdjustIndividual} className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <Label>Locked Fee (NGN)</Label>
                                <Input
                                    type="number"
                                    step="0.01"
                                    value={adjLocked}
                                    onChange={(e) => setAdjLocked(e.target.value)}
                                    placeholder={`Default: ${programme.amount}`}
                                />
                            </div>
                            <div>
                                <Label>Status</Label>
                                <select value={adjStatus} onChange={(e) => setAdjStatus(e.target.value)} className="w-full h-9 border rounded-md px-2 text-sm">
                                    <option value="PAID">PAID</option>
                                    <option value="PARTIALLY_PAID">PARTIALLY_PAID</option>
                                    <option value="PENDING_PAYMENT">PENDING_PAYMENT</option>
                                    <option value="REGISTERED">REGISTERED</option>
                                    <option value="ATTENDED">ATTENDED</option>
                                </select>
                            </div>
                        </div>
                        <div>
                            <Label>Camp Zone</Label>
                            <select value={adjZone} onChange={(e) => setAdjZone(e.target.value)} className="w-full h-9 border rounded-md px-2 text-sm">
                                <option value="">Unassigned</option>
                                {zones.map((z) => (
                                    <option key={z.id} value={z.id}>{z.code} — {z.name}</option>
                                ))}
                            </select>
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={adjWaiver} onChange={(e) => setAdjWaiver(e.target.checked)} />
                            <span>Grant Check-In Payment Waiver</span>
                        </label>
                        <div>
                            <Label>Audit Reason *</Label>
                            <Input required value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="e.g. Honored early-bird rate / approved waiver" />
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setAdjustInd(null)}>Cancel</Button>
                            <Button type="submit" disabled={busyId === "adj-ind"} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                                Save Changes
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* MODAL: Bulk Manual Activate */}
            <Dialog open={!!activateBulk} onOpenChange={(o) => !o && setActivateBulk(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Activate Bulk Group (Manual / Bank Transfer)</DialogTitle>
                        <DialogDescription>
                            {activateBulk?.paymasterName} — {activateBulk?.attendeeCount} seats ({fmtNaira(activateBulk?.totalAmount || 0)})
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitBulkManualActivate} className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <Label>Amount Received (NGN)</Label>
                                <Input type="number" step="0.01" value={bulkActAmt} onChange={(e) => setBulkActAmt(e.target.value)} />
                            </div>
                            <div>
                                <Label>Date of Payment *</Label>
                                <Input type="date" required value={bulkActDate} onChange={(e) => setBulkActDate(e.target.value)} />
                            </div>
                        </div>
                        <div>
                            <Label>Bank / Transfer Reference</Label>
                            <Input value={bulkActRef} onChange={(e) => setBulkActRef(e.target.value)} placeholder="Optional receipt reference" />
                        </div>
                        <div>
                            <Label>Audit Reason *</Label>
                            <Input required value={bulkActReason} onChange={(e) => setBulkActReason(e.target.value)} placeholder="e.g. Confirmed state treasury transfer" />
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setActivateBulk(null)}>Cancel</Button>
                            <Button type="submit" disabled={busyId === "act-bulk"} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                                Activate Bulk Group
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* MODAL: Bulk Edit/Swap Seat */}
            <Dialog open={!!editSeat} onOpenChange={(o) => !o && setEditSeat(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Edit / Reassign Bulk Delegate Seat</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={submitBulkSeatEdit} className="space-y-3">
                        <div>
                            <Label>Delegate Full Name *</Label>
                            <Input required value={seatName} onChange={(e) => setSeatName(e.target.value)} />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <Label>Email *</Label>
                                <Input type="email" required value={seatEmail} onChange={(e) => setSeatEmail(e.target.value)} />
                            </div>
                            <div>
                                <Label>Phone</Label>
                                <Input value={seatPhone} onChange={(e) => setSeatPhone(e.target.value)} />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <Label>State</Label>
                                <Input value={seatState} onChange={(e) => setSeatState(e.target.value)} />
                            </div>
                            <div>
                                <Label>LGA</Label>
                                <Input value={seatLga} onChange={(e) => setSeatLga(e.target.value)} />
                            </div>
                        </div>
                        <div>
                            <Label>Camp Zone</Label>
                            <select value={seatZone} onChange={(e) => setSeatZone(e.target.value)} className="w-full h-9 border rounded-md px-2 text-sm">
                                <option value="">Unassigned</option>
                                {zones.map((z) => (
                                    <option key={z.id} value={z.id}>{z.code} — {z.name}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <Label>Reason</Label>
                            <Input value={seatReason} onChange={(e) => setSeatReason(e.target.value)} placeholder="e.g. Replaced attendee per paymaster request" />
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setEditSeat(null)}>Cancel</Button>
                            <Button type="submit" disabled={busyId === "edit-seat"} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                                Save Seat
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* MODAL: Link Pending Delegate to Paid Bulk Group */}
            <Dialog open={!!linkBulk} onOpenChange={(o) => !o && setLinkBulk(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Link Pending Delegate to Bulk Group</DialogTitle>
                        <DialogDescription>Upgrade an existing unpaid registration into {linkBulk?.paymasterName}&apos;s paid bulk group.</DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitBulkLinkDelegate} className="space-y-3">
                        <div>
                            <Label>Select Pending Delegate *</Label>
                            <select required value={linkRegId} onChange={(e) => setLinkRegId(e.target.value)} className="w-full h-9 border rounded-md px-2 text-sm">
                                <option value="">-- Select pending registration --</option>
                                {pendingOrPartialIndividuals.map((i) => (
                                    <option key={i.id} value={i.id}>{i.name} — {i.email} ({i.status})</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <Label>Reason</Label>
                            <Input value={linkReason} onChange={(e) => setLinkReason(e.target.value)} placeholder="e.g. Delegate registered individually before bulk payment" />
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setLinkBulk(null)}>Cancel</Button>
                            <Button type="submit" disabled={busyId === "link-bulk"} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                                Link &amp; Mark Paid
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* MODAL: Sponsor Manual Activate */}
            <Dialog open={!!activatePool} onOpenChange={(o) => !o && setActivatePool(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Activate Sponsor Pool ({activatePool?.sponsorCode})</DialogTitle>
                        <DialogDescription>
                            {activatePool?.sponsorName} — {activatePool?.seatCount} seats ({fmtNaira(activatePool?.totalAmount || 0)})
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitSponsorManualActivate} className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <Label>Amount Received (NGN)</Label>
                                <Input type="number" step="0.01" value={poolActAmt} onChange={(e) => setPoolActAmt(e.target.value)} />
                            </div>
                            <div>
                                <Label>Date of Payment *</Label>
                                <Input type="date" required value={poolActDate} onChange={(e) => setPoolActDate(e.target.value)} />
                            </div>
                        </div>
                        <div>
                            <Label>Bank / Transfer Reference</Label>
                            <Input value={poolActRef} onChange={(e) => setPoolActRef(e.target.value)} placeholder="Optional receipt reference" />
                        </div>
                        <div>
                            <Label>Audit Reason *</Label>
                            <Input required value={poolActReason} onChange={(e) => setPoolActReason(e.target.value)} placeholder="e.g. Confirmed sponsor bank transfer" />
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setActivatePool(null)}>Cancel</Button>
                            <Button type="submit" disabled={busyId === "act-pool"} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                                Activate Sponsor Pool
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* MODAL: Sponsor Assign Seat */}
            <Dialog open={!!assignPool} onOpenChange={(o) => !o && setAssignPool(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Assign Seat from {assignPool?.sponsorCode}</DialogTitle>
                        <DialogDescription>
                            Sponsor: {assignPool?.sponsorName} ({Math.max(0, (assignPool?.seatCount || 0) - (assignPool?.seatsClaimed || 0))} seat(s) left)
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitSponsorAssignSeat} className="space-y-3">
                        <div className="flex gap-2">
                            <Button type="button" size="sm" variant={assignMode === "EXISTING" ? "default" : "outline"} onClick={() => setAssignMode("EXISTING")} className="flex-1">
                                Existing Pending Delegate
                            </Button>
                            <Button type="button" size="sm" variant={assignMode === "NEW" ? "default" : "outline"} onClick={() => setAssignMode("NEW")} className="flex-1">
                                New Delegate
                            </Button>
                        </div>

                        {assignMode === "EXISTING" ? (
                            <div>
                                <Label>Select Pending / Partial Registration *</Label>
                                <select required value={assignRegId} onChange={(e) => setAssignRegId(e.target.value)} className="w-full h-9 border rounded-md px-2 text-sm">
                                    <option value="">-- Choose delegate --</option>
                                    {pendingOrPartialIndividuals.map((i) => (
                                        <option key={i.id} value={i.id}>{i.name} — {i.email} ({i.status})</option>
                                    ))}
                                </select>
                            </div>
                        ) : (
                            <>
                                <div>
                                    <Label>Delegate Full Name *</Label>
                                    <Input required value={assignName} onChange={(e) => setAssignName(e.target.value)} />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <Label>Email *</Label>
                                        <Input type="email" required value={assignEmail} onChange={(e) => setAssignEmail(e.target.value)} />
                                    </div>
                                    <div>
                                        <Label>Phone</Label>
                                        <Input value={assignPhone} onChange={(e) => setAssignPhone(e.target.value)} />
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <Label>State</Label>
                                        <Input value={assignState} onChange={(e) => setAssignState(e.target.value)} />
                                    </div>
                                    <div>
                                        <Label>Camp Zone</Label>
                                        <select value={assignZone} onChange={(e) => setAssignZone(e.target.value)} className="w-full h-9 border rounded-md px-2 text-sm">
                                            <option value="">Auto / Unassigned</option>
                                            {zones.map((z) => (
                                                <option key={z.id} value={z.id}>{z.code} — {z.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </>
                        )}

                        <div>
                            <Label>Audit Reason</Label>
                            <Input value={assignReason} onChange={(e) => setAssignReason(e.target.value)} placeholder="e.g. Assigned on behalf of sponsor" />
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setAssignPool(null)}>Cancel</Button>
                            <Button type="submit" disabled={busyId === "assign-pool"} className="bg-purple-700 hover:bg-purple-800 text-white">
                                Assign Sponsored Seat
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* MODAL: Sponsor Adjust Seat Capacity */}
            <Dialog open={!!capPool} onOpenChange={(o) => !o && setCapPool(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Adjust Sponsor Pool Capacity ({capPool?.sponsorCode})</DialogTitle>
                        <DialogDescription>Currently claimed: {capPool?.seatsClaimed || 0} seat(s)</DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitSponsorAdjustCap} className="space-y-3">
                        <div>
                            <Label>New Total Seat Count *</Label>
                            <Input type="number" min={Math.max(1, capPool?.seatsClaimed || 1)} required value={capCount} onChange={(e) => setCapCount(e.target.value)} />
                        </div>
                        <div>
                            <Label>Audit Reason *</Label>
                            <Input required value={capReason} onChange={(e) => setCapReason(e.target.value)} placeholder="e.g. Sponsor topped up for 5 additional seats" />
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setCapPool(null)}>Cancel</Button>
                            <Button type="submit" disabled={busyId === "cap-pool"} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                                Update Capacity
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    )
}
