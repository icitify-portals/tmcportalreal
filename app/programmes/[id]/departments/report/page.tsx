"use client"

import { useEffect, useState } from "react"
import { useParams, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { CheckCircle2, ClipboardList, Loader2, Plus, Send, Sparkles, Trash2 } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
    getDepartmentReportsWorkspace,
    prefillDepartmentReportFromLogs,
    saveDepartmentReport,
} from "@/lib/actions/programme-department-reports"
import type {
    ChallengeSeverity,
    DepartmentReportActivityItem,
    DepartmentReportChallengeItem,
    DepartmentReportRecommendationItem,
    RecommendationPriority,
    RecommendationTimeline,
} from "@/lib/department-reports-analytics"

export default function PublicDepartmentReportSubmissionPage() {
    const params = useParams()
    const searchParams = useSearchParams()
    const programmeId = params.id as string
    const initialZoneId = searchParams.get("zoneId") || ""

    const [loading, setLoading] = useState(true)
    const [programmeTitle, setProgrammeTitle] = useState("")
    const [zones, setZones] = useState<any[]>([])
    const [departments, setDepartments] = useState<any[]>([])
    const [submitted, setSubmitted] = useState(false)

    const [zoneId, setZoneId] = useState(initialZoneId)
    const [departmentId, setDepartmentId] = useState("")
    const [officerName, setOfficerName] = useState("")
    const [officerPhone, setOfficerPhone] = useState("")
    const [executiveSummary, setExecutiveSummary] = useState("")
    const [achievements, setAchievements] = useState("")
    const [volunteersCount, setVolunteersCount] = useState("")
    const [budgetAllocated, setBudgetAllocated] = useState("")
    const [amountSpent, setAmountSpent] = useState("")
    const [beneficiariesReached, setBeneficiariesReached] = useState("")

    const [activities, setActivities] = useState<DepartmentReportActivityItem[]>([
        { title: "", dateOrDay: "", outcome: "" },
    ])
    const [challenges, setChallenges] = useState<DepartmentReportChallengeItem[]>([
        { category: "Operations", issue: "", rootCause: "", severity: "MEDIUM", mitigationTaken: "" },
    ])
    const [recommendations, setRecommendations] = useState<DepartmentReportRecommendationItem[]>([
        { action: "", priority: "MUST_DO", timeline: "PRE_CAMP", ownerRole: "" },
    ])

    const [submitting, setSubmitting] = useState(false)
    const [prefilling, setPrefilling] = useState(false)

    useEffect(() => {
        async function load() {
            const res = await getDepartmentReportsWorkspace(programmeId)
            if (res.success && res.programme) {
                setProgrammeTitle(res.programme.title)
                setZones(res.zones || [])
                setDepartments(res.departments || [])
                if (!initialZoneId && res.zones && res.zones.length > 0) setZoneId(res.zones[0].id)
                if (res.departments && res.departments.length > 0) setDepartmentId(res.departments[0].id)
            }
            setLoading(false)
        }
        load()
    }, [programmeId, initialZoneId])

    const handlePrefill = async () => {
        if (!departmentId) return
        setPrefilling(true)
        const res = await prefillDepartmentReportFromLogs(programmeId, departmentId, zoneId || null)
        setPrefilling(false)
        if (res.success && (res.logCount || 0) > 0) {
            if (!executiveSummary.trim() && res.executiveSummary) setExecutiveSummary(res.executiveSummary)
            if (res.activitiesExecuted?.length) setActivities(res.activitiesExecuted)
            if (res.challenges?.length) setChallenges(res.challenges)
            if (res.nextEditionRecommendations?.length) setRecommendations(res.nextEditionRecommendations)
            toast.success(`Imported ${res.logCount} daily activity log(s)!`)
        } else {
            toast.info("No daily activity logs found for this zone & department.")
        }
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!departmentId || !executiveSummary.trim() || !officerName.trim()) {
            toast.error("Please fill in your name, department, and executive summary.")
            return
        }
        setSubmitting(true)
        const res = await saveDepartmentReport({
            programmeId,
            campZoneId: zoneId || null,
            departmentId,
            status: "SUBMITTED",
            executiveSummary,
            activitiesExecuted: activities,
            achievements,
            challenges,
            nextEditionRecommendations: recommendations,
            resourceMetrics: {
                volunteersCount: volunteersCount ? Number(volunteersCount) : undefined,
                budgetAllocated: budgetAllocated ? Number(budgetAllocated) : undefined,
                amountSpent: amountSpent ? Number(amountSpent) : undefined,
                beneficiariesReached: beneficiariesReached ? Number(beneficiariesReached) : undefined,
            },
            submittedByName: officerName,
            submittedByPhone: officerPhone,
            isPublicSubmission: true,
        })
        setSubmitting(false)
        if (res.success) {
            setSubmitted(true)
            toast.success("Departmental report submitted for zonal collation!")
        } else {
            toast.error(res.error || "Failed to submit report")
        }
    }

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-gray-500 gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-700" /> Loading submission portal...
            </div>
        )
    }

    if (submitted) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
                <Card className="max-w-md w-full text-center">
                    <CardContent className="p-8 space-y-3">
                        <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                        <h1 className="text-lg font-extrabold text-gray-900">Report Submitted Successfully</h1>
                        <p className="text-xs text-gray-600">
                            Jazakumullahu Khayran! Your department&apos;s zonal activity report has been received and queued for review &amp; collation by your Zone Admin.
                        </p>
                        <Button variant="outline" size="sm" onClick={() => setSubmitted(false)}>
                            Submit Another Report
                        </Button>
                    </CardContent>
                </Card>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-slate-50 py-8 px-4">
            <div className="max-w-3xl mx-auto space-y-4">
                <Card className="border-emerald-200">
                    <CardHeader className="bg-emerald-800 text-white rounded-t-xl">
                        <CardTitle className="text-lg flex items-center gap-2">
                            <ClipboardList className="w-5 h-5" />
                            Departmental Zonal Activity &amp; Handover Report
                        </CardTitle>
                        <CardDescription className="text-emerald-100 text-xs">
                            {programmeTitle} — Submit your department&apos;s activities, challenges, and recommendations for the next edition.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-5">
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {zones.length > 0 && (
                                    <div className="space-y-1">
                                        <Label className="text-xs font-bold">Camp Zone *</Label>
                                        <select
                                            value={zoneId}
                                            onChange={(e) => setZoneId(e.target.value)}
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
                                    <Label className="text-xs font-bold">Department *</Label>
                                    <select
                                        value={departmentId}
                                        onChange={(e) => setDepartmentId(e.target.value)}
                                        className="w-full h-9 border rounded-lg px-2.5 text-xs bg-white"
                                    >
                                        {departments.map((d) => (
                                            <option key={d.id} value={d.id}>
                                                {d.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Reporting Officer Name *</Label>
                                    <Input required value={officerName} onChange={(e) => setOfficerName(e.target.value)} placeholder="Full name" className="h-9 text-xs" />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Phone Number</Label>
                                    <Input value={officerPhone} onChange={(e) => setOfficerPhone(e.target.value)} placeholder="080..." className="h-9 text-xs" />
                                </div>
                            </div>

                            <div className="flex items-center justify-between bg-indigo-50 border border-indigo-200 rounded-xl p-2.5 text-xs">
                                <span className="text-indigo-900">Pull logged daily notes automatically?</span>
                                <Button type="button" size="sm" variant="outline" disabled={prefilling} onClick={handlePrefill} className="h-7 text-xs bg-white">
                                    <Sparkles className="w-3.5 h-3.5 mr-1" /> {prefilling ? "Pulling..." : "Pull Daily Logs"}
                                </Button>
                            </div>

                            <div className="space-y-1">
                                <Label className="text-xs font-bold">Executive Summary *</Label>
                                <Textarea required rows={3} value={executiveSummary} onChange={(e) => setExecutiveSummary(e.target.value)} className="text-xs" placeholder="Summarize overall departmental execution in your zone..." />
                            </div>

                            <div className="space-y-1">
                                <Label className="text-xs font-bold">Key Achievements</Label>
                                <Textarea rows={2} value={achievements} onChange={(e) => setAchievements(e.target.value)} className="text-xs" placeholder="Wins and best practices worth repeating..." />
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-gray-50 p-3 rounded-xl border">
                                <div className="space-y-1">
                                    <Label className="text-[11px] font-bold">Volunteers</Label>
                                    <Input type="number" value={volunteersCount} onChange={(e) => setVolunteersCount(e.target.value)} className="h-8 text-xs bg-white" />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-[11px] font-bold">Budget (NGN)</Label>
                                    <Input type="number" value={budgetAllocated} onChange={(e) => setBudgetAllocated(e.target.value)} className="h-8 text-xs bg-white" />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-[11px] font-bold">Spent (NGN)</Label>
                                    <Input type="number" value={amountSpent} onChange={(e) => setAmountSpent(e.target.value)} className="h-8 text-xs bg-white" />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-[11px] font-bold">Beneficiaries</Label>
                                    <Input type="number" value={beneficiariesReached} onChange={(e) => setBeneficiariesReached(e.target.value)} className="h-8 text-xs bg-white" />
                                </div>
                            </div>

                            {/* Activities */}
                            <div className="space-y-2">
                                <div className="flex justify-between items-center">
                                    <Label className="text-xs font-bold">Activities Executed</Label>
                                    <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setActivities((p) => [...p, { title: "", dateOrDay: "", outcome: "" }])}>
                                        <Plus className="w-3 h-3 mr-1" /> Add
                                    </Button>
                                </div>
                                {activities.map((a, i) => (
                                    <div key={i} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                        <Input placeholder="Activity" value={a.title} onChange={(e) => setActivities((p) => p.map((x, idx) => (idx === i ? { ...x, title: e.target.value } : x)))} className="sm:col-span-4 h-8 text-xs" />
                                        <Input placeholder="Day/Date" value={a.dateOrDay || ""} onChange={(e) => setActivities((p) => p.map((x, idx) => (idx === i ? { ...x, dateOrDay: e.target.value } : x)))} className="sm:col-span-2 h-8 text-xs" />
                                        <Input placeholder="Outcome" value={a.outcome} onChange={(e) => setActivities((p) => p.map((x, idx) => (idx === i ? { ...x, outcome: e.target.value } : x)))} className="sm:col-span-5 h-8 text-xs" />
                                        <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-red-500 sm:col-span-1" onClick={() => setActivities((p) => p.filter((_, idx) => idx !== i))}>
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </Button>
                                    </div>
                                ))}
                            </div>

                            {/* Challenges */}
                            <div className="space-y-2">
                                <div className="flex justify-between items-center">
                                    <Label className="text-xs font-bold">Challenges Faced</Label>
                                    <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setChallenges((p) => [...p, { category: "Operations", issue: "", severity: "MEDIUM" }])}>
                                        <Plus className="w-3 h-3 mr-1" /> Add
                                    </Button>
                                </div>
                                {challenges.map((c, i) => (
                                    <div key={i} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                        <Input placeholder="Category" value={c.category} onChange={(e) => setChallenges((p) => p.map((x, idx) => (idx === i ? { ...x, category: e.target.value } : x)))} className="sm:col-span-3 h-8 text-xs" />
                                        <select value={c.severity} onChange={(e) => setChallenges((p) => p.map((x, idx) => (idx === i ? { ...x, severity: e.target.value as ChallengeSeverity } : x)))} className="sm:col-span-2 h-8 border rounded px-1.5 text-xs bg-white">
                                            <option value="LOW">Low</option>
                                            <option value="MEDIUM">Medium</option>
                                            <option value="HIGH">High</option>
                                            <option value="CRITICAL">Critical</option>
                                        </select>
                                        <Input placeholder="Issue description" value={c.issue} onChange={(e) => setChallenges((p) => p.map((x, idx) => (idx === i ? { ...x, issue: e.target.value } : x)))} className="sm:col-span-6 h-8 text-xs" />
                                        <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-red-500 sm:col-span-1" onClick={() => setChallenges((p) => p.filter((_, idx) => idx !== i))}>
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </Button>
                                    </div>
                                ))}
                            </div>

                            {/* Recommendations */}
                            <div className="space-y-2">
                                <div className="flex justify-between items-center">
                                    <Label className="text-xs font-bold">Recommendations for Next Edition</Label>
                                    <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setRecommendations((p) => [...p, { action: "", priority: "SHOULD_DO", timeline: "PRE_CAMP" }])}>
                                        <Plus className="w-3 h-3 mr-1" /> Add
                                    </Button>
                                </div>
                                {recommendations.map((r, i) => (
                                    <div key={i} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                        <Input placeholder="What should be improved next edition?" value={r.action} onChange={(e) => setRecommendations((p) => p.map((x, idx) => (idx === i ? { ...x, action: e.target.value } : x)))} className="sm:col-span-6 h-8 text-xs" />
                                        <select value={r.priority} onChange={(e) => setRecommendations((p) => p.map((x, idx) => (idx === i ? { ...x, priority: e.target.value as RecommendationPriority } : x)))} className="sm:col-span-2 h-8 border rounded px-1.5 text-xs bg-white">
                                            <option value="MUST_DO">Must Do</option>
                                            <option value="SHOULD_DO">Should Do</option>
                                            <option value="NICE_TO_HAVE">Nice to Have</option>
                                        </select>
                                        <select value={r.timeline} onChange={(e) => setRecommendations((p) => p.map((x, idx) => (idx === i ? { ...x, timeline: e.target.value as RecommendationTimeline } : x)))} className="sm:col-span-3 h-8 border rounded px-1.5 text-xs bg-white">
                                            <option value="PRE_CAMP">Pre-Camp</option>
                                            <option value="DURING_CAMP">During Camp</option>
                                            <option value="POST_CAMP">Post-Camp</option>
                                        </select>
                                        <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-red-500 sm:col-span-1" onClick={() => setRecommendations((p) => p.filter((_, idx) => idx !== i))}>
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </Button>
                                    </div>
                                ))}
                            </div>

                            <Button type="submit" disabled={submitting} className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold">
                                <Send className="w-4 h-4 mr-2" />
                                {submitting ? "Submitting..." : "Submit Departmental Zonal Report"}
                            </Button>
                        </form>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
