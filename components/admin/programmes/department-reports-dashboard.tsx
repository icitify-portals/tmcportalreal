"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
    AlertTriangle,
    BarChart3,
    BookOpen,
    CheckCircle2,
    ClipboardList,
    Copy,
    Download,
    Edit,
    Eye,
    FileText,
    Layers,
    Loader2,
    Plus,
    Printer,
    RefreshCw,
    Save,
    Send,
    Sparkles,
    Trash2,
    TrendingUp,
    Users,
    X,
} from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
    getDepartmentReportsWorkspace,
    prefillDepartmentReportFromLogs,
    reviewDepartmentReport,
    saveDepartmentReport,
    saveZoneReportCollation,
} from "@/lib/actions/programme-department-reports"
import type {
    ChallengeSeverity,
    DepartmentReportActivityItem,
    DepartmentReportAnalytics,
    DepartmentReportChallengeItem,
    DepartmentReportRecommendationItem,
    DepartmentReportStatus,
    NormalizedDepartmentReport,
    NormalizedZoneCollation,
    RecommendationPriority,
    RecommendationTimeline,
    ZoneCollationStatus,
} from "@/lib/department-reports-analytics"

interface DepartmentReportsDashboardProps {
    programmeId: string
    activeZoneId: string | null
    mode: "REPORTS" | "ANALYTICS"
}

const STATUS_BADGE: Record<DepartmentReportStatus | "NOT_STARTED", { label: string; cls: string }> = {
    APPROVED: { label: "Approved", cls: "bg-emerald-100 text-emerald-800 border-emerald-300" },
    SUBMITTED: { label: "Submitted", cls: "bg-blue-100 text-blue-800 border-blue-300" },
    NEEDS_REVISION: { label: "Needs Revision", cls: "bg-amber-100 text-amber-900 border-amber-300" },
    DRAFT: { label: "Draft", cls: "bg-slate-100 text-slate-700 border-slate-300" },
    NOT_STARTED: { label: "Not Submitted", cls: "bg-gray-50 text-gray-400 border-dashed border-gray-300" },
}

const SEVERITY_BADGE: Record<ChallengeSeverity, string> = {
    CRITICAL: "bg-red-100 text-red-800 border-red-300",
    HIGH: "bg-orange-100 text-orange-800 border-orange-300",
    MEDIUM: "bg-amber-100 text-amber-800 border-amber-300",
    LOW: "bg-slate-100 text-slate-700 border-slate-300",
}

const PRIORITY_BADGE: Record<RecommendationPriority, { label: string; cls: string }> = {
    MUST_DO: { label: "Must Do", cls: "bg-red-100 text-red-800 border-red-300" },
    SHOULD_DO: { label: "Should Do", cls: "bg-blue-100 text-blue-800 border-blue-300" },
    NICE_TO_HAVE: { label: "Nice to Have", cls: "bg-slate-100 text-slate-700 border-slate-300" },
}

