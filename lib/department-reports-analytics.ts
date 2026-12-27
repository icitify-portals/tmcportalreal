export type DepartmentReportStatus = "DRAFT" | "SUBMITTED" | "NEEDS_REVISION" | "APPROVED"
export type ZoneCollationStatus = "IN_PROGRESS" | "COLLATED" | "PUBLISHED"
export type ChallengeSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
export type RecommendationPriority = "MUST_DO" | "SHOULD_DO" | "NICE_TO_HAVE"
export type RecommendationTimeline = "PRE_CAMP" | "DURING_CAMP" | "POST_CAMP"

export interface DepartmentReportActivityItem {
    title: string
    dateOrDay?: string
    outcome: string
    reachCount?: number
}

export interface DepartmentReportChallengeItem {
    category: string
    issue: string
    rootCause?: string
    severity: ChallengeSeverity
    mitigationTaken?: string
}

export interface DepartmentReportRecommendationItem {
    action: string
    priority: RecommendationPriority
    timeline: RecommendationTimeline
    ownerRole?: string
}

export interface DepartmentReportResourceMetrics {
    volunteersCount?: number
    budgetAllocated?: number
    amountSpent?: number
    beneficiariesReached?: number
}

export interface DepartmentReportAttachment {
    label: string
    url: string
}

export interface NormalizedDepartmentReport {
    id: string
    programmeId: string
    campZoneId: string | null
    departmentId: string
    status: DepartmentReportStatus
    executiveSummary: string
    activitiesExecuted: DepartmentReportActivityItem[]
    achievements: string
    challenges: DepartmentReportChallengeItem[]
    nextEditionRecommendations: DepartmentReportRecommendationItem[]
    resourceMetrics: DepartmentReportResourceMetrics
    attachments: DepartmentReportAttachment[]
    submittedByUserId: string | null
    submittedByName: string
    submittedByPhone: string
    submittedAt: string | null
    reviewedByUserId: string | null
    reviewedByName: string
    reviewedAt: string | null
    reviewFeedback: string
    updatedAt: string | null
}

export interface NormalizedZoneCollation {
    id: string
    programmeId: string
    campZoneId: string | null
    status: ZoneCollationStatus
    zonalOverview: string
    keyHighlights: string
    crossDepartmentalBottlenecks: string
    nextEditionRoadmap: string
    collatedByName: string
    collatedAt: string | null
    updatedAt: string | null
}

export interface AnalyticsZoneRef {
    id: string
    code: string
    name: string
    venueName?: string | null
}

export interface AnalyticsDeptRef {
    id: string
    code: string
    name: string
    leadOfficerName?: string | null
}

export interface ComplianceMatrixCell {
    zoneId: string | null
    zoneCode: string
    zoneName: string
    departmentId: string
    departmentName: string
    departmentCode: string
    status: DepartmentReportStatus | "NOT_STARTED"
    reportId: string | null
    challengesCount: number
    criticalChallengesCount: number
    recommendationsCount: number
    mustDoCount: number
    kpiAverage: number | null
}

export interface NextEditionActionItem {
    reportId: string
    zoneId: string | null
    zoneCode: string
    zoneName: string
    departmentId: string
    departmentName: string
    departmentCode: string
    reportStatus: DepartmentReportStatus
    action: string
    priority: RecommendationPriority
    timeline: RecommendationTimeline
    ownerRole: string
}

export interface DepartmentReportAnalytics {
    expectedSlots: number
    totalReports: number
    submittedOrApprovedCount: number
    approvedCount: number
    needsRevisionCount: number
    draftCount: number
    compliancePercent: number
    approvalPercent: number
    totals: {
        volunteers: number
        budgetAllocated: number
        amountSpent: number
        beneficiariesReached: number
        activitiesCount: number
        challengesCount: number
        criticalOrHighChallenges: number
        recommendationsCount: number
        mustDoRecommendations: number
    }
    zoneCompletion: Array<{
        zoneId: string | null
        zoneCode: string
        zoneName: string
        expected: number
        submittedOrApproved: number
        approved: number
        compliancePercent: number
        collationStatus: ZoneCollationStatus | "NOT_STARTED"
    }>
    complianceMatrix: ComplianceMatrixCell[]
    challengesBySeverity: Record<ChallengeSeverity, number>
    challengesByCategory: Array<{ category: string; count: number; criticalOrHigh: number }>
    departmentComparison: Array<{
        departmentId: string
        departmentCode: string
        departmentName: string
        zonesReported: number
        totalZones: number
        avgKpi: number | null
        totalSpend: number
        totalVolunteers: number
        totalChallenges: number
        totalRecommendations: number
    }>
    nextEditionActions: NextEditionActionItem[]
}

