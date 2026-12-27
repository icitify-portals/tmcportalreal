"use server"

import { v4 as uuidv4 } from "uuid"
import { revalidatePath } from "next/cache"
import { eq, and, asc, desc, isNull } from "drizzle-orm"
import { db } from "@/lib/db"
import {
    programmes,
    programmeCampZones,
    programmeDepartments,
    programmeDepartmentAssessments,
    programmeDepartmentActivityLogs,
    programmeDepartmentReports,
    programmeZoneReportCollations,
} from "@/lib/db/schema"
import { getServerSession } from "@/lib/session"
import { checkZoneWritePermission } from "@/lib/actions/programme-camp-zones"
import {
    computeDepartmentReportAnalytics,
    type DepartmentReportActivityItem,
    type DepartmentReportAttachment,
    type DepartmentReportChallengeItem,
    type DepartmentReportRecommendationItem,
    type DepartmentReportResourceMetrics,
    type DepartmentReportStatus,
    type NormalizedDepartmentReport,
    type NormalizedZoneCollation,
    type ZoneCollationStatus,
} from "@/lib/department-reports-analytics"

function normalizeReportRow(r: typeof programmeDepartmentReports.$inferSelect): NormalizedDepartmentReport {
    return {
        id: r.id,
        programmeId: r.programmeId,
        campZoneId: r.campZoneId || null,
        departmentId: r.departmentId,
        status: (r.status as DepartmentReportStatus) || "DRAFT",
        executiveSummary: r.executiveSummary || "",
        activitiesExecuted: Array.isArray(r.activitiesExecutedJson) ? r.activitiesExecutedJson : [],
        achievements: r.achievements || "",
        challenges: Array.isArray(r.challengesJson) ? r.challengesJson : [],
        nextEditionRecommendations: Array.isArray(r.nextEditionRecommendationsJson)
            ? r.nextEditionRecommendationsJson
            : [],
        resourceMetrics:
            r.resourceMetricsJson && typeof r.resourceMetricsJson === "object" ? r.resourceMetricsJson : {},
        attachments: Array.isArray(r.attachmentsJson) ? r.attachmentsJson : [],
        submittedByUserId: r.submittedByUserId || null,
        submittedByName: r.submittedByName || "",
        submittedByPhone: r.submittedByPhone || "",
        submittedAt: r.submittedAt ? new Date(r.submittedAt).toISOString() : null,
        reviewedByUserId: r.reviewedByUserId || null,
        reviewedByName: r.reviewedByName || "",
        reviewedAt: r.reviewedAt ? new Date(r.reviewedAt).toISOString() : null,
        reviewFeedback: r.reviewFeedback || "",
        updatedAt: r.updatedAt ? new Date(r.updatedAt).toISOString() : null,
    }
}

function normalizeCollationRow(c: typeof programmeZoneReportCollations.$inferSelect): NormalizedZoneCollation {
    return {
        id: c.id,
        programmeId: c.programmeId,
        campZoneId: c.campZoneId || null,
        status: (c.status as ZoneCollationStatus) || "IN_PROGRESS",
        zonalOverview: c.zonalOverview || "",
        keyHighlights: c.keyHighlights || "",
        crossDepartmentalBottlenecks: c.crossDepartmentalBottlenecks || "",
        nextEditionRoadmap: c.nextEditionRoadmap || "",
        collatedByName: c.collatedByName || "",
        collatedAt: c.collatedAt ? new Date(c.collatedAt).toISOString() : null,
        updatedAt: c.updatedAt ? new Date(c.updatedAt).toISOString() : null,
    }
}

function revalidateDepartmentReportPaths(programmeId: string) {
    revalidatePath(`/dashboard/admin/programmes/${programmeId}/departments`)
    revalidatePath(`/dashboard/admin/programmes/${programmeId}/departments/collated-report`)
    revalidatePath(`/programmes/${programmeId}/departments/report`)
}