export function DepartmentReportsDashboard({
    programmeId,
    activeZoneId,
    mode,
}: DepartmentReportsDashboardProps) {
    const [loading, setLoading] = useState(true)
    const [zones, setZones] = useState<any[]>([])
    const [departments, setDepartments] = useState<any[]>([])
    const [reports, setReports] = useState<NormalizedDepartmentReport[]>([])
    const [collations, setCollations] = useState<NormalizedZoneCollation[]>([])
    const [analytics, setAnalytics] = useState<DepartmentReportAnalytics | null>(null)

    // Filters
    const [statusFilter, setStatusFilter] = useState<string>("ALL")
    const [actionZoneFilter, setActionZoneFilter] = useState<string>("ALL")
    const [actionDeptFilter, setActionDeptFilter] = useState<string>("ALL")
    const [actionPrioFilter, setActionPrioFilter] = useState<string>("ALL")
    const [actionTimelineFilter, setActionTimelineFilter] = useState<string>("ALL")

    // Collation Editor State (for currently selected zone)
    const [collationZoneId, setCollationZoneId] = useState<string>(activeZoneId || "")
    const [zonalOverview, setZonalOverview] = useState("")
    const [keyHighlights, setKeyHighlights] = useState("")
    const [crossBottlenecks, setCrossBottlenecks] = useState("")
    const [nextRoadmap, setNextRoadmap] = useState("")
    const [collationStatus, setCollationStatus] = useState<ZoneCollationStatus>("IN_PROGRESS")
    const [savingCollation, setSavingCollation] = useState(false)

    // Report Editor Modal State
    const [showEditor, setShowEditor] = useState(false)
    const [editingReportId, setEditingReportId] = useState<string | undefined>(undefined)
    const [formDeptId, setFormDeptId] = useState("")
    const [formZoneId, setFormZoneId] = useState<string>("")
    const [formSubmitterName, setFormSubmitterName] = useState("")
    const [formSubmitterPhone, setFormSubmitterPhone] = useState("")
    const [formExecSummary, setFormExecSummary] = useState("")
    const [formAchievements, setFormAchievements] = useState("")
    const [formActivities, setFormActivities] = useState<DepartmentReportActivityItem[]>([
        { title: "", dateOrDay: "", outcome: "", reachCount: undefined },
    ])
    const [formChallenges, setFormChallenges] = useState<DepartmentReportChallengeItem[]>([
        { category: "Logistics", issue: "", rootCause: "", severity: "MEDIUM", mitigationTaken: "" },
    ])
    const [formRecs, setFormRecs] = useState<DepartmentReportRecommendationItem[]>([
        { action: "", priority: "MUST_DO", timeline: "PRE_CAMP", ownerRole: "" },
    ])
    const [formVolunteers, setFormVolunteers] = useState("")
    const [formBudget, setFormBudget] = useState("")
    const [formSpent, setFormSpent] = useState("")
    const [formBeneficiaries, setFormBeneficiaries] = useState("")
    const [savingReport, setSavingReport] = useState(false)
    const [prefilling, setPrefilling] = useState(false)

    // Inspector / Review Modal State
    const [inspectingReport, setInspectingReport] = useState<NormalizedDepartmentReport | null>(null)
    const [reviewFeedback, setReviewFeedback] = useState("")
    const [reviewing, setReviewing] = useState(false)

    const loadWorkspace = async () => {
        setLoading(true)
        const res = await getDepartmentReportsWorkspace(programmeId)
        if (res.success) {
            setZones(res.zones || [])
            setDepartments(res.departments || [])
            setReports(res.reports || [])
            setCollations(res.collations || [])
            setAnalytics(res.analytics || null)
        } else {
            toast.error(res.error || "Failed to load departmental reports")
        }
        setLoading(false)
    }

    useEffect(() => {
        loadWorkspace()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [programmeId])

    // Sync selected collation zone when activeZoneId or zones change
    useEffect(() => {
        if (activeZoneId) {
            setCollationZoneId(activeZoneId)
        } else if (!collationZoneId && zones.length > 0) {
            setCollationZoneId(zones[0].id)
        }
    }, [activeZoneId, zones, collationZoneId])

    // Load collation fields whenever collationZoneId or collations change
    useEffect(() => {
        const target = collations.find((c) => (c.campZoneId || "") === (collationZoneId || ""))
        setZonalOverview(target?.zonalOverview || "")
        setKeyHighlights(target?.keyHighlights || "")
        setCrossBottlenecks(target?.crossDepartmentalBottlenecks || "")
        setNextRoadmap(target?.nextEditionRoadmap || "")
        setCollationStatus(target?.status || "IN_PROGRESS")
    }, [collationZoneId, collations])

    const zoneMap = useMemo(() => {
        const m = new Map<string, any>()
        for (const z of zones) m.set(z.id, z)
        return m
    }, [zones])

    const deptMap = useMemo(() => {
        const m = new Map<string, any>()
        for (const d of departments) m.set(d.id, d)
        return m
    }, [departments])

    const filteredReports = useMemo(() => {
        return reports.filter((r) => {
            if (activeZoneId && r.campZoneId !== activeZoneId) return false
            if (statusFilter !== "ALL" && r.status !== statusFilter) return false
            return true
        })
    }, [reports, activeZoneId, statusFilter])

    const filteredActions = useMemo(() => {
        if (!analytics) return []
        return analytics.nextEditionActions.filter((a) => {
            if (actionZoneFilter !== "ALL" && (a.zoneId || "MAIN") !== actionZoneFilter) return false
            if (actionDeptFilter !== "ALL" && a.departmentId !== actionDeptFilter) return false
            if (actionPrioFilter !== "ALL" && a.priority !== actionPrioFilter) return false
            if (actionTimelineFilter !== "ALL" && a.timeline !== actionTimelineFilter) return false
            return true
        })
    }, [analytics, actionZoneFilter, actionDeptFilter, actionPrioFilter, actionTimelineFilter])

    const openNewReportModal = (presetDeptId?: string, presetZoneId?: string | null) => {
        setEditingReportId(undefined)
        setFormDeptId(presetDeptId || departments[0]?.id || "")
        setFormZoneId(presetZoneId ?? activeZoneId ?? zones[0]?.id ?? "")
        setFormSubmitterName("")
        setFormSubmitterPhone("")
        setFormExecSummary("")
        setFormAchievements("")
        setFormActivities([{ title: "", dateOrDay: "", outcome: "", reachCount: undefined }])
        setFormChallenges([{ category: "Logistics", issue: "", rootCause: "", severity: "MEDIUM", mitigationTaken: "" }])
        setFormRecs([{ action: "", priority: "MUST_DO", timeline: "PRE_CAMP", ownerRole: "" }])
        setFormVolunteers("")
        setFormBudget("")
        setFormSpent("")
        setFormBeneficiaries("")
        setShowEditor(true)
    }

    const openEditReportModal = (rep: NormalizedDepartmentReport) => {
        setEditingReportId(rep.id)
        setFormDeptId(rep.departmentId)
        setFormZoneId(rep.campZoneId || "")
        setFormSubmitterName(rep.submittedByName || "")
        setFormSubmitterPhone(rep.submittedByPhone || "")
        setFormExecSummary(rep.executiveSummary || "")
        setFormAchievements(rep.achievements || "")
        setFormActivities(
            rep.activitiesExecuted.length > 0
                ? rep.activitiesExecuted.map((a) => ({ ...a }))
                : [{ title: "", dateOrDay: "", outcome: "", reachCount: undefined }]
        )
        setFormChallenges(
            rep.challenges.length > 0
                ? rep.challenges.map((c) => ({ ...c }))
                : [{ category: "Logistics", issue: "", rootCause: "", severity: "MEDIUM", mitigationTaken: "" }]
        )
        setFormRecs(
            rep.nextEditionRecommendations.length > 0
                ? rep.nextEditionRecommendations.map((r) => ({ ...r }))
                : [{ action: "", priority: "MUST_DO", timeline: "PRE_CAMP", ownerRole: "" }]
        )
        setFormVolunteers(rep.resourceMetrics?.volunteersCount ? String(rep.resourceMetrics.volunteersCount) : "")
        setFormBudget(rep.resourceMetrics?.budgetAllocated ? String(rep.resourceMetrics.budgetAllocated) : "")
        setFormSpent(rep.resourceMetrics?.amountSpent ? String(rep.resourceMetrics.amountSpent) : "")
        setFormBeneficiaries(
            rep.resourceMetrics?.beneficiariesReached ? String(rep.resourceMetrics.beneficiariesReached) : ""
        )
        setShowEditor(true)
    }

    const handlePrefillFromLogs = async () => {
        if (!formDeptId) {
            toast.error("Select a department first")
            return
        }
        setPrefilling(true)
        const res = await prefillDepartmentReportFromLogs(programmeId, formDeptId, formZoneId || null)
        setPrefilling(false)
        if (!res.success) {
            toast.error(res.error || "Failed to pull daily logs")
            return
        }
        if ((res.logCount || 0) === 0) {
            toast.info("No daily activity logs found for this department & zone yet.")
            return
        }
        if (!formExecSummary.trim() && res.executiveSummary) setFormExecSummary(res.executiveSummary)
        if (res.activitiesExecuted && res.activitiesExecuted.length > 0) setFormActivities(res.activitiesExecuted)
        if (res.challenges && res.challenges.length > 0) setFormChallenges(res.challenges)
        if (res.nextEditionRecommendations && res.nextEditionRecommendations.length > 0) {
            setFormRecs(res.nextEditionRecommendations)
        }
        toast.success(`Imported ${res.logCount} daily log(s) into this report draft!`)
    }

    const handleSaveReport = async (status: "DRAFT" | "SUBMITTED") => {
        if (!formDeptId) {
            toast.error("Please select a department")
            return
        }
        if (!formExecSummary.trim()) {
            toast.error("Executive summary is required")
            return
        }
        setSavingReport(true)
        const res = await saveDepartmentReport({
            id: editingReportId,
            programmeId,
            campZoneId: formZoneId || null,
            departmentId: formDeptId,
            status,
            executiveSummary: formExecSummary,
            activitiesExecuted: formActivities,
            achievements: formAchievements,
            challenges: formChallenges,
            nextEditionRecommendations: formRecs,
            resourceMetrics: {
                volunteersCount: formVolunteers ? Number(formVolunteers) : undefined,
                budgetAllocated: formBudget ? Number(formBudget) : undefined,
                amountSpent: formSpent ? Number(formSpent) : undefined,
                beneficiariesReached: formBeneficiaries ? Number(formBeneficiaries) : undefined,
            },
            submittedByName: formSubmitterName,
            submittedByPhone: formSubmitterPhone,
        })
        setSavingReport(false)
        if (res.success) {
            toast.success(status === "SUBMITTED" ? "Department report submitted!" : "Draft saved!")
            setShowEditor(false)
            loadWorkspace()
        } else {
            toast.error(res.error || "Failed to save report")
        }
    }

    const handleReviewDecision = async (decision: "APPROVED" | "NEEDS_REVISION") => {
        if (!inspectingReport) return
        setReviewing(true)
        const res = await reviewDepartmentReport({
            reportId: inspectingReport.id,
            programmeId,
            decision,
            feedback: reviewFeedback,
        })
        setReviewing(false)
        if (res.success) {
            toast.success(decision === "APPROVED" ? "Report approved for zonal collation!" : "Revision requested.")
            setInspectingReport(null)
            setReviewFeedback("")
            loadWorkspace()
        } else {
            toast.error(res.error || "Review failed")
        }
    }

    const handleSaveCollation = async (targetStatus?: ZoneCollationStatus) => {
        setSavingCollation(true)
        const nextStatus = targetStatus || collationStatus
        const res = await saveZoneReportCollation({
            programmeId,
            campZoneId: collationZoneId || null,
            status: nextStatus,
            zonalOverview,
            keyHighlights,
            crossDepartmentalBottlenecks: crossBottlenecks,
            nextEditionRoadmap: nextRoadmap,
        })
        setSavingCollation(false)
        if (res.success) {
            setCollationStatus(nextStatus)
            toast.success(
                nextStatus === "COLLATED" || nextStatus === "PUBLISHED"
                    ? "Zonal master report collated and saved!"
                    : "Zonal collation notes saved!"
            )
            loadWorkspace()
        } else {
            toast.error(res.error || "Failed to save zonal collation")
        }
    }

    const handleCopySubmissionPortalLink = () => {
        const url = `${window.location.origin}/programmes/${programmeId}/departments/report${
            activeZoneId ? `?zoneId=${encodeURIComponent(activeZoneId)}` : ""
        }`
        navigator.clipboard.writeText(url)
        toast.success("Department Head Report Submission link copied!")
    }

    const handleExportActionsCsv = () => {
        const headers = ["Priority", "Timeline", "Zone", "Department", "Recommended Action", "Owner Role", "Report Status"]
        const rows = filteredActions.map((a) => [
            a.priority,
            a.timeline,
            `${a.zoneCode} - ${a.zoneName}`,
            a.departmentName,
            a.action.replace(/"/g, '""'),
            a.ownerRole.replace(/"/g, '""'),
            a.reportStatus,
        ])
        const csv = [headers.join(","), ...rows.map((r) => r.map((v) => `"${v}"`).join(","))].join("\n")
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = `next-edition-department-actions-${programmeId.slice(0, 8)}.csv`
        a.click()
        URL.revokeObjectURL(url)
    }

    if (loading) {
        return (
            <div className="py-12 text-center text-gray-500 text-sm flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
                Loading departmental reports &amp; analytics...
            </div>
        )
    }

    const activeZoneComp = analytics?.zoneCompletion.find((z) => (z.zoneId || "") === (collationZoneId || ""))

    return (
        <div className="space-y-6">
            {/* Top Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-gray-200 shadow-xs">
                <div>
                    <h2 className="text-base font-extrabold text-gray-900 flex items-center gap-2">
                        {mode === "REPORTS" ? (
                            <>
                                <ClipboardList className="w-5 h-5 text-emerald-700" />
                                Zonal Departmental Edition Reports &amp; Collation
                            </>
                        ) : (
                            <>
                                <BarChart3 className="w-5 h-5 text-indigo-700" />
                                Admin Submission Analytics &amp; Next-Edition Guide
                            </>
                        )}
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                        {mode === "REPORTS"
                            ? "Each department submits its zone report; zone admins review, collate, and publish a next-edition guide."
                            : "Track submission compliance across zones, compare departments, and analyze next-edition improvements."}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" onClick={handleCopySubmissionPortalLink} className="text-xs">
                        <Copy className="w-3.5 h-3.5 mr-1.5 text-blue-600" />
                        Copy Dept Submission Link
                    </Button>
                    <Button variant="outline" size="sm" asChild className="text-xs">
                        <Link
                            href={`/dashboard/admin/programmes/${programmeId}/departments/collated-report${
                                collationZoneId ? `?zoneId=${collationZoneId}` : ""
                            }`}
                            target="_blank"
                        >
                            <Printer className="w-3.5 h-3.5 mr-1.5 text-emerald-700" />
                            Collated Report
                        </Link>
                    </Button>
                    <Button variant="outline" size="sm" asChild className="text-xs">
                        <Link
                            href={`/dashboard/admin/programmes/${programmeId}/departments/collated-report?mode=playbook${
                                collationZoneId ? `&zoneId=${collationZoneId}` : ""
                            }`}
                            target="_blank"
                        >
                            <BookOpen className="w-3.5 h-3.5 mr-1.5 text-purple-700" />
                            Next-Edition Playbook
                        </Link>
                    </Button>
                    <Button
                        size="sm"
                        onClick={() => openNewReportModal()}
                        className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                    >
                        <Plus className="w-3.5 h-3.5 mr-1.5" />
                        Submit Dept Report
                    </Button>
                </div>
            </div>

            {/* ============================================================== */}
            {/* MODE 1: EDITION REPORTS & ZONAL COLLATION                      */}
            {/* ============================================================== */}
            {mode === "REPORTS" && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left 2 Cols: Submissions Queue */}
                    <div className="lg:col-span-2 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-bold text-gray-800">
                                Departmental Submissions ({filteredReports.length})
                            </h3>
                            <div className="flex items-center gap-2">
                                <select
                                    value={statusFilter}
                                    onChange={(e) => setStatusFilter(e.target.value)}
                                    className="h-8 border rounded-lg px-2.5 text-xs bg-white"
                                >
                                    <option value="ALL">All Statuses</option>
                                    <option value="SUBMITTED">Submitted (Pending Review)</option>
                                    <option value="APPROVED">Approved</option>
                                    <option value="NEEDS_REVISION">Needs Revision</option>
                                    <option value="DRAFT">Drafts</option>
                                </select>
                                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={loadWorkspace}>
                                    <RefreshCw className="w-3.5 h-3.5" />
                                </Button>
                            </div>
                        </div>

                        {filteredReports.length === 0 ? (
                            <Card className="border-dashed">
                                <CardContent className="py-12 text-center space-y-2">
                                    <FileText className="w-9 h-9 mx-auto text-gray-300" />
                                    <p className="text-sm font-semibold text-gray-700">
                                        No departmental edition reports submitted yet.
                                    </p>
                                    <p className="text-xs text-gray-500">
                                        Click &ldquo;Submit Dept Report&rdquo; or share the Department Submission Link with zone department heads.
                                    </p>
                                </CardContent>
                            </Card>
                        ) : (
                            <div className="space-y-3">
                                {filteredReports.map((rep) => {
                                    const dept = deptMap.get(rep.departmentId)
                                    const zone = rep.campZoneId ? zoneMap.get(rep.campZoneId) : null
                                    const badge = STATUS_BADGE[rep.status] || STATUS_BADGE.DRAFT
                                    const critCount = rep.challenges.filter(
                                        (c) => c.severity === "CRITICAL" || c.severity === "HIGH"
                                    ).length
                                    return (
                                        <Card key={rep.id} className="hover:border-emerald-300 transition-colors">
                                            <CardContent className="p-4 space-y-2.5">
                                                <div className="flex flex-wrap items-start justify-between gap-2">
                                                    <div className="space-y-1">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <Badge className="bg-emerald-800 text-white text-[10px]">
                                                                {zone ? `${zone.code} — ${zone.name}` : "Central / All Zones"}
                                                            </Badge>
                                                            <span className="font-extrabold text-sm text-gray-900">
                                                                {dept?.name || "Department"}
                                                            </span>
                                                            <Badge variant="outline" className={`text-[10px] ${badge.cls}`}>
                                                                {badge.label}
                                                            </Badge>
                                                        </div>
                                                        <p className="text-xs text-gray-500">
                                                            Submitted by <strong>{rep.submittedByName || "Officer"}</strong>
                                                            {rep.submittedAt &&
                                                                ` • ${new Date(rep.submittedAt).toLocaleDateString("en-GB", {
                                                                    day: "2-digit",
                                                                    month: "short",
                                                                    year: "numeric",
                                                                })}`}
                                                        </p>
                                                    </div>

                                                    <div className="flex items-center gap-1.5">
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-7 text-xs"
                                                            onClick={() => openEditReportModal(rep)}
                                                        >
                                                            <Edit className="w-3 h-3 mr-1" /> Edit
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            className="h-7 text-xs bg-indigo-700 hover:bg-indigo-800 text-white"
                                                            onClick={() => {
                                                                setInspectingReport(rep)
                                                                setReviewFeedback(rep.reviewFeedback || "")
                                                            }}
                                                        >
                                                            <Eye className="w-3 h-3 mr-1" /> Inspect &amp; Review
                                                        </Button>
                                                    </div>
                                                </div>

                                                <p className="text-xs text-gray-700 line-clamp-2">{rep.executiveSummary}</p>

                                                <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-gray-100 text-[11px] text-gray-600">
                                                    <span>
                                                        <strong>{rep.activitiesExecuted.length}</strong> activities
                                                    </span>
                                                    <span>
                                                        <strong>{rep.challenges.length}</strong> challenges
                                                        {critCount > 0 && (
                                                            <span className="text-red-600 font-bold"> ({critCount} high/critical)</span>
                                                        )}
                                                    </span>
                                                    <span>
                                                        <strong>{rep.nextEditionRecommendations.length}</strong> next-edition actions
                                                    </span>
                                                    {rep.resourceMetrics?.amountSpent ? (
                                                        <span>
                                                            Spend:{" "}
                                                            <strong>
                                                                NGN {Number(rep.resourceMetrics.amountSpent).toLocaleString()}
                                                            </strong>
                                                        </span>
                                                    ) : null}
                                                </div>
                                            </CardContent>
                                        </Card>
                                    )
                                })}
                            </div>
                        )}
                    </div>

                    {/* Right Col: Zonal Admin Collation Studio */}
                    <Card className="border-emerald-200 bg-emerald-50/20 h-fit">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base flex items-center gap-2 text-emerald-950">
                                <Layers className="w-4 h-4 text-emerald-700" />
                                Zonal Collation Desk
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Collate all approved department reports for a zone into a master guide for the next edition.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            {zones.length > 0 && (
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Select Zone to Collate</Label>
                                    <select
                                        value={collationZoneId}
                                        onChange={(e) => setCollationZoneId(e.target.value)}
                                        className="w-full h-9 border rounded-lg px-2.5 text-xs bg-white font-semibold"
                                    >
                                        {zones.map((z) => (
                                            <option key={z.id} value={z.id}>
                                                {z.code} — {z.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {activeZoneComp && (
                                <div className="bg-white rounded-xl p-3 border border-emerald-200 space-y-1.5">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-bold text-gray-700">Zone Compliance</span>
                                        <span className="font-black text-emerald-700">{activeZoneComp.compliancePercent}%</span>
                                    </div>
                                    <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-emerald-600 transition-all"
                                            style={{ width: `${activeZoneComp.compliancePercent}%` }}
                                        />
                                    </div>
                                    <p className="text-[11px] text-gray-500">
                                        {activeZoneComp.submittedOrApproved} / {activeZoneComp.expected} departments submitted (
                                        <strong>{activeZoneComp.approved}</strong> approved)
                                    </p>
                                </div>
                            )}

                            <div className="space-y-1">
                                <Label className="text-xs font-bold">Zonal Executive Overview</Label>
                                <Textarea
                                    rows={3}
                                    value={zonalOverview}
                                    onChange={(e) => setZonalOverview(e.target.value)}
                                    placeholder="Overall assessment of camp operations across departments in this zone..."
                                    className="text-xs bg-white"
                                />
                            </div>

                            <div className="space-y-1">
                                <Label className="text-xs font-bold">Key Zonal Highlights</Label>
                                <Textarea
                                    rows={2}
                                    value={keyHighlights}
                                    onChange={(e) => setKeyHighlights(e.target.value)}
                                    placeholder="Major wins and best practices to replicate..."
                                    className="text-xs bg-white"
                                />
                            </div>

                            <div className="space-y-1">
                                <Label className="text-xs font-bold">Cross-Departmental Bottlenecks</Label>
                                <Textarea
                                    rows={2}
                                    value={crossBottlenecks}
                                    onChange={(e) => setCrossBottlenecks(e.target.value)}
                                    placeholder="Systemic coordination issues affecting multiple departments..."
                                    className="text-xs bg-white"
                                />
                            </div>

                            <div className="space-y-1">
                                <Label className="text-xs font-bold">Next-Edition Zonal Roadmap</Label>
                                <Textarea
                                    rows={3}
                                    value={nextRoadmap}
                                    onChange={(e) => setNextRoadmap(e.target.value)}
                                    placeholder="Strategic guidance and priorities for the next edition's planning team..."
                                    className="text-xs bg-white"
                                />
                            </div>

                            <div className="flex flex-wrap gap-2 pt-1">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={savingCollation}
                                    onClick={() => handleSaveCollation("IN_PROGRESS")}
                                    className="flex-1 text-xs bg-white"
                                >
                                    <Save className="w-3.5 h-3.5 mr-1" /> Save Draft
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={savingCollation}
                                    onClick={() => handleSaveCollation("COLLATED")}
                                    className="flex-1 text-xs bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                                >
                                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Mark Collated
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* ============================================================== */}
            {/* MODE 2: ADMIN ANALYTICS & NEXT-EDITION ACTION TRACKER          */}
            {/* ============================================================== */}
            {mode === "ANALYTICS" && analytics && (
                <div className="space-y-6">
                    {/* KPI Summary Cards */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <Card>
                            <CardContent className="p-4">
                                <p className="text-[11px] font-bold uppercase text-gray-500">Submission Compliance</p>
                                <p className="text-2xl font-black text-emerald-700 mt-1">{analytics.compliancePercent}%</p>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    {analytics.submittedOrApprovedCount} of {analytics.expectedSlots} expected ({analytics.approvedCount} approved)
                                </p>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="p-4">
                                <p className="text-[11px] font-bold uppercase text-gray-500">Next-Edition Actions</p>
                                <p className="text-2xl font-black text-indigo-700 mt-1">{analytics.totals.recommendationsCount}</p>
                                <p className="text-xs text-red-600 font-semibold mt-0.5">
                                    {analytics.totals.mustDoRecommendations} Must-Do priorities
                                </p>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="p-4">
                                <p className="text-[11px] font-bold uppercase text-gray-500">Logged Challenges</p>
                                <p className="text-2xl font-black text-amber-700 mt-1">{analytics.totals.challengesCount}</p>
                                <p className="text-xs text-red-600 font-semibold mt-0.5">
                                    {analytics.totals.criticalOrHighChallenges} Critical / High severity
                                </p>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="p-4">
                                <p className="text-[11px] font-bold uppercase text-gray-500">Reported Spend &amp; Reach</p>
                                <p className="text-xl font-black text-gray-900 mt-1">
                                    NGN {analytics.totals.amountSpent.toLocaleString()}
                                </p>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    {analytics.totals.volunteers.toLocaleString()} volunteers •{" "}
                                    {analytics.totals.beneficiariesReached.toLocaleString()} reached
                                </p>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Zone × Department Compliance Matrix */}
                    <Card>
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base flex items-center gap-2">
                                <TrendingUp className="w-4 h-4 text-emerald-700" />
                                Zone × Department Submission Matrix
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Click any cell to inspect/review a submitted report or create a missing report for that zone and department.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="overflow-x-auto">
                            <table className="w-full text-xs border-collapse">
                                <thead>
                                    <tr className="border-b bg-gray-50">
                                        <th className="text-left p-2.5 font-bold text-gray-700">Department</th>
                                        {analytics.zoneCompletion.map((zc) => (
                                            <th key={zc.zoneId || "MAIN"} className="text-center p-2.5 font-bold text-gray-700">
                                                <div>{zc.zoneCode}</div>
                                                <div className="text-[10px] font-normal text-gray-500">
                                                    {zc.compliancePercent}% ({zc.collationStatus})
                                                </div>
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {departments.map((d) => (
                                        <tr key={d.id} className="border-b hover:bg-gray-50/60">
                                            <td className="p-2.5 font-semibold text-gray-900">{d.name}</td>
                                            {analytics.zoneCompletion.map((zc) => {
                                                const cell = analytics.complianceMatrix.find(
                                                    (c) => c.departmentId === d.id && (c.zoneId || "MAIN") === (zc.zoneId || "MAIN")
                                                )
                                                const st = cell?.status || "NOT_STARTED"
                                                const b = STATUS_BADGE[st]
                                                return (
                                                    <td key={zc.zoneId || "MAIN"} className="p-2 text-center">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                if (cell?.reportId) {
                                                                    const rep = reports.find((r) => r.id === cell.reportId)
                                                                    if (rep) {
                                                                        setInspectingReport(rep)
                                                                        setReviewFeedback(rep.reviewFeedback || "")
                                                                    }
                                                                } else {
                                                                    openNewReportModal(d.id, zc.zoneId)
                                                                }
                                                            }}
                                                            className={`w-full px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition hover:opacity-85 ${b.cls}`}
                                                        >
                                                            <div>{b.label}</div>
                                                            {cell?.reportId && (
                                                                <div className="text-[9px] font-normal opacity-80">
                                                                    {cell.challengesCount} ch • {cell.recommendationsCount} rec
                                                                </div>
                                                            )}
                                                        </button>
                                                    </td>
                                                )
                                            })}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </CardContent>
                    </Card>

                    {/* Challenges Breakdown + Cross-Zone Department Comparison */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <Card>
                            <CardHeader className="pb-3">
                                <CardTitle className="text-base flex items-center gap-2">
                                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                                    Recurring Challenges &amp; Severity
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-4 gap-2 text-center">
                                    {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as ChallengeSeverity[]).map((sev) => (
                                        <div key={sev} className={`rounded-xl border p-2 ${SEVERITY_BADGE[sev]}`}>
                                            <div className="text-lg font-black">{analytics.challengesBySeverity[sev]}</div>
                                            <div className="text-[10px] font-bold">{sev}</div>
                                        </div>
                                    ))}
                                </div>
                                <div className="space-y-2">
                                    {analytics.challengesByCategory.length === 0 ? (
                                        <p className="text-xs text-gray-500 text-center py-4">No challenges reported yet.</p>
                                    ) : (
                                        analytics.challengesByCategory.slice(0, 8).map((cat) => {
                                            const pct =
                                                analytics.totals.challengesCount > 0
                                                    ? Math.round((cat.count / analytics.totals.challengesCount) * 100)
                                                    : 0
                                            return (
                                                <div key={cat.category} className="space-y-1 text-xs">
                                                    <div className="flex justify-between">
                                                        <span className="font-semibold text-gray-800">{cat.category}</span>
                                                        <span className="text-gray-600">
                                                            <strong>{cat.count}</strong> ({cat.criticalOrHigh} high/crit)
                                                        </span>
                                                    </div>
                                                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                                                        <div className="h-full bg-amber-500" style={{ width: `${pct}%` }} />
                                                    </div>
                                                </div>
                                            )
                                        })
                                    )}
                                </div>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-3">
                                <CardTitle className="text-base flex items-center gap-2">
                                    <Users className="w-4 h-4 text-indigo-700" />
                                    Cross-Zone Department Comparison
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="overflow-x-auto">
                                <table className="w-full text-xs">
                                    <thead>
                                        <tr className="border-b text-gray-500">
                                            <th className="text-left py-2">Department</th>
                                            <th className="text-center py-2">Zones</th>
                                            <th className="text-center py-2">KPI Avg</th>
                                            <th className="text-right py-2">Spend (NGN)</th>
                                            <th className="text-center py-2">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {analytics.departmentComparison.map((dc) => (
                                            <tr key={dc.departmentId} className="border-b">
                                                <td className="py-2 font-semibold text-gray-900">{dc.departmentName}</td>
                                                <td className="py-2 text-center">
                                                    {dc.zonesReported}/{dc.totalZones}
                                                </td>
                                                <td className="py-2 text-center font-bold text-emerald-700">
                                                    {dc.avgKpi !== null ? `${dc.avgKpi}/5` : "—"}
                                                </td>
                                                <td className="py-2 text-right">{dc.totalSpend.toLocaleString()}</td>
                                                <td className="py-2 text-center">{dc.totalRecommendations}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Next-Edition Improvement Action Tracker */}
                    <Card>
                        <CardHeader className="pb-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <CardTitle className="text-base flex items-center gap-2">
                                        <BookOpen className="w-4 h-4 text-purple-700" />
                                        Next-Edition Improvement Action Tracker ({filteredActions.length})
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Actionable lessons &amp; recommendations collated from all zones to guide the next edition.
                                    </CardDescription>
                                </div>
                                <Button variant="outline" size="sm" onClick={handleExportActionsCsv} className="text-xs">
                                    <Download className="w-3.5 h-3.5 mr-1.5" /> Export CSV
                                </Button>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                                <select
                                    value={actionZoneFilter}
                                    onChange={(e) => setActionZoneFilter(e.target.value)}
                                    className="h-8 border rounded-lg px-2 text-xs bg-white"
                                >
                                    <option value="ALL">All Zones</option>
                                    {analytics.zoneCompletion.map((z) => (
                                        <option key={z.zoneId || "MAIN"} value={z.zoneId || "MAIN"}>
                                            {z.zoneCode} — {z.zoneName}
                                        </option>
                                    ))}
                                </select>
                                <select
                                    value={actionDeptFilter}
                                    onChange={(e) => setActionDeptFilter(e.target.value)}
                                    className="h-8 border rounded-lg px-2 text-xs bg-white"
                                >
                                    <option value="ALL">All Departments</option>
                                    {departments.map((d) => (
                                        <option key={d.id} value={d.id}>
                                            {d.name}
                                        </option>
                                    ))}
                                </select>
                                <select
                                    value={actionPrioFilter}
                                    onChange={(e) => setActionPrioFilter(e.target.value)}
                                    className="h-8 border rounded-lg px-2 text-xs bg-white"
                                >
                                    <option value="ALL">All Priorities</option>
                                    <option value="MUST_DO">Must Do</option>
                                    <option value="SHOULD_DO">Should Do</option>
                                    <option value="NICE_TO_HAVE">Nice to Have</option>
                                </select>
                                <select
                                    value={actionTimelineFilter}
                                    onChange={(e) => setActionTimelineFilter(e.target.value)}
                                    className="h-8 border rounded-lg px-2 text-xs bg-white"
                                >
                                    <option value="ALL">All Timelines</option>
                                    <option value="PRE_CAMP">Pre-Camp Planning</option>
                                    <option value="DURING_CAMP">During Camp</option>
                                    <option value="POST_CAMP">Post-Camp Follow-up</option>
                                </select>
                            </div>
                        </CardHeader>
                        <CardContent>
                            {filteredActions.length === 0 ? (
                                <p className="text-xs text-gray-500 text-center py-6">
                                    No next-edition recommendations match these filters yet.
                                </p>
                            ) : (
                                <div className="space-y-2">
                                    {filteredActions.map((item, i) => {
                                        const pb = PRIORITY_BADGE[item.priority]
                                        return (
                                            <div
                                                key={`${item.reportId}-${i}`}
                                                className="p-3 rounded-xl border bg-gray-50/60 flex flex-wrap items-start justify-between gap-2 text-xs"
                                            >
                                                <div className="space-y-1 flex-1 min-w-[220px]">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <Badge variant="outline" className={`text-[10px] ${pb.cls}`}>
                                                            {pb.label}
                                                        </Badge>
                                                        <Badge variant="secondary" className="text-[10px]">
                                                            {item.timeline.replace("_", " ")}
                                                        </Badge>
                                                        <Badge className="bg-emerald-800 text-white text-[10px]">{item.zoneCode}</Badge>
                                                        <span className="font-bold text-gray-800">{item.departmentName}</span>
                                                    </div>
                                                    <p className="text-gray-900 font-medium">{item.action}</p>
                                                </div>
                                                <span className="text-[11px] text-gray-500">Owner: {item.ownerRole}</span>
                                            </div>
                                        )
                                    })}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* ============================================================== */}
            {/* SUBMIT / EDIT DEPARTMENT REPORT MODAL                          */}
            {/* ============================================================== */}
            {showEditor && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
                    <div className="bg-white rounded-2xl max-w-3xl w-full p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
                        <div className="flex items-center justify-between border-b pb-3">
                            <div>
                                <h3 className="font-extrabold text-base text-gray-900">
                                    {editingReportId ? "Edit Departmental Edition Report" : "Submit Departmental Edition Report"}
                                </h3>
                                <p className="text-xs text-gray-500">
                                    Structured activity, challenge &amp; next-edition improvement report per Zone &amp; Department.
                                </p>
                            </div>
                            <Button variant="ghost" size="icon" onClick={() => setShowEditor(false)}>
                                <X className="w-4 h-4" />
                            </Button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <Label className="text-xs font-bold">Department *</Label>
                                <select
                                    value={formDeptId}
                                    onChange={(e) => setFormDeptId(e.target.value)}
                                    className="w-full h-9 border rounded-lg px-2.5 text-xs bg-white"
                                >
                                    {departments.map((d) => (
                                        <option key={d.id} value={d.id}>
                                            {d.name} ({d.code})
                                        </option>
                                    ))}
                                </select>
                            </div>
                            {zones.length > 0 && (
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Camp Zone *</Label>
                                    <select
                                        value={formZoneId}
                                        onChange={(e) => setFormZoneId(e.target.value)}
                                        className="w-full h-9 border rounded-lg px-2.5 text-xs bg-white"
                                    >
                                        {zones.map((z) => (
                                            <option key={z.id} value={z.id}>
                                                {z.code} — {z.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                            <div className="space-y-1">
                                <Label className="text-xs font-bold">Reporting Officer Name</Label>
                                <Input
                                    value={formSubmitterName}
                                    onChange={(e) => setFormSubmitterName(e.target.value)}
                                    placeholder="Head of Department / Secretary"
                                    className="h-9 text-xs"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs font-bold">Officer Phone</Label>
                                <Input
                                    value={formSubmitterPhone}
                                    onChange={(e) => setFormSubmitterPhone(e.target.value)}
                                    placeholder="080..."
                                    className="h-9 text-xs"
                                />
                            </div>
                        </div>

                        <div className="flex items-center justify-between bg-indigo-50 border border-indigo-200 rounded-xl p-2.5 text-xs">
                            <span className="text-indigo-900">
                                Already logged daily updates? Auto-fill activities, challenges &amp; actions from daily logs.
                            </span>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={prefilling}
                                onClick={handlePrefillFromLogs}
                                className="h-7 text-xs bg-white border-indigo-300 text-indigo-800"
                            >
                                <Sparkles className="w-3.5 h-3.5 mr-1" />
                                {prefilling ? "Pulling..." : "Pull from Daily Logs"}
                            </Button>
                        </div>

                        <div className="space-y-1">
                            <Label className="text-xs font-bold">Executive Summary *</Label>
                            <Textarea
                                rows={3}
                                value={formExecSummary}
                                onChange={(e) => setFormExecSummary(e.target.value)}
                                placeholder="Summarize the department's overall performance and deliverables during this edition..."
                                className="text-xs"
                            />
                        </div>

                        <div className="space-y-1">
                            <Label className="text-xs font-bold">Key Achievements &amp; Highlights</Label>
                            <Textarea
                                rows={2}
                                value={formAchievements}
                                onChange={(e) => setFormAchievements(e.target.value)}
                                placeholder="Notable milestones, innovations, or commendations..."
                                className="text-xs"
                            />
                        </div>

                        {/* Resource Metrics */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-gray-50 p-3 rounded-xl border">
                            <div className="space-y-1">
                                <Label className="text-[11px] font-bold">Volunteers / Staff</Label>
                                <Input type="number" value={formVolunteers} onChange={(e) => setFormVolunteers(e.target.value)} className="h-8 text-xs bg-white" />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-[11px] font-bold">Budget (NGN)</Label>
                                <Input type="number" value={formBudget} onChange={(e) => setFormBudget(e.target.value)} className="h-8 text-xs bg-white" />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-[11px] font-bold">Actual Spend (NGN)</Label>
                                <Input type="number" value={formSpent} onChange={(e) => setFormSpent(e.target.value)} className="h-8 text-xs bg-white" />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-[11px] font-bold">Beneficiaries Reached</Label>
                                <Input type="number" value={formBeneficiaries} onChange={(e) => setFormBeneficiaries(e.target.value)} className="h-8 text-xs bg-white" />
                            </div>
                        </div>

                        {/* Activities Executed */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-bold">Activities Executed</Label>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs"
                                    onClick={() =>
                                        setFormActivities((p) => [...p, { title: "", dateOrDay: "", outcome: "", reachCount: undefined }])
                                    }
                                >
                                    <Plus className="w-3 h-3 mr-1" /> Add Activity
                                </Button>
                            </div>
                            {formActivities.map((act, idx) => (
                                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 border rounded-xl bg-gray-50/70">
                                    <Input
                                        placeholder="Activity title"
                                        value={act.title}
                                        onChange={(e) =>
                                            setFormActivities((p) => p.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)))
                                        }
                                        className="sm:col-span-4 h-8 text-xs bg-white"
                                    />
                                    <Input
                                        placeholder="Day / Date"
                                        value={act.dateOrDay || ""}
                                        onChange={(e) =>
                                            setFormActivities((p) => p.map((x, i) => (i === idx ? { ...x, dateOrDay: e.target.value } : x)))
                                        }
                                        className="sm:col-span-2 h-8 text-xs bg-white"
                                    />
                                    <Input
                                        placeholder="Outcome / Result"
                                        value={act.outcome}
                                        onChange={(e) =>
                                            setFormActivities((p) => p.map((x, i) => (i === idx ? { ...x, outcome: e.target.value } : x)))
                                        }
                                        className="sm:col-span-5 h-8 text-xs bg-white"
                                    />
                                    <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        className="h-8 w-8 text-red-500 sm:col-span-1"
                                        onClick={() => setFormActivities((p) => p.filter((_, i) => i !== idx))}
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </Button>
                                </div>
                            ))}
                        </div>

                        {/* Challenges Encountered */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-bold">Challenges &amp; Root Causes</Label>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs"
                                    onClick={() =>
                                        setFormChallenges((p) => [
                                            ...p,
                                            { category: "Operations", issue: "", rootCause: "", severity: "MEDIUM", mitigationTaken: "" },
                                        ])
                                    }
                                >
                                    <Plus className="w-3 h-3 mr-1" /> Add Challenge
                                </Button>
                            </div>
                            {formChallenges.map((ch, idx) => (
                                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 border rounded-xl bg-amber-50/40">
                                    <Input
                                        placeholder="Category (e.g. Logistics)"
                                        value={ch.category}
                                        onChange={(e) =>
                                            setFormChallenges((p) => p.map((x, i) => (i === idx ? { ...x, category: e.target.value } : x)))
                                        }
                                        className="sm:col-span-3 h-8 text-xs bg-white"
                                    />
                                    <select
                                        value={ch.severity}
                                        onChange={(e) =>
                                            setFormChallenges((p) =>
                                                p.map((x, i) => (i === idx ? { ...x, severity: e.target.value as ChallengeSeverity } : x))
                                            )
                                        }
                                        className="sm:col-span-2 h-8 border rounded-md px-1.5 text-xs bg-white"
                                    >
                                        <option value="LOW">Low</option>
                                        <option value="MEDIUM">Medium</option>
                                        <option value="HIGH">High</option>
                                        <option value="CRITICAL">Critical</option>
                                    </select>
                                    <Input
                                        placeholder="Challenge / Issue description"
                                        value={ch.issue}
                                        onChange={(e) =>
                                            setFormChallenges((p) => p.map((x, i) => (i === idx ? { ...x, issue: e.target.value } : x)))
                                        }
                                        className="sm:col-span-6 h-8 text-xs bg-white"
                                    />
                                    <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        className="h-8 w-8 text-red-500 sm:col-span-1"
                                        onClick={() => setFormChallenges((p) => p.filter((_, i) => i !== idx))}
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </Button>
                                    <Input
                                        placeholder="Root cause (optional)"
                                        value={ch.rootCause || ""}
                                        onChange={(e) =>
                                            setFormChallenges((p) => p.map((x, i) => (i === idx ? { ...x, rootCause: e.target.value } : x)))
                                        }
                                        className="sm:col-span-6 h-8 text-xs bg-white"
                                    />
                                    <Input
                                        placeholder="Mitigation taken during camp (optional)"
                                        value={ch.mitigationTaken || ""}
                                        onChange={(e) =>
                                            setFormChallenges((p) =>
                                                p.map((x, i) => (i === idx ? { ...x, mitigationTaken: e.target.value } : x))
                                            )
                                        }
                                        className="sm:col-span-6 h-8 text-xs bg-white"
                                    />
                                </div>
                            ))}
                        </div>

                        {/* Recommendations for Next Edition */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-bold">Recommendations / Guide for Next Edition</Label>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs"
                                    onClick={() =>
                                        setFormRecs((p) => [
                                            ...p,
                                            { action: "", priority: "SHOULD_DO", timeline: "PRE_CAMP", ownerRole: "" },
                                        ])
                                    }
                                >
                                    <Plus className="w-3 h-3 mr-1" /> Add Recommendation
                                </Button>
                            </div>
                            {formRecs.map((rec, idx) => (
                                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 border rounded-xl bg-emerald-50/40">
                                    <Input
                                        placeholder="Specific action to improve next edition..."
                                        value={rec.action}
                                        onChange={(e) =>
                                            setFormRecs((p) => p.map((x, i) => (i === idx ? { ...x, action: e.target.value } : x)))
                                        }
                                        className="sm:col-span-6 h-8 text-xs bg-white"
                                    />
                                    <select
                                        value={rec.priority}
                                        onChange={(e) =>
                                            setFormRecs((p) =>
                                                p.map((x, i) => (i === idx ? { ...x, priority: e.target.value as RecommendationPriority } : x))
                                            )
                                        }
                                        className="sm:col-span-2 h-8 border rounded-md px-1.5 text-xs bg-white"
                                    >
                                        <option value="MUST_DO">Must Do</option>
                                        <option value="SHOULD_DO">Should Do</option>
                                        <option value="NICE_TO_HAVE">Nice to Have</option>
                                    </select>
                                    <select
                                        value={rec.timeline}
                                        onChange={(e) =>
                                            setFormRecs((p) =>
                                                p.map((x, i) => (i === idx ? { ...x, timeline: e.target.value as RecommendationTimeline } : x))
                                            )
                                        }
                                        className="sm:col-span-3 h-8 border rounded-md px-1.5 text-xs bg-white"
                                    >
                                        <option value="PRE_CAMP">Pre-Camp</option>
                                        <option value="DURING_CAMP">During Camp</option>
                                        <option value="POST_CAMP">Post-Camp</option>
                                    </select>
                                    <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        className="h-8 w-8 text-red-500 sm:col-span-1"
                                        onClick={() => setFormRecs((p) => p.filter((_, i) => i !== idx))}
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </Button>
                                </div>
                            ))}
                        </div>

                        <div className="flex flex-wrap justify-end gap-2 pt-3 border-t">
                            <Button type="button" variant="outline" size="sm" onClick={() => setShowEditor(false)}>
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={savingReport}
                                onClick={() => handleSaveReport("DRAFT")}
                            >
                                <Save className="w-3.5 h-3.5 mr-1.5" /> Save Draft
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                disabled={savingReport}
                                onClick={() => handleSaveReport("SUBMITTED")}
                                className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                            >
                                <Send className="w-3.5 h-3.5 mr-1.5" /> Submit Report
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* ============================================================== */}
            {/* REPORT INSPECTOR & ZONE ADMIN REVIEW MODAL                     */}
            {/* ============================================================== */}
            {inspectingReport && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
                    <div className="bg-white rounded-2xl max-w-3xl w-full p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
                        <div className="flex items-start justify-between border-b pb-3">
                            <div>
                                <div className="flex items-center gap-2">
                                    <Badge className="bg-emerald-800 text-white text-[10px]">
                                        {inspectingReport.campZoneId
                                            ? zoneMap.get(inspectingReport.campZoneId)?.code || "ZONE"
                                            : "CENTRAL"}
                                    </Badge>
                                    <h3 className="font-extrabold text-base text-gray-900">
                                        {deptMap.get(inspectingReport.departmentId)?.name || "Department"} — Edition Report
                                    </h3>
                                </div>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Submitted by {inspectingReport.submittedByName || "Officer"}{" "}
                                    {inspectingReport.submittedByPhone ? `(${inspectingReport.submittedByPhone})` : ""}
                                </p>
                            </div>
                            <Button variant="ghost" size="icon" onClick={() => setInspectingReport(null)}>
                                <X className="w-4 h-4" />
                            </Button>
                        </div>

                        <div className="space-y-3 text-xs">
                            <div className="p-3 rounded-xl bg-gray-50 border">
                                <h4 className="font-bold text-gray-700 uppercase text-[10px] mb-1">Executive Summary</h4>
                                <p className="text-gray-900 whitespace-pre-line">{inspectingReport.executiveSummary}</p>
                            </div>

                            {inspectingReport.achievements && (
                                <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200">
                                    <h4 className="font-bold text-emerald-800 uppercase text-[10px] mb-1">Key Achievements</h4>
                                    <p className="text-gray-900 whitespace-pre-line">{inspectingReport.achievements}</p>
                                </div>
                            )}

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                <div className="p-2.5 rounded-lg border bg-white text-center">
                                    <div className="font-black text-sm">{inspectingReport.resourceMetrics?.volunteersCount || 0}</div>
                                    <div className="text-[10px] text-gray-500">Volunteers</div>
                                </div>
                                <div className="p-2.5 rounded-lg border bg-white text-center">
                                    <div className="font-black text-sm">
                                        NGN {Number(inspectingReport.resourceMetrics?.budgetAllocated || 0).toLocaleString()}
                                    </div>
                                    <div className="text-[10px] text-gray-500">Budget</div>
                                </div>
                                <div className="p-2.5 rounded-lg border bg-white text-center">
                                    <div className="font-black text-sm">
                                        NGN {Number(inspectingReport.resourceMetrics?.amountSpent || 0).toLocaleString()}
                                    </div>
                                    <div className="text-[10px] text-gray-500">Actual Spend</div>
                                </div>
                                <div className="p-2.5 rounded-lg border bg-white text-center">
                                    <div className="font-black text-sm">
                                        {Number(inspectingReport.resourceMetrics?.beneficiariesReached || 0).toLocaleString()}
                                    </div>
                                    <div className="text-[10px] text-gray-500">Beneficiaries</div>
                                </div>
                            </div>

                            {inspectingReport.activitiesExecuted.length > 0 && (
                                <div>
                                    <h4 className="font-bold text-gray-700 uppercase text-[10px] mb-1.5">
                                        Activities Executed ({inspectingReport.activitiesExecuted.length})
                                    </h4>
                                    <div className="space-y-1.5">
                                        {inspectingReport.activitiesExecuted.map((a, i) => (
                                            <div key={i} className="p-2 rounded-lg border bg-white">
                                                <div className="font-bold text-gray-900">
                                                    {a.title} {a.dateOrDay ? <span className="text-gray-400 font-normal">({a.dateOrDay})</span> : null}
                                                </div>
                                                <p className="text-gray-600">{a.outcome}</p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {inspectingReport.challenges.length > 0 && (
                                <div>
                                    <h4 className="font-bold text-gray-700 uppercase text-[10px] mb-1.5">
                                        Challenges ({inspectingReport.challenges.length})
                                    </h4>
                                    <div className="space-y-1.5">
                                        {inspectingReport.challenges.map((c, i) => (
                                            <div key={i} className="p-2 rounded-lg border bg-amber-50/40 space-y-0.5">
                                                <div className="flex items-center gap-1.5">
                                                    <Badge variant="outline" className={`text-[9px] ${SEVERITY_BADGE[c.severity]}`}>
                                                        {c.severity}
                                                    </Badge>
                                                    <span className="font-bold text-gray-800">{c.category}</span>
                                                </div>
                                                <p className="text-gray-900">{c.issue}</p>
                                                {c.rootCause && <p className="text-gray-500">Root cause: {c.rootCause}</p>}
                                                {c.mitigationTaken && <p className="text-emerald-700">Mitigation: {c.mitigationTaken}</p>}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {inspectingReport.nextEditionRecommendations.length > 0 && (
                                <div>
                                    <h4 className="font-bold text-gray-700 uppercase text-[10px] mb-1.5">
                                        Next-Edition Recommendations ({inspectingReport.nextEditionRecommendations.length})
                                    </h4>
                                    <div className="space-y-1.5">
                                        {inspectingReport.nextEditionRecommendations.map((r, i) => (
                                            <div key={i} className="p-2 rounded-lg border bg-emerald-50/40 flex items-start justify-between gap-2">
                                                <p className="text-gray-900 font-medium">{r.action}</p>
                                                <div className="flex items-center gap-1 shrink-0">
                                                    <Badge variant="outline" className={`text-[9px] ${PRIORITY_BADGE[r.priority].cls}`}>
                                                        {PRIORITY_BADGE[r.priority].label}
                                                    </Badge>
                                                    <Badge variant="secondary" className="text-[9px]">
                                                        {r.timeline.replace("_", " ")}
                                                    </Badge>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Zone Admin Review Bar */}
                        <div className="pt-3 border-t space-y-2">
                            <Label className="text-xs font-bold">Zone Admin Review Notes / Feedback</Label>
                            <Textarea
                                rows={2}
                                value={reviewFeedback}
                                onChange={(e) => setReviewFeedback(e.target.value)}
                                placeholder="Add collation notes or specify what needs to be updated before approval..."
                                className="text-xs"
                            />
                            <div className="flex flex-wrap justify-between gap-2 pt-1">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        const r = inspectingReport
                                        setInspectingReport(null)
                                        openEditReportModal(r)
                                    }}
                                >
                                    <Edit className="w-3.5 h-3.5 mr-1" /> Edit Report
                                </Button>
                                <div className="flex gap-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={reviewing}
                                        onClick={() => handleReviewDecision("NEEDS_REVISION")}
                                        className="border-amber-400 text-amber-800 hover:bg-amber-50"
                                    >
                                        Request Revision
                                    </Button>
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={reviewing}
                                        onClick={() => handleReviewDecision("APPROVED")}
                                        className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                                    >
                                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Approve for Collation
                                    </Button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