const PRIORITY_RANK: Record<RecommendationPriority, number> = {
    MUST_DO: 0,
    SHOULD_DO: 1,
    NICE_TO_HAVE: 2,
}

const TIMELINE_RANK: Record<RecommendationTimeline, number> = {
    PRE_CAMP: 0,
    DURING_CAMP: 1,
    POST_CAMP: 2,
}

export function computeDepartmentReportAnalytics(params: {
    zones: AnalyticsZoneRef[]
    departments: AnalyticsDeptRef[]
    reports: NormalizedDepartmentReport[]
    collations: NormalizedZoneCollation[]
    kpiByDeptZone?: Record<string, number> // key: `${departmentId}::${zoneId || "GLOBAL"}`
}): DepartmentReportAnalytics {
    const { departments, reports, collations, kpiByDeptZone = {} } = params

    // If programme has no camp zones configured, treat as a single "ALL / Central Camp" slot
    const effectiveZones: Array<{ id: string | null; code: string; name: string }> =
        params.zones.length > 0
            ? params.zones.map((z) => ({ id: z.id, code: z.code, name: z.name }))
            : [{ id: null, code: "MAIN", name: "Central Camp" }]

    const reportByKey = new Map<string, NormalizedDepartmentReport>()
    for (const r of reports) {
        const key = `${r.departmentId}::${r.campZoneId || "MAIN"}`
        const existing = reportByKey.get(key)
        if (!existing || (r.updatedAt || "") > (existing.updatedAt || "")) {
            reportByKey.set(key, r)
        }
    }

    const collationByZone = new Map<string, NormalizedZoneCollation>()
    for (const c of collations) {
        collationByZone.set(c.campZoneId || "MAIN", c)
    }

    const expectedSlots = effectiveZones.length * departments.length
    let submittedOrApprovedCount = 0
    let approvedCount = 0
    let needsRevisionCount = 0
    let draftCount = 0

    const totals = {
        volunteers: 0,
        budgetAllocated: 0,
        amountSpent: 0,
        beneficiariesReached: 0,
        activitiesCount: 0,
        challengesCount: 0,
        criticalOrHighChallenges: 0,
        recommendationsCount: 0,
        mustDoRecommendations: 0,
    }

    const challengesBySeverity: Record<ChallengeSeverity, number> = {
        LOW: 0,
        MEDIUM: 0,
        HIGH: 0,
        CRITICAL: 0,
    }
    const categoryMap = new Map<string, { count: number; criticalOrHigh: number }>()
    const nextEditionActions: NextEditionActionItem[] = []
    const complianceMatrix: ComplianceMatrixCell[] = []

    for (const z of effectiveZones) {
        const zKey = z.id || "MAIN"
        for (const d of departments) {
            const rep = reportByKey.get(`${d.id}::${zKey}`) || null
            const kpiVal = kpiByDeptZone[`${d.id}::${zKey}`] ?? kpiByDeptZone[`${d.id}::GLOBAL`] ?? null

            let criticalCount = 0
            let mustDoCount = 0
            if (rep) {
                if (rep.status === "SUBMITTED" || rep.status === "APPROVED") submittedOrApprovedCount++
                if (rep.status === "APPROVED") approvedCount++
                if (rep.status === "NEEDS_REVISION") needsRevisionCount++
                if (rep.status === "DRAFT") draftCount++

                totals.volunteers += Number(rep.resourceMetrics?.volunteersCount || 0)
                totals.budgetAllocated += Number(rep.resourceMetrics?.budgetAllocated || 0)
                totals.amountSpent += Number(rep.resourceMetrics?.amountSpent || 0)
                totals.beneficiariesReached += Number(rep.resourceMetrics?.beneficiariesReached || 0)
                totals.activitiesCount += rep.activitiesExecuted.length

                for (const ch of rep.challenges) {
                    totals.challengesCount++
                    const sev: ChallengeSeverity =
                        ch.severity === "CRITICAL" || ch.severity === "HIGH" || ch.severity === "MEDIUM" || ch.severity === "LOW"
                            ? ch.severity
                            : "MEDIUM"
                    challengesBySeverity[sev]++
                    const isHigh = sev === "CRITICAL" || sev === "HIGH"
                    if (isHigh) {
                        totals.criticalOrHighChallenges++
                        criticalCount++
                    }
                    const cat = (ch.category || "Operations").trim() || "Operations"
                    const prev = categoryMap.get(cat) || { count: 0, criticalOrHigh: 0 }
                    prev.count++
                    if (isHigh) prev.criticalOrHigh++
                    categoryMap.set(cat, prev)
                }

                for (const rec of rep.nextEditionRecommendations) {
                    if (!rec.action?.trim()) continue
                    totals.recommendationsCount++
                    const prio: RecommendationPriority =
                        rec.priority === "MUST_DO" || rec.priority === "SHOULD_DO" || rec.priority === "NICE_TO_HAVE"
                            ? rec.priority
                            : "SHOULD_DO"
                    const tl: RecommendationTimeline =
                        rec.timeline === "PRE_CAMP" || rec.timeline === "DURING_CAMP" || rec.timeline === "POST_CAMP"
                            ? rec.timeline
                            : "PRE_CAMP"
                    if (prio === "MUST_DO") {
                        totals.mustDoRecommendations++
                        mustDoCount++
                    }
                    nextEditionActions.push({
                        reportId: rep.id,
                        zoneId: z.id,
                        zoneCode: z.code,
                        zoneName: z.name,
                        departmentId: d.id,
                        departmentName: d.name,
                        departmentCode: d.code,
                        reportStatus: rep.status,
                        action: rec.action.trim(),
                        priority: prio,
                        timeline: tl,
                        ownerRole: (rec.ownerRole || d.name).trim(),
                    })
                }
            }

            complianceMatrix.push({
                zoneId: z.id,
                zoneCode: z.code,
                zoneName: z.name,
                departmentId: d.id,
                departmentName: d.name,
                departmentCode: d.code,
                status: rep ? rep.status : "NOT_STARTED",
                reportId: rep ? rep.id : null,
                challengesCount: rep ? rep.challenges.length : 0,
                criticalChallengesCount: criticalCount,
                recommendationsCount: rep ? rep.nextEditionRecommendations.length : 0,
                mustDoCount,
                kpiAverage: kpiVal,
            })
        }
    }

    const zoneCompletion = effectiveZones.map((z) => {
        const zKey = z.id || "MAIN"
        const cells = complianceMatrix.filter((c) => (c.zoneId || "MAIN") === zKey)
        const sub = cells.filter((c) => c.status === "SUBMITTED" || c.status === "APPROVED").length
        const app = cells.filter((c) => c.status === "APPROVED").length
        const exp = cells.length
        const col = collationByZone.get(zKey)
        return {
            zoneId: z.id,
            zoneCode: z.code,
            zoneName: z.name,
            expected: exp,
            submittedOrApproved: sub,
            approved: app,
            compliancePercent: exp > 0 ? Math.round((sub / exp) * 100) : 0,
            collationStatus: col ? col.status : ("NOT_STARTED" as const),
        }
    })

    const departmentComparison = departments.map((d) => {
        const deptReports = effectiveZones
            .map((z) => reportByKey.get(`${d.id}::${z.id || "MAIN"}`))
            .filter((r): r is NormalizedDepartmentReport => Boolean(r))
        const kpiVals = effectiveZones
            .map((z) => kpiByDeptZone[`${d.id}::${z.id || "MAIN"}`])
            .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
        const avgKpi =
            kpiVals.length > 0
                ? Number((kpiVals.reduce((s, v) => s + v, 0) / kpiVals.length).toFixed(2))
                : kpiByDeptZone[`${d.id}::GLOBAL`] ?? null

        return {
            departmentId: d.id,
            departmentCode: d.code,
            departmentName: d.name,
            zonesReported: deptReports.filter((r) => r.status === "SUBMITTED" || r.status === "APPROVED").length,
            totalZones: effectiveZones.length,
            avgKpi,
            totalSpend: deptReports.reduce((s, r) => s + Number(r.resourceMetrics?.amountSpent || 0), 0),
            totalVolunteers: deptReports.reduce((s, r) => s + Number(r.resourceMetrics?.volunteersCount || 0), 0),
            totalChallenges: deptReports.reduce((s, r) => s + r.challenges.length, 0),
            totalRecommendations: deptReports.reduce((s, r) => s + r.nextEditionRecommendations.length, 0),
        }
    })

    const challengesByCategory = Array.from(categoryMap.entries())
        .map(([category, stats]) => ({ category, ...stats }))
        .sort((a, b) => b.count - a.count || b.criticalOrHigh - a.criticalOrHigh)

    nextEditionActions.sort(
        (a, b) =>
            PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
            TIMELINE_RANK[a.timeline] - TIMELINE_RANK[b.timeline] ||
            a.departmentName.localeCompare(b.departmentName) ||
            a.zoneCode.localeCompare(b.zoneCode)
    )

    return {
        expectedSlots,
        totalReports: reports.length,
        submittedOrApprovedCount,
        approvedCount,
        needsRevisionCount,
        draftCount,
        compliancePercent: expectedSlots > 0 ? Math.round((submittedOrApprovedCount / expectedSlots) * 100) : 0,
        approvalPercent: expectedSlots > 0 ? Math.round((approvedCount / expectedSlots) * 100) : 0,
        totals,
        zoneCompletion,
        complianceMatrix,
        challengesBySeverity,
        challengesByCategory,
        departmentComparison,
        nextEditionActions,
    }
}