export async function getDepartmentReportsWorkspace(programmeId: string) {
    try {
        const [programme] = await db
            .select({
                id: programmes.id,
                title: programmes.title,
                startDate: programmes.startDate,
                endDate: programmes.endDate,
                venue: programmes.venue,
            })
            .from(programmes)
            .where(eq(programmes.id, programmeId))
            .limit(1)

        if (!programme) {
            return { success: false, error: "Programme not found" }
        }

        const [zones, departments, reportRows, collationRows, kpiRows] = await Promise.all([
            db
                .select({
                    id: programmeCampZones.id,
                    code: programmeCampZones.code,
                    name: programmeCampZones.name,
                    venueName: programmeCampZones.venueName,
                    state: programmeCampZones.state,
                })
                .from(programmeCampZones)
                .where(eq(programmeCampZones.programmeId, programmeId))
                .orderBy(asc(programmeCampZones.sortOrder), asc(programmeCampZones.name)),
            db
                .select({
                    id: programmeDepartments.id,
                    code: programmeDepartments.code,
                    name: programmeDepartments.name,
                    leadOfficerName: programmeDepartments.leadOfficerName,
                    leadOfficerPhone: programmeDepartments.leadOfficerPhone,
                    campZoneId: programmeDepartments.campZoneId,
                })
                .from(programmeDepartments)
                .where(eq(programmeDepartments.programmeId, programmeId))
                .orderBy(asc(programmeDepartments.displayOrder), asc(programmeDepartments.name)),
            db
                .select()
                .from(programmeDepartmentReports)
                .where(eq(programmeDepartmentReports.programmeId, programmeId))
                .orderBy(desc(programmeDepartmentReports.updatedAt)),
            db
                .select()
                .from(programmeZoneReportCollations)
                .where(eq(programmeZoneReportCollations.programmeId, programmeId))
                .orderBy(desc(programmeZoneReportCollations.updatedAt)),
            db
                .select({
                    departmentId: programmeDepartmentAssessments.departmentId,
                    campZoneId: programmeDepartmentAssessments.campZoneId,
                    overallRating: programmeDepartmentAssessments.overallRating,
                })
                .from(programmeDepartmentAssessments)
                .where(eq(programmeDepartmentAssessments.programmeId, programmeId)),
        ])

        // Compute average delegate KPI rating per (departmentId, zoneId) and global fallback
        const kpiSums = new Map<string, { sum: number; count: number }>()
        for (const row of kpiRows) {
            const zKey = `${row.departmentId}::${row.campZoneId || "MAIN"}`
            const gKey = `${row.departmentId}::GLOBAL`
            for (const k of [zKey, gKey]) {
                const prev = kpiSums.get(k) || { sum: 0, count: 0 }
                prev.sum += Number(row.overallRating || 0)
                prev.count++
                kpiSums.set(k, prev)
            }
        }
        const kpiByDeptZone: Record<string, number> = {}
        for (const [k, v] of kpiSums.entries()) {
            if (v.count > 0) kpiByDeptZone[k] = Number((v.sum / v.count).toFixed(2))
        }

        const reports = reportRows.map(normalizeReportRow)
        const collations = collationRows.map(normalizeCollationRow)

        const analytics = computeDepartmentReportAnalytics({
            zones,
            departments,
            reports,
            collations,
            kpiByDeptZone,
        })

        return {
            success: true,
            programme: {
                id: programme.id,
                title: programme.title,
                venue: programme.venue || "",
                startDate: programme.startDate ? new Date(programme.startDate).toISOString() : null,
                endDate: programme.endDate ? new Date(programme.endDate).toISOString() : null,
            },
            zones,
            departments,
            reports,
            collations,
            analytics,
        }
    } catch (error: any) {
        console.error("getDepartmentReportsWorkspace error:", error)
        return { success: false, error: error.message || "Failed to load department reports workspace" }
    }
}

