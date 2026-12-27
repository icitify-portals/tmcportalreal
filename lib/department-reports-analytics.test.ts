import { describe, it, expect } from "vitest"
import {
    computeDepartmentReportAnalytics,
    type NormalizedDepartmentReport,
    type NormalizedZoneCollation,
} from "./department-reports-analytics"

describe("computeDepartmentReportAnalytics", () => {
    const zones = [
        { id: "z1", code: "SW1", name: "South West Zone 1" },
        { id: "z2", code: "SW2", name: "South West Zone 2" },
    ]
    const departments = [
        { id: "d1", code: "WELFARE", name: "Welfare & Feeding" },
        { id: "d2", code: "SECURITY", name: "Security & Safety" },
    ]

    const reports: NormalizedDepartmentReport[] = [
        {
            id: "r1",
            programmeId: "p1",
            campZoneId: "z1",
            departmentId: "d1",
            status: "APPROVED",
            executiveSummary: "Meals served on time.",
            activitiesExecuted: [{ title: "Day 1 Breakfast", outcome: "Served 600 delegates" }],
            achievements: "Zero food waste",
            challenges: [
                { category: "Logistics", issue: "Water tanker delayed", severity: "HIGH" },
                { category: "Power", issue: "Generator tripped", severity: "CRITICAL" },
            ],
            nextEditionRecommendations: [
                { action: "Book backup water tanker 48h prior", priority: "MUST_DO", timeline: "PRE_CAMP", ownerRole: "Welfare Lead" },
                { action: "Add extra serving points", priority: "SHOULD_DO", timeline: "DURING_CAMP", ownerRole: "Welfare Lead" },
            ],
            resourceMetrics: { volunteersCount: 25, budgetAllocated: 500000, amountSpent: 480000, beneficiariesReached: 600 },
            attachments: [],
            submittedByUserId: "u1",
            submittedByName: "Ustadh Ade",
            submittedByPhone: "0801",
            submittedAt: "2026-12-26T10:00:00Z",
            reviewedByUserId: "admin1",
            reviewedByName: "Zone Admin",
            reviewedAt: "2026-12-26T12:00:00Z",
            reviewFeedback: "Great work",
            updatedAt: "2026-12-26T12:00:00Z",
        },
        {
            id: "r2",
            programmeId: "p1",
            campZoneId: "z2",
            departmentId: "d1",
            status: "SUBMITTED",
            executiveSummary: "Smooth welfare operations in SW2.",
            activitiesExecuted: [],
            achievements: "",
            challenges: [{ category: "Logistics", issue: "Late delivery of utensils", severity: "MEDIUM" }],
            nextEditionRecommendations: [
                { action: "Procure utensils locally", priority: "MUST_DO", timeline: "PRE_CAMP", ownerRole: "Welfare SW2" },
            ],
            resourceMetrics: { volunteersCount: 15, budgetAllocated: 300000, amountSpent: 270000, beneficiariesReached: 400 },
            attachments: [],
            submittedByUserId: "u2",
            submittedByName: "Mallam Musa",
            submittedByPhone: "0802",
            submittedAt: "2026-12-26T11:00:00Z",
            reviewedByUserId: null,
            reviewedByName: "",
            reviewedAt: null,
            reviewFeedback: "",
            updatedAt: "2026-12-26T11:00:00Z",
        },
    ]

    const collations: NormalizedZoneCollation[] = [
        {
            id: "c1",
            programmeId: "p1",
            campZoneId: "z1",
            status: "COLLATED",
            zonalOverview: "SW1 executed cleanly.",
            keyHighlights: "",
            crossDepartmentalBottlenecks: "",
            nextEditionRoadmap: "",
            collatedByName: "Coordinator",
            collatedAt: "2026-12-26T15:00:00Z",
            updatedAt: "2026-12-26T15:00:00Z",
        },
    ]

    it("computes compliance matrix, resource totals, challenge breakdown, and prioritized next-edition actions", () => {
        const res = computeDepartmentReportAnalytics({
            zones,
            departments,
            reports,
            collations,
            kpiByDeptZone: { "d1::z1": 4.6, "d1::z2": 4.2 },
        })

        expect(res.expectedSlots).toBe(4) // 2 zones × 2 depts
        expect(res.submittedOrApprovedCount).toBe(2)
        expect(res.approvedCount).toBe(1)
        expect(res.compliancePercent).toBe(50)
        expect(res.approvalPercent).toBe(25)

        expect(res.totals.volunteers).toBe(40)
        expect(res.totals.amountSpent).toBe(750000)
        expect(res.totals.beneficiariesReached).toBe(1000)
        expect(res.totals.challengesCount).toBe(3)
        expect(res.totals.criticalOrHighChallenges).toBe(2)
        expect(res.totals.mustDoRecommendations).toBe(2)

        expect(res.challengesByCategory[0]).toEqual({ category: "Logistics", count: 2, criticalOrHigh: 1 })
        expect(res.zoneCompletion[0].collationStatus).toBe("COLLATED")
        expect(res.zoneCompletion[1].collationStatus).toBe("NOT_STARTED")

        // MUST_DO PRE_CAMP actions sorted before SHOULD_DO DURING_CAMP
        expect(res.nextEditionActions.map((a) => a.priority)).toEqual(["MUST_DO", "MUST_DO", "SHOULD_DO"])
        // Cross-zone KPI average for Welfare: (4.6 + 4.2) / 2 = 4.4
        const welfareComp = res.departmentComparison.find((d) => d.departmentId === "d1")
        expect(welfareComp?.avgKpi).toBe(4.4)
        expect(welfareComp?.zonesReported).toBe(2)
    })
})