export async function prefillDepartmentReportFromLogs(
    programmeId: string,
    departmentId: string,
    campZoneId?: string | null
) {
    try {
        const whereConds = [
            eq(programmeDepartmentActivityLogs.programmeId, programmeId),
            eq(programmeDepartmentActivityLogs.departmentId, departmentId),
        ]
        if (campZoneId) {
            whereConds.push(eq(programmeDepartmentActivityLogs.campZoneId, campZoneId))
        }

        const logs = await db
            .select()
            .from(programmeDepartmentActivityLogs)
            .where(and(...whereConds))
            .orderBy(asc(programmeDepartmentActivityLogs.activityDate))

        const activitiesExecuted: DepartmentReportActivityItem[] = logs.map((l) => ({
            title: l.title,
            dateOrDay: l.activityDate ? new Date(l.activityDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) : "",
            outcome: l.summary,
        }))

        const challenges: DepartmentReportChallengeItem[] = logs
            .filter((l) => l.challengesEncountered && l.challengesEncountered.trim().length > 0)
            .map((l) => ({
                category: l.activityType || "Operations",
                issue: l.challengesEncountered!.trim(),
                rootCause: "",
                severity: l.activityType === "INCIDENT_REPORT" ? "HIGH" : "MEDIUM",
                mitigationTaken: "",
            }))

        const nextEditionRecommendations: DepartmentReportRecommendationItem[] = logs
            .filter((l) => l.actionItems && l.actionItems.trim().length > 0)
            .map((l) => ({
                action: l.actionItems!.trim(),
                priority: "SHOULD_DO",
                timeline: "PRE_CAMP",
                ownerRole: l.officerInCharge || "",
            }))

        const executiveSummary =
            logs.length > 0
                ? `Compiled from ${logs.length} logged operational update(s): ${logs
                      .slice(0, 3)
                      .map((l) => l.title)
                      .join("; ")}.`
                : ""

        return {
            success: true,
            logCount: logs.length,
            executiveSummary,
            activitiesExecuted,
            challenges,
            nextEditionRecommendations,
        }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to pull daily logs" }
    }
}

export async function saveDepartmentReport(data: {
    id?: string
    programmeId: string
    campZoneId?: string | null
    departmentId: string
    status: "DRAFT" | "SUBMITTED"
    executiveSummary: string
    activitiesExecuted: DepartmentReportActivityItem[]
    achievements?: string
    challenges: DepartmentReportChallengeItem[]
    nextEditionRecommendations: DepartmentReportRecommendationItem[]
    resourceMetrics?: DepartmentReportResourceMetrics
    attachments?: DepartmentReportAttachment[]
    submittedByName?: string
    submittedByPhone?: string
    isPublicSubmission?: boolean
}) {
    try {
        const session = await getServerSession()
        if (!data.isPublicSubmission) {
            if (!session?.user?.id) return { success: false, error: "Unauthorized" }
            if (data.campZoneId) {
                const perm = await checkZoneWritePermission(data.programmeId, data.campZoneId)
                if (!perm.allowed) {
                    return { success: false, error: perm.error || "You do not have write permission for this camp zone." }
                }
            }
        }

        if (!data.departmentId) return { success: false, error: "Please select a department." }
        if (!data.executiveSummary?.trim()) {
            return { success: false, error: "Executive summary is required." }
        }

        const zoneId = data.campZoneId || null
        const cleanActivities = (data.activitiesExecuted || []).filter((a) => a.title?.trim() || a.outcome?.trim())
        const cleanChallenges = (data.challenges || []).filter((c) => c.issue?.trim())
        const cleanRecs = (data.nextEditionRecommendations || []).filter((r) => r.action?.trim())
        const cleanAttachments = (data.attachments || []).filter((a) => a.url?.trim())

        // Upsert by (programmeId, departmentId, campZoneId) if no explicit id
        let existingId = data.id || null
        if (!existingId) {
            const existingRows = await db
                .select({ id: programmeDepartmentReports.id })
                .from(programmeDepartmentReports)
                .where(
                    and(
                        eq(programmeDepartmentReports.programmeId, data.programmeId),
                        eq(programmeDepartmentReports.departmentId, data.departmentId),
                        zoneId
                            ? eq(programmeDepartmentReports.campZoneId, zoneId)
                            : isNull(programmeDepartmentReports.campZoneId)
                    )
                )
                .limit(1)
            if (existingRows[0]) existingId = existingRows[0].id
        }

        const now = new Date()
        const submitterName = (data.submittedByName || session?.user?.name || "Department Officer").trim()

        const payload = {
            campZoneId: zoneId,
            departmentId: data.departmentId,
            status: data.status,
            executiveSummary: data.executiveSummary.trim(),
            activitiesExecutedJson: cleanActivities,
            achievements: data.achievements?.trim() || null,
            challengesJson: cleanChallenges,
            nextEditionRecommendationsJson: cleanRecs,
            resourceMetricsJson: data.resourceMetrics || {},
            attachmentsJson: cleanAttachments,
            submittedByUserId: session?.user?.id || null,
            submittedByName: submitterName,
            submittedByPhone: data.submittedByPhone?.trim() || null,
            submittedAt: data.status === "SUBMITTED" ? now : undefined,
            updatedAt: now,
        }

        if (existingId) {
            await db
                .update(programmeDepartmentReports)
                .set(payload)
                .where(eq(programmeDepartmentReports.id, existingId))
        } else {
            existingId = uuidv4()
            await db.insert(programmeDepartmentReports).values({
                id: existingId,
                programmeId: data.programmeId,
                ...payload,
                submittedAt: data.status === "SUBMITTED" ? now : null,
            })
        }

        revalidateDepartmentReportPaths(data.programmeId)
        return { success: true, id: existingId }
    } catch (error: any) {
        console.error("saveDepartmentReport error:", error)
        return { success: false, error: error.message || "Failed to save department report" }
    }
}

export async function reviewDepartmentReport(data: {
    reportId: string
    programmeId: string
    decision: "APPROVED" | "NEEDS_REVISION"
    feedback?: string
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const [rep] = await db
            .select()
            .from(programmeDepartmentReports)
            .where(eq(programmeDepartmentReports.id, data.reportId))
            .limit(1)

        if (!rep) return { success: false, error: "Report not found." }

        if (rep.campZoneId) {
            const perm = await checkZoneWritePermission(data.programmeId, rep.campZoneId)
            if (!perm.allowed) {
                return { success: false, error: perm.error || "You do not have permission to review reports for this zone." }
            }
        }

        await db
            .update(programmeDepartmentReports)
            .set({
                status: data.decision,
                reviewedByUserId: session.user.id,
                reviewedByName: session.user.name || "Zone Admin",
                reviewedAt: new Date(),
                reviewFeedback: data.feedback?.trim() || null,
                updatedAt: new Date(),
            })
            .where(eq(programmeDepartmentReports.id, data.reportId))

        revalidateDepartmentReportPaths(data.programmeId)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to review report" }
    }
}

export async function saveZoneReportCollation(data: {
    programmeId: string
    campZoneId?: string | null
    status: ZoneCollationStatus
    zonalOverview: string
    keyHighlights?: string
    crossDepartmentalBottlenecks?: string
    nextEditionRoadmap?: string
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const zoneId = data.campZoneId || null
        if (zoneId) {
            const perm = await checkZoneWritePermission(data.programmeId, zoneId)
            if (!perm.allowed) {
                return { success: false, error: perm.error || "You do not have permission to collate reports for this zone." }
            }
        }

        const [existing] = await db
            .select({ id: programmeZoneReportCollations.id })
            .from(programmeZoneReportCollations)
            .where(
                and(
                    eq(programmeZoneReportCollations.programmeId, data.programmeId),
                    zoneId
                        ? eq(programmeZoneReportCollations.campZoneId, zoneId)
                        : isNull(programmeZoneReportCollations.campZoneId)
                )
            )
            .limit(1)

        const now = new Date()
        const payload = {
            status: data.status,
            zonalOverview: data.zonalOverview?.trim() || null,
            keyHighlights: data.keyHighlights?.trim() || null,
            crossDepartmentalBottlenecks: data.crossDepartmentalBottlenecks?.trim() || null,
            nextEditionRoadmap: data.nextEditionRoadmap?.trim() || null,
            collatedByUserId: session.user.id,
            collatedByName: session.user.name || "Zone Coordinator",
            collatedAt: data.status === "COLLATED" || data.status === "PUBLISHED" ? now : undefined,
            updatedAt: now,
        }

        if (existing) {
            await db
                .update(programmeZoneReportCollations)
                .set(payload)
                .where(eq(programmeZoneReportCollations.id, existing.id))
        } else {
            await db.insert(programmeZoneReportCollations).values({
                id: uuidv4(),
                programmeId: data.programmeId,
                campZoneId: zoneId,
                ...payload,
                collatedAt: data.status === "COLLATED" || data.status === "PUBLISHED" ? now : null,
            })
        }

        revalidateDepartmentReportPaths(data.programmeId)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to save zonal collation" }
    }
}
