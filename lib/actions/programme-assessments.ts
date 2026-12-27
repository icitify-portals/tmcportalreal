"use server"

import axios from "axios"
import { v4 as uuidv4 } from "uuid"
import { revalidatePath } from "next/cache"
import { eq, and, or, desc, asc, inArray, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/mysql-core"
import { db } from "@/lib/db"
import {
    programmes,
    programmeClasses,
    programmeSchedules,
    programmeCampZones,
    programmeRegistrations,
    programmeAssessments,
    programmeAssessmentQuestions,
    programmeAssessmentAttempts,
    programmeAssessmentAnswers,
    users,
    members,
} from "@/lib/db/schema"
import { getServerSession } from "@/lib/session"
import { resolveClassCodeFromProfession } from "@/lib/class-assignment"
import {
    getCachedAssessmentBundle,
    setCachedAssessmentBundle,
    invalidateCachedAssessmentBundle,
    saveExamDraftToRedis,
    getExamDraftFromRedis,
    clearExamDraftInRedis,
    type CachedAssessmentBundle,
} from "@/lib/exam-redis"

export interface ProgrammeAssessmentConfig {
    passMarkPercent: number
    distinctionPercent: number
    scoringMode: "WEIGHTED_AVERAGE" | "SIMPLE_AVERAGE" | "FINAL_EXAM_ONLY"
    allowSelfClassPick: boolean
    showScoreOnCertificate: boolean
    excellenceCertTitle: string
    meritCertTitle: string
    participationCertTitle: string
}

const DEFAULT_CONFIG: ProgrammeAssessmentConfig = {
    passMarkPercent: 55,
    distinctionPercent: 75,
    scoringMode: "WEIGHTED_AVERAGE",
    allowSelfClassPick: true,
    showScoreOnCertificate: false,
    excellenceCertTitle: "CERTIFICATE OF EXCELLENCE",
    meritCertTitle: "CERTIFICATE OF MERIT",
    participationCertTitle: "CERTIFICATE OF PARTICIPATION",
}

function normalizeConfig(raw: any): ProgrammeAssessmentConfig {
    return {
        ...DEFAULT_CONFIG,
        ...(raw && typeof raw === "object" ? raw : {}),
        passMarkPercent: Number(raw?.passMarkPercent ?? DEFAULT_CONFIG.passMarkPercent),
        distinctionPercent: Number(raw?.distinctionPercent ?? DEFAULT_CONFIG.distinctionPercent),
    }
}

function revalidateAssessmentPaths(programmeId: string) {
    revalidatePath(`/dashboard/admin/programmes/${programmeId}/assessments`)
    revalidatePath(`/dashboard/admin/programmes/${programmeId}/schedule`)
    revalidatePath(`/programmes/${programmeId}/assessments`)
    revalidatePath(`/programmes/${programmeId}/schedule`)
}

async function getOrLoadAssessmentBundle(assessmentId: string): Promise<CachedAssessmentBundle | null> {
    const cached = await getCachedAssessmentBundle(assessmentId)
    if (cached) return cached

    const [assessment] = await db
        .select()
        .from(programmeAssessments)
        .where(eq(programmeAssessments.id, assessmentId))
        .limit(1)
    if (!assessment) return null

    const questions = await db
        .select()
        .from(programmeAssessmentQuestions)
        .where(eq(programmeAssessmentQuestions.assessmentId, assessmentId))
        .orderBy(asc(programmeAssessmentQuestions.sortOrder))

    const bundle: CachedAssessmentBundle = {
        assessment: {
            id: assessment.id,
            programmeId: assessment.programmeId,
            campClassId: assessment.campClassId || null,
            title: assessment.title,
            type: assessment.type,
            scope: assessment.scope,
            durationMinutes: assessment.durationMinutes ?? 30,
            passMarkPercent: assessment.passMarkPercent ?? 55,
            weightPercent: assessment.weightPercent ?? 100,
            maxAttempts: assessment.maxAttempts ?? 1,
            shuffleQuestions: Boolean(assessment.shuffleQuestions),
            isPublished: Boolean(assessment.isPublished),
            startsAt: assessment.startsAt ? new Date(assessment.startsAt).toISOString() : null,
            endsAt: assessment.endsAt ? new Date(assessment.endsAt).toISOString() : null,
        },
        questions: questions.map((q) => ({
            id: q.id,
            questionType: q.questionType,
            prompt: q.prompt,
            options: Array.isArray(q.optionsJson) ? (q.optionsJson as string[]) : [],
            correctOptionIndex: q.correctOptionIndex ?? null,
            maxMarks: parseFloat(q.maxMarks || "1"),
        })),
    }

    await setCachedAssessmentBundle(assessmentId, bundle)
    return bundle
}

// ============================================================================
// 1. PROGRAMME ASSESSMENT CONFIG & CLASSES
// ============================================================================

export async function updateProgrammeAssessmentConfig(
    programmeId: string,
    config: Partial<ProgrammeAssessmentConfig>
) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const [prog] = await db
            .select({ assessmentConfig: programmes.assessmentConfig })
            .from(programmes)
            .where(eq(programmes.id, programmeId))
            .limit(1)
        if (!prog) return { success: false, error: "Programme not found" }

        const merged = normalizeConfig({ ...(prog.assessmentConfig as any), ...config })
        await db
            .update(programmes)
            .set({ assessmentConfig: merged })
            .where(eq(programmes.id, programmeId))

        revalidateAssessmentPaths(programmeId)
        return { success: true, config: merged }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to update assessment config" }
    }
}

export async function createOrUpdateProgrammeClass(data: {
    id?: string
    programmeId: string
    code: string
    name: string
    description?: string
    language?: string
    capacity?: number | null
    sortOrder?: number
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const cleanCode = data.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "")
        if (!cleanCode || !data.name.trim()) {
            return { success: false, error: "Class code and name are required." }
        }

        if (data.id) {
            await db
                .update(programmeClasses)
                .set({
                    code: cleanCode,
                    name: data.name.trim(),
                    description: data.description?.trim() || null,
                    language: data.language?.trim() || "English",
                    capacity: data.capacity ?? null,
                    sortOrder: data.sortOrder ?? 0,
                    updatedAt: new Date(),
                })
                .where(and(eq(programmeClasses.id, data.id), eq(programmeClasses.programmeId, data.programmeId)))
        } else {
            await db.insert(programmeClasses).values({
                id: uuidv4(),
                programmeId: data.programmeId,
                code: cleanCode,
                name: data.name.trim(),
                description: data.description?.trim() || null,
                language: data.language?.trim() || "English",
                capacity: data.capacity ?? null,
                sortOrder: data.sortOrder ?? 0,
                isActive: true,
            })
        }

        revalidateAssessmentPaths(data.programmeId)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to save class" }
    }
}

export async function deleteProgrammeClass(classId: string, programmeId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }
    try {
        await db
            .delete(programmeClasses)
            .where(and(eq(programmeClasses.id, classId), eq(programmeClasses.programmeId, programmeId)))
        revalidateAssessmentPaths(programmeId)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to delete class" }
    }
}

export async function assignDelegateToClass(registrationId: string, campClassId: string | null) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }
    try {
        const [reg] = await db
            .select({ id: programmeRegistrations.id, programmeId: programmeRegistrations.programmeId })
            .from(programmeRegistrations)
            .where(eq(programmeRegistrations.id, registrationId))
            .limit(1)
        if (!reg) return { success: false, error: "Registration not found" }

        await db
            .update(programmeRegistrations)
            .set({ campClassId: campClassId || null })
            .where(eq(programmeRegistrations.id, registrationId))

        revalidateAssessmentPaths(reg.programmeId)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to assign class" }
    }
}

export async function bulkAssignDelegatesToClass(
    programmeId: string,
    registrationIds: string[],
    campClassId: string | null
) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }
    if (!registrationIds || registrationIds.length === 0) {
        return { success: false, error: "Select at least one delegate." }
    }

    try {
        if (campClassId) {
            const [cls] = await db
                .select({ id: programmeClasses.id })
                .from(programmeClasses)
                .where(and(eq(programmeClasses.id, campClassId), eq(programmeClasses.programmeId, programmeId)))
                .limit(1)
            if (!cls) return { success: false, error: "Target camp class not found." }
        }

        for (let i = 0; i < registrationIds.length; i += 200) {
            const chunk = registrationIds.slice(i, i + 200)
            await db
                .update(programmeRegistrations)
                .set({ campClassId: campClassId || null })
                .where(
                    and(
                        eq(programmeRegistrations.programmeId, programmeId),
                        inArray(programmeRegistrations.id, chunk)
                    )
                )
        }

        revalidateAssessmentPaths(programmeId)
        return { success: true, updatedCount: registrationIds.length }
    } catch (error: any) {
        return { success: false, error: error.message || "Bulk assignment failed" }
    }
}

export async function getDelegateClassRoster(
    programmeId: string,
    options?: {
        campZoneId?: string | null // null/undefined = all, "UNASSIGNED" = no zone
        campClassId?: string | null // null/undefined = all, "UNASSIGNED" = no class
        search?: string
        page?: number
        pageSize?: number
    }
) {
    const session = await getServerSession()
    if (!session?.user?.id) {
        return { success: false, error: "Unauthorized", delegates: [] as any[], zones: [] as any[], classes: [] as any[], total: 0 }
    }

    try {
        const m1 = alias(members, "m_by_member")
        const m2 = alias(members, "m_by_user")

        const [zones, classes, allRegs] = await Promise.all([
            db
                .select({
                    id: programmeCampZones.id,
                    code: programmeCampZones.code,
                    name: programmeCampZones.name,
                })
                .from(programmeCampZones)
                .where(eq(programmeCampZones.programmeId, programmeId))
                .orderBy(asc(programmeCampZones.sortOrder), asc(programmeCampZones.name)),
            db
                .select({
                    id: programmeClasses.id,
                    code: programmeClasses.code,
                    name: programmeClasses.name,
                })
                .from(programmeClasses)
                .where(eq(programmeClasses.programmeId, programmeId))
                .orderBy(asc(programmeClasses.sortOrder), asc(programmeClasses.name)),
            db
                .select({
                    id: programmeRegistrations.id,
                    name: programmeRegistrations.name,
                    email: programmeRegistrations.email,
                    phone: programmeRegistrations.phone,
                    state: programmeRegistrations.state,
                    status: programmeRegistrations.status,
                    campZoneId: programmeRegistrations.campZoneId,
                    campClassId: programmeRegistrations.campClassId,
                    occ1: m1.occupation,
                    occ2: m2.occupation,
                    dob1: m1.dateOfBirth,
                    dob2: m2.dateOfBirth,
                })
                .from(programmeRegistrations)
                .leftJoin(m1, eq(programmeRegistrations.memberId, m1.id))
                .leftJoin(m2, eq(programmeRegistrations.userId, m2.userId))
                .where(eq(programmeRegistrations.programmeId, programmeId))
                .orderBy(asc(programmeRegistrations.name)),
        ])

        const zoneMap = new Map(zones.map((z) => [z.id, z]))
        const classMap = new Map(classes.map((c) => [c.id, c]))

        // Deduplicate in case a user has multiple member rows
        const seen = new Set<string>()
        const deduped: Array<{
            id: string
            name: string
            email: string
            phone: string
            state: string
            status: string
            campZoneId: string | null
            campZoneCode: string
            campZoneName: string
            campClassId: string | null
            campClassCode: string
            campClassName: string
            occupation: string
        }> = []

        const zoneStatsMap = new Map<string, { total: number; assigned: number }>()
        const classCountsMap = new Map<string, number>()
        let totalAssigned = 0

        for (const r of allRegs) {
            if (seen.has(r.id)) continue
            seen.add(r.id)

            const zKey = r.campZoneId || "UNASSIGNED"
            const zs = zoneStatsMap.get(zKey) || { total: 0, assigned: 0 }
            zs.total++
            if (r.campClassId) {
                zs.assigned++
                totalAssigned++
                classCountsMap.set(r.campClassId, (classCountsMap.get(r.campClassId) || 0) + 1)
            } else {
                classCountsMap.set("UNASSIGNED", (classCountsMap.get("UNASSIGNED") || 0) + 1)
            }
            zoneStatsMap.set(zKey, zs)

            const zone = r.campZoneId ? zoneMap.get(r.campZoneId) : null
            const cls = r.campClassId ? classMap.get(r.campClassId) : null
            const occupation = (r.occ1 || r.occ2 || "").trim()

            deduped.push({
                id: r.id,
                name: r.name,
                email: r.email,
                phone: r.phone || "",
                state: r.state || "",
                status: r.status || "REGISTERED",
                campZoneId: r.campZoneId || null,
                campZoneCode: zone?.code || "",
                campZoneName: zone?.name || "",
                campClassId: r.campClassId || null,
                campClassCode: cls?.code || "",
                campClassName: cls?.name || "",
                occupation,
            })
        }

        const q = (options?.search || "").trim().toLowerCase()
        const filtered = deduped.filter((d) => {
            if (options?.campZoneId === "UNASSIGNED") {
                if (d.campZoneId) return false
            } else if (options?.campZoneId) {
                if (d.campZoneId !== options.campZoneId) return false
            }

            if (options?.campClassId === "UNASSIGNED") {
                if (d.campClassId) return false
            } else if (options?.campClassId) {
                if (d.campClassId !== options.campClassId) return false
            }

            if (q) {
                const hay = `${d.name} ${d.email} ${d.phone} ${d.state} ${d.occupation} ${d.campZoneCode} ${d.campClassName}`.toLowerCase()
                if (!hay.includes(q)) return false
            }
            return true
        })

        const pageSize = Math.min(200, Math.max(10, options?.pageSize || 50))
        const total = filtered.length
        const totalPages = Math.max(1, Math.ceil(total / pageSize))
        const page = Math.min(totalPages, Math.max(1, options?.page || 1))
        const slice = filtered.slice((page - 1) * pageSize, page * pageSize)

        return {
            success: true,
            totalAll: deduped.length,
            totalAssigned,
            totalUnassigned: deduped.length - totalAssigned,
            total,
            page,
            pageSize,
            totalPages,
            zones: zones.map((z) => ({
                ...z,
                total: zoneStatsMap.get(z.id)?.total || 0,
                assigned: zoneStatsMap.get(z.id)?.assigned || 0,
            })),
            unassignedZoneStats: zoneStatsMap.get("UNASSIGNED") || { total: 0, assigned: 0 },
            classes: classes.map((c) => ({
                ...c,
                assignedCount: classCountsMap.get(c.id) || 0,
            })),
            unassignedClassCount: classCountsMap.get("UNASSIGNED") || 0,
            delegates: slice,
        }
    } catch (error: any) {
        console.error("getDelegateClassRoster error:", error)
        return { success: false, error: error.message || "Failed to load delegate roster", delegates: [] as any[], zones: [] as any[], classes: [] as any[], total: 0 }
    }
}

export async function autoAssignDelegatesByProfession(
    programmeId: string,
    options?: {
        campZoneId?: string | null // null/undefined = all zones, "UNASSIGNED" = delegates with no zone
        overwriteExisting?: boolean
        includeEldersByAge?: boolean
    }
) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const classes = await db
            .select({ id: programmeClasses.id, code: programmeClasses.code, name: programmeClasses.name })
            .from(programmeClasses)
            .where(eq(programmeClasses.programmeId, programmeId))

        if (classes.length === 0) {
            return { success: false, error: "No camp classes configured for this programme yet." }
        }

        const classIdByCode = new Map<string, string>()
        for (const c of classes) classIdByCode.set(c.code.toUpperCase(), c.id)
        const availableCodes = new Set(classIdByCode.keys())

        const m1 = alias(members, "m_auto_member")
        const m2 = alias(members, "m_auto_user")

        const rows = await db
            .select({
                id: programmeRegistrations.id,
                campZoneId: programmeRegistrations.campZoneId,
                campClassId: programmeRegistrations.campClassId,
                occ1: m1.occupation,
                occ2: m2.occupation,
                dob1: m1.dateOfBirth,
                dob2: m2.dateOfBirth,
            })
            .from(programmeRegistrations)
            .leftJoin(m1, eq(programmeRegistrations.memberId, m1.id))
            .leftJoin(m2, eq(programmeRegistrations.userId, m2.userId))
            .where(eq(programmeRegistrations.programmeId, programmeId))

        const seen = new Set<string>()
        const idsByTargetClass = new Map<string, string[]>()
        const countsByCode: Record<string, number> = {}
        let skippedAlreadyAssigned = 0
        let unmatchedNoProfession = 0

        for (const r of rows) {
            if (seen.has(r.id)) continue
            seen.add(r.id)

            if (options?.campZoneId === "UNASSIGNED") {
                if (r.campZoneId) continue
            } else if (options?.campZoneId) {
                if (r.campZoneId !== options.campZoneId) continue
            }

            if (r.campClassId && !options?.overwriteExisting) {
                skippedAlreadyAssigned++
                continue
            }

            const rule = resolveClassCodeFromProfession({
                occupation: r.occ1 || r.occ2,
                dateOfBirth: r.dob1 || r.dob2,
                includeEldersByAge: options?.includeEldersByAge ?? true,
                availableCodes,
            })

            if (!rule) {
                unmatchedNoProfession++
                continue
            }

            const targetClassId = classIdByCode.get(rule.classCode)
            if (!targetClassId) {
                unmatchedNoProfession++
                continue
            }

            const arr = idsByTargetClass.get(targetClassId) || []
            arr.push(r.id)
            idsByTargetClass.set(targetClassId, arr)
            countsByCode[rule.classCode] = (countsByCode[rule.classCode] || 0) + 1
        }

        let assignedCount = 0
        for (const [targetClassId, regIds] of idsByTargetClass.entries()) {
            for (let i = 0; i < regIds.length; i += 200) {
                const chunk = regIds.slice(i, i + 200)
                await db
                    .update(programmeRegistrations)
                    .set({ campClassId: targetClassId })
                    .where(
                        and(
                            eq(programmeRegistrations.programmeId, programmeId),
                            inArray(programmeRegistrations.id, chunk)
                        )
                    )
                assignedCount += chunk.length
            }
        }

        revalidateAssessmentPaths(programmeId)
        return {
            success: true,
            assignedCount,
            skippedAlreadyAssigned,
            unmatchedNoProfession,
            countsByCode,
        }
    } catch (error: any) {
        console.error("autoAssignDelegatesByProfession error:", error)
        return { success: false, error: error.message || "Auto-assignment failed" }
    }
}

export async function selectOwnCampClass(programmeId: string, campClassId: string, regId?: string) {
    try {
        const session = await getServerSession()
        const [prog] = await db
            .select({ assessmentConfig: programmes.assessmentConfig })
            .from(programmes)
            .where(eq(programmes.id, programmeId))
            .limit(1)
        const cfg = normalizeConfig(prog?.assessmentConfig)
        if (!cfg.allowSelfClassPick) {
            return { success: false, error: "Self class selection is closed. Please contact a camp coordinator." }
        }

        const [cls] = await db
            .select({ id: programmeClasses.id, name: programmeClasses.name })
            .from(programmeClasses)
            .where(and(eq(programmeClasses.id, campClassId), eq(programmeClasses.programmeId, programmeId)))
            .limit(1)
        if (!cls) return { success: false, error: "Selected class not found." }

        let targetRegId = regId || null
        if (!targetRegId && (session?.user?.id || session?.user?.email)) {
            const conds = []
            if (session.user.id) conds.push(eq(programmeRegistrations.userId, session.user.id))
            if (session.user.email) conds.push(sql`LOWER(TRIM(${programmeRegistrations.email})) = LOWER(TRIM(${session.user.email}))`)
            const [r] = await db
                .select({ id: programmeRegistrations.id })
                .from(programmeRegistrations)
                .where(and(eq(programmeRegistrations.programmeId, programmeId), or(...conds)))
                .orderBy(desc(programmeRegistrations.registeredAt))
                .limit(1)
            targetRegId = r?.id || null
        }

        if (!targetRegId) return { success: false, error: "Registration not found. Please sign in or open via your Access Slip." }

        await db
            .update(programmeRegistrations)
            .set({ campClassId: cls.id })
            .where(eq(programmeRegistrations.id, targetRegId))

        revalidateAssessmentPaths(programmeId)
        return { success: true, className: cls.name }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to select class" }
    }
}

// ============================================================================
// 2. ASSESSMENT & QUESTION BUILDER
// ============================================================================

export async function createOrUpdateAssessment(data: {
    id?: string
    programmeId: string
    campClassId?: string | null
    scheduleId?: string | null
    title: string
    description?: string
    type: "CBT" | "THEORY" | "HYBRID"
    scope: "LECTURE" | "FINAL_EXAM"
    durationMinutes?: number
    passMarkPercent?: number
    weightPercent?: number
    maxAttempts?: number
    shuffleQuestions?: boolean
    isPublished?: boolean
    startsAt?: string | null
    endsAt?: string | null
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        if (!data.title.trim()) return { success: false, error: "Assessment title is required." }

        const payload = {
            campClassId: data.campClassId || null,
            scheduleId: data.scheduleId || null,
            title: data.title.trim(),
            description: data.description?.trim() || null,
            type: data.type || "HYBRID",
            scope: data.scope || "LECTURE",
            durationMinutes: data.durationMinutes ?? 30,
            passMarkPercent: data.passMarkPercent ?? 55,
            weightPercent: data.weightPercent ?? 100,
            maxAttempts: data.maxAttempts ?? 1,
            shuffleQuestions: data.shuffleQuestions ?? true,
            isPublished: data.isPublished ?? false,
            startsAt: data.startsAt ? new Date(data.startsAt) : null,
            endsAt: data.endsAt ? new Date(data.endsAt) : null,
        }

        if (data.id) {
            await db
                .update(programmeAssessments)
                .set({ ...payload, updatedAt: new Date() })
                .where(and(eq(programmeAssessments.id, data.id), eq(programmeAssessments.programmeId, data.programmeId)))
            await invalidateCachedAssessmentBundle(data.id)
            revalidateAssessmentPaths(data.programmeId)
            return { success: true, id: data.id }
        } else {
            const id = uuidv4()
            await db.insert(programmeAssessments).values({
                id,
                programmeId: data.programmeId,
                ...payload,
                createdBy: session.user.id,
            })
            revalidateAssessmentPaths(data.programmeId)
            return { success: true, id }
        }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to save assessment" }
    }
}

export async function togglePublishAssessment(assessmentId: string, programmeId: string, isPublished: boolean) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }
    try {
        await db
            .update(programmeAssessments)
            .set({ isPublished, updatedAt: new Date() })
            .where(and(eq(programmeAssessments.id, assessmentId), eq(programmeAssessments.programmeId, programmeId)))
        await invalidateCachedAssessmentBundle(assessmentId)
        revalidateAssessmentPaths(programmeId)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function deleteAssessment(assessmentId: string, programmeId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }
    try {
        await db
            .delete(programmeAssessments)
            .where(and(eq(programmeAssessments.id, assessmentId), eq(programmeAssessments.programmeId, programmeId)))
        await invalidateCachedAssessmentBundle(assessmentId)
        revalidateAssessmentPaths(programmeId)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function addAssessmentQuestion(data: {
    programmeId: string
    assessmentId: string
    questionType: "MCQ" | "TRUE_FALSE" | "SHORT_THEORY"
    prompt: string
    options?: string[]
    correctOptionIndex?: number | null
    modelAnswer?: string
    rubricKeywords?: string[]
    maxMarks?: number
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        if (!data.prompt.trim()) return { success: false, error: "Question prompt is required." }

        const [maxRow] = await db
            .select({ maxOrder: sql<number>`COALESCE(MAX(${programmeAssessmentQuestions.sortOrder}), 0)` })
            .from(programmeAssessmentQuestions)
            .where(eq(programmeAssessmentQuestions.assessmentId, data.assessmentId))

        const options =
            data.questionType === "TRUE_FALSE"
                ? ["True", "False"]
                : data.questionType === "MCQ"
                ? (data.options || []).map((o) => o.trim()).filter(Boolean)
                : null

        await db.insert(programmeAssessmentQuestions).values({
            id: uuidv4(),
            assessmentId: data.assessmentId,
            questionType: data.questionType,
            prompt: data.prompt.trim(),
            optionsJson: options,
            correctOptionIndex: data.questionType === "SHORT_THEORY" ? null : (data.correctOptionIndex ?? 0),
            modelAnswer: data.modelAnswer?.trim() || null,
            rubricKeywords: (data.rubricKeywords || []).map((k) => k.trim()).filter(Boolean),
            maxMarks: Number(data.maxMarks || (data.questionType === "SHORT_THEORY" ? 5 : 1)).toFixed(2),
            sortOrder: Number(maxRow?.maxOrder || 0) + 1,
        })

        await invalidateCachedAssessmentBundle(data.assessmentId)
        revalidateAssessmentPaths(data.programmeId)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to add question" }
    }
}

export async function updateAssessmentQuestion(data: {
    questionId: string
    programmeId: string
    questionType: "MCQ" | "TRUE_FALSE" | "SHORT_THEORY"
    prompt: string
    options?: string[]
    correctOptionIndex?: number | null
    modelAnswer?: string
    rubricKeywords?: string[]
    maxMarks?: number
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        if (!data.prompt.trim()) return { success: false, error: "Question prompt is required." }

        const [existing] = await db
            .select({ id: programmeAssessmentQuestions.id, assessmentId: programmeAssessmentQuestions.assessmentId })
            .from(programmeAssessmentQuestions)
            .where(eq(programmeAssessmentQuestions.id, data.questionId))
            .limit(1)

        if (!existing) return { success: false, error: "Question not found." }

        const options =
            data.questionType === "TRUE_FALSE"
                ? ["True", "False"]
                : data.questionType === "MCQ"
                ? (data.options || []).map((o) => o.trim()).filter(Boolean)
                : null

        if (data.questionType === "MCQ" && (!options || options.length < 2)) {
            return { success: false, error: "Multiple choice questions require at least 2 options." }
        }

        let safeCorrectIdx: number | null = null
        if (data.questionType === "MCQ" && options) {
            const rawIdx = data.correctOptionIndex ?? 0
            safeCorrectIdx = Math.max(0, Math.min(rawIdx, options.length - 1))
        } else if (data.questionType === "TRUE_FALSE") {
            safeCorrectIdx = data.correctOptionIndex === 1 ? 1 : 0
        }

        await db
            .update(programmeAssessmentQuestions)
            .set({
                questionType: data.questionType,
                prompt: data.prompt.trim(),
                optionsJson: options,
                correctOptionIndex: safeCorrectIdx,
                modelAnswer: data.questionType === "SHORT_THEORY" ? data.modelAnswer?.trim() || null : null,
                rubricKeywords:
                    data.questionType === "SHORT_THEORY"
                        ? (data.rubricKeywords || []).map((k) => k.trim()).filter(Boolean)
                        : [],
                maxMarks: Number(data.maxMarks || (data.questionType === "SHORT_THEORY" ? 5 : 1)).toFixed(2),
            })
            .where(eq(programmeAssessmentQuestions.id, data.questionId))

        await invalidateCachedAssessmentBundle(existing.assessmentId)
        revalidateAssessmentPaths(data.programmeId)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to update question" }
    }
}

export async function deleteAssessmentQuestion(questionId: string, programmeId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }
    try {
        const [q] = await db
            .select({ assessmentId: programmeAssessmentQuestions.assessmentId })
            .from(programmeAssessmentQuestions)
            .where(eq(programmeAssessmentQuestions.id, questionId))
            .limit(1)
        await db.delete(programmeAssessmentQuestions).where(eq(programmeAssessmentQuestions.id, questionId))
        if (q?.assessmentId) await invalidateCachedAssessmentBundle(q.assessmentId)
        revalidateAssessmentPaths(programmeId)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 3. DELEGATE EXAM ENGINE (START, AUTO-SAVE, SUBMIT + AUTO-GRADE CBT)
// ============================================================================

export async function startAssessmentAttempt(assessmentId: string, regId?: string) {
    try {
        const session = await getServerSession()
        const bundle = await getOrLoadAssessmentBundle(assessmentId)
        if (!bundle) return { success: false, error: "Assessment not found." }
        const { assessment, questions } = bundle
        if (!assessment.isPublished) return { success: false, error: "This assessment is not published yet." }

        const now = new Date()
        if (assessment.startsAt && now < new Date(assessment.startsAt)) {
            return { success: false, error: `This assessment opens on ${new Date(assessment.startsAt).toLocaleString()}.` }
        }
        if (assessment.endsAt && now > new Date(assessment.endsAt)) {
            return { success: false, error: "This assessment window has closed." }
        }

        // Resolve registration
        let reg: any = null
        if (regId) {
            const [r] = await db
                .select({
                    id: programmeRegistrations.id,
                    userId: programmeRegistrations.userId,
                    campClassId: programmeRegistrations.campClassId,
                })
                .from(programmeRegistrations)
                .where(and(eq(programmeRegistrations.id, regId), eq(programmeRegistrations.programmeId, assessment.programmeId)))
                .limit(1)
            reg = r || null
        } else if (session?.user?.id || session?.user?.email) {
            const conds = []
            if (session.user.id) conds.push(eq(programmeRegistrations.userId, session.user.id))
            if (session.user.email) conds.push(sql`LOWER(TRIM(${programmeRegistrations.email})) = LOWER(TRIM(${session.user.email}))`)
            const [r] = await db
                .select({
                    id: programmeRegistrations.id,
                    userId: programmeRegistrations.userId,
                    campClassId: programmeRegistrations.campClassId,
                })
                .from(programmeRegistrations)
                .where(and(eq(programmeRegistrations.programmeId, assessment.programmeId), or(...conds)))
                .orderBy(desc(programmeRegistrations.registeredAt))
                .limit(1)
            reg = r || null
        }

        if (!reg) return { success: false, error: "Delegate registration not found." }
        if (assessment.campClassId && reg.campClassId && assessment.campClassId !== reg.campClassId) {
            return { success: false, error: "This assessment belongs to a different camp class." }
        }

        const existingAttempts = await db
            .select({
                id: programmeAssessmentAttempts.id,
                attemptNumber: programmeAssessmentAttempts.attemptNumber,
                startedAt: programmeAssessmentAttempts.startedAt,
                gradingStatus: programmeAssessmentAttempts.gradingStatus,
            })
            .from(programmeAssessmentAttempts)
            .where(
                and(
                    eq(programmeAssessmentAttempts.assessmentId, assessmentId),
                    eq(programmeAssessmentAttempts.registrationId, reg.id)
                )
            )
            .orderBy(desc(programmeAssessmentAttempts.attemptNumber))

        // Resume in-progress attempt if exists
        let attempt = existingAttempts.find((a) => a.gradingStatus === "IN_PROGRESS")
        let isResumed = Boolean(attempt)
        if (!attempt) {
            if (existingAttempts.length >= (assessment.maxAttempts ?? 1)) {
                return { success: false, error: `Maximum attempts (${assessment.maxAttempts ?? 1}) already reached.` }
            }
            const id = uuidv4()
            const nextNo = existingAttempts.length + 1
            await db.insert(programmeAssessmentAttempts).values({
                id,
                programmeId: assessment.programmeId,
                assessmentId,
                registrationId: reg.id,
                userId: reg.userId || session?.user?.id || null,
                attemptNumber: nextNo,
                startedAt: now,
                gradingStatus: "IN_PROGRESS",
            })
            attempt = { id, attemptNumber: nextNo, startedAt: now, gradingStatus: "IN_PROGRESS" }
        }

        // Load draft answers from Redis first (0 MySQL queries on resume!), fallback to MySQL if needed
        const answerMap = new Map<string, { selectedOptionIndex?: number | null; theoryAnswerText?: string }>()
        if (isResumed) {
            const redisDraft = await getExamDraftFromRedis(attempt.id)
            if (redisDraft?.answers) {
                for (const [qId, val] of Object.entries(redisDraft.answers)) {
                    answerMap.set(qId, val)
                }
            } else {
                const savedAnswers = await db
                    .select({
                        questionId: programmeAssessmentAnswers.questionId,
                        selectedOptionIndex: programmeAssessmentAnswers.selectedOptionIndex,
                        theoryAnswerText: programmeAssessmentAnswers.theoryAnswerText,
                    })
                    .from(programmeAssessmentAnswers)
                    .where(eq(programmeAssessmentAnswers.attemptId, attempt.id))
                for (const a of savedAnswers) {
                    answerMap.set(a.questionId, {
                        selectedOptionIndex: a.selectedOptionIndex,
                        theoryAnswerText: a.theoryAnswerText || "",
                    })
                }
            }
        }

        // Never expose correctOptionIndex or modelAnswer to delegate!
        let safeQuestions = questions.map((q) => ({
            id: q.id,
            questionType: q.questionType,
            prompt: q.prompt,
            options: q.options,
            maxMarks: q.maxMarks,
            savedSelectedOptionIndex: answerMap.get(q.id)?.selectedOptionIndex ?? null,
            savedTheoryAnswerText: answerMap.get(q.id)?.theoryAnswerText ?? "",
        }))

        if (assessment.shuffleQuestions) {
            const seed = attempt.id
            safeQuestions = [...safeQuestions].sort((a, b) => {
                const ha = (a.id + seed).split("").reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 9973, 7)
                const hb = (b.id + seed).split("").reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 9973, 7)
                return ha - hb
            })
        }

        return {
            success: true,
            attempt: {
                id: attempt.id,
                startedAt: attempt.startedAt ? new Date(attempt.startedAt).toISOString() : now.toISOString(),
                durationMinutes: assessment.durationMinutes ?? 30,
                title: assessment.title,
                type: assessment.type,
            },
            questions: safeQuestions,
        }
    } catch (error: any) {
        console.error("startAssessmentAttempt error:", error)
        return { success: false, error: error.message || "Could not start assessment" }
    }
}

export async function saveAssessmentDraftAnswers(
    attemptId: string,
    answers: Array<{ questionId: string; selectedOptionIndex?: number | null; theoryAnswerText?: string }>
) {
    try {
        if (!attemptId || !Array.isArray(answers) || answers.length === 0) {
            return { success: true }
        }

        // Primary path: save draft directly to Redis (sub-millisecond, 0 MySQL queries!)
        const draftMap: Record<string, { selectedOptionIndex?: number | null; theoryAnswerText?: string }> = {}
        for (const a of answers) {
            draftMap[a.questionId] = {
                selectedOptionIndex: a.selectedOptionIndex ?? null,
                theoryAnswerText: a.theoryAnswerText ?? "",
            }
        }
        const savedInRedis = await saveExamDraftToRedis(attemptId, {
            answers: draftMap,
            updatedAt: Date.now(),
        })
        if (savedInRedis) {
            return { success: true, store: "redis" }
        }

        // Fallback if Redis is unavailable: single bulk MySQL upsert (1 query instead of N*2!)
        const rows = answers.map((ans) => ({
            id: uuidv4(),
            attemptId,
            questionId: ans.questionId,
            selectedOptionIndex: ans.selectedOptionIndex ?? null,
            theoryAnswerText: ans.theoryAnswerText ?? null,
        }))
        await db
            .insert(programmeAssessmentAnswers)
            .values(rows)
            .onDuplicateKeyUpdate({
                set: {
                    selectedOptionIndex: sql`VALUES(selectedOptionIndex)`,
                    theoryAnswerText: sql`VALUES(theoryAnswerText)`,
                    updatedAt: new Date(),
                },
            })
        return { success: true, store: "mysql" }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function submitAssessmentAttempt(
    attemptId: string,
    answers: Array<{ questionId: string; selectedOptionIndex?: number | null; theoryAnswerText?: string }>
) {
    try {
        const [attempt] = await db
            .select()
            .from(programmeAssessmentAttempts)
            .where(eq(programmeAssessmentAttempts.id, attemptId))
            .limit(1)
        if (!attempt) return { success: false, error: "Attempt not found." }
        if (attempt.gradingStatus !== "IN_PROGRESS") {
            return {
                success: true,
                alreadySubmitted: true,
                gradingStatus: attempt.gradingStatus,
                autoScore: parseFloat(attempt.autoScore || "0"),
                maxScore: parseFloat(attempt.maxScore || "0"),
                percentage: parseFloat(attempt.percentage || "0"),
                passed: Boolean(attempt.passed),
            }
        }

        const bundle = await getOrLoadAssessmentBundle(attempt.assessmentId)
        if (!bundle) return { success: false, error: "Assessment not found." }
        const { assessment, questions } = bundle

        const answerByQ = new Map(answers.map((a) => [a.questionId, a]))

        let autoScore = 0
        let maxScore = 0
        let hasTheory = false
        const upsertRows: Array<{
            id: string
            attemptId: string
            questionId: string
            selectedOptionIndex: number | null
            theoryAnswerText: string | null
            marksAwarded: string | null
            isAutoGraded: boolean
        }> = []

        for (const q of questions) {
            const qMax = q.maxMarks
            maxScore += qMax
            const userAns = answerByQ.get(q.id)

            let marksAwarded: number | null = null
            let isAutoGraded = false

            if (q.questionType === "SHORT_THEORY") {
                hasTheory = true
                marksAwarded = null
            } else {
                isAutoGraded = true
                const selected = userAns?.selectedOptionIndex
                marksAwarded =
                    selected !== null && selected !== undefined && selected === q.correctOptionIndex ? qMax : 0
                autoScore += marksAwarded
            }

            upsertRows.push({
                id: uuidv4(),
                attemptId,
                questionId: q.id,
                selectedOptionIndex: userAns?.selectedOptionIndex ?? null,
                theoryAnswerText: userAns?.theoryAnswerText ?? null,
                marksAwarded: marksAwarded !== null ? marksAwarded.toFixed(2) : null,
                isAutoGraded,
            })
        }

        // SINGLE bulk SQL upsert for all answers (1 query instead of N*2 queries!)
        if (upsertRows.length > 0) {
            await db
                .insert(programmeAssessmentAnswers)
                .values(upsertRows)
                .onDuplicateKeyUpdate({
                    set: {
                        selectedOptionIndex: sql`VALUES(selectedOptionIndex)`,
                        theoryAnswerText: sql`VALUES(theoryAnswerText)`,
                        marksAwarded: sql`VALUES(marksAwarded)`,
                        isAutoGraded: sql`VALUES(isAutoGraded)`,
                        updatedAt: new Date(),
                    },
                })
        }

        const now = new Date()
        const durationSec = attempt.startedAt
            ? Math.max(1, Math.round((now.getTime() - new Date(attempt.startedAt).getTime()) / 1000))
            : 0
        const pct = maxScore > 0 ? (autoScore / maxScore) * 100 : 0
        const gradingStatus = hasTheory ? "PENDING_THEORY_GRADING" : "GRADED"
        const passed = !hasTheory && pct >= (assessment.passMarkPercent ?? 55)

        await db
            .update(programmeAssessmentAttempts)
            .set({
                submittedAt: now,
                durationSeconds: durationSec,
                autoScore: autoScore.toFixed(2),
                theoryScore: "0.00",
                totalScore: autoScore.toFixed(2),
                maxScore: maxScore.toFixed(2),
                percentage: pct.toFixed(2),
                gradingStatus,
                passed,
                gradedAt: hasTheory ? null : now,
            })
            .where(eq(programmeAssessmentAttempts.id, attemptId))

        // Clear transient Redis draft (non-blocking)
        await clearExamDraftInRedis(attemptId)

        // Note: Intentionally omit revalidatePath() here so 1,000+ simultaneous student
        // submissions don't trigger a Next.js cache-invalidation storm.
        return {
            success: true,
            gradingStatus,
            autoScore,
            maxScore,
            percentage: Number(pct.toFixed(2)),
            passed,
        }
    } catch (error: any) {
        console.error("submitAssessmentAttempt error:", error)
        return { success: false, error: error.message || "Submission failed" }
    }
}

// ============================================================================
// 4. OPEN-SOURCE AI + MANUAL THEORY GRADING ENGINE
// ============================================================================

function deterministicRubricPreScore(
    studentText: string,
    modelAnswer: string,
    rubricKeywords: string[],
    maxMarks: number
): { marks: number; rationale: string } {
    const clean = (s: string) =>
        s
            .toLowerCase()
            .replace(/[^a-z0-9\u0600-\u06FF\s]/g, " ")
            .split(/\s+/)
            .filter((w) => w.length > 2)

    const studentWords = new Set(clean(studentText || ""))
    if (studentWords.size === 0) {
        return { marks: 0, rationale: "No answer provided." }
    }

    const keywords = (rubricKeywords || []).map((k) => k.trim().toLowerCase()).filter(Boolean)
    if (keywords.length > 0) {
        const matched = keywords.filter((kw) => {
            const kwWords = clean(kw)
            return kwWords.length > 0 && kwWords.every((w) => studentWords.has(w))
        })
        const ratio = matched.length / keywords.length
        const marks = Math.round(ratio * maxMarks * 2) / 2 // round to nearest 0.5
        return {
            marks: Math.min(maxMarks, Math.max(0, marks)),
            rationale: `[Open-Source Rubric Scorer] Matched ${matched.length}/${keywords.length} key concepts${
                matched.length > 0 ? ` (${matched.join(", ")})` : ""
            }. Please review & confirm.`,
        }
    }

    // Fallback: overlap with modelAnswer content words
    const modelWords = Array.from(new Set(clean(modelAnswer || "")))
    if (modelWords.length === 0) {
        return {
            marks: Math.round((maxMarks * 0.5) * 2) / 2,
            rationale: "[Open-Source Rubric Scorer] No rubric keywords or model answer configured; manual review required.",
        }
    }
    const overlap = modelWords.filter((w) => studentWords.has(w))
    const coverage = Math.min(1, overlap.length / Math.max(3, Math.ceil(modelWords.length * 0.55)))
    const marks = Math.round(coverage * maxMarks * 2) / 2
    return {
        marks: Math.min(maxMarks, Math.max(0, marks)),
        rationale: `[Open-Source Rubric Scorer] ${Math.round(coverage * 100)}% concept overlap with model answer (${overlap.length} matching terms). Please review & confirm.`,
    }
}

async function openSourceLlmPreScore(
    prompt: string,
    studentText: string,
    modelAnswer: string,
    rubricKeywords: string[],
    maxMarks: number
): Promise<{ marks: number; rationale: string } | null> {
    const baseUrl = process.env.OPENSOURCE_AI_BASE_URL // e.g. http://ollama:11434/v1 or https://api.groq.com/openai/v1
    if (!baseUrl) return null

    const model = process.env.OPENSOURCE_AI_MODEL || "llama3.1:8b"
    const apiKey = process.env.OPENSOURCE_AI_API_KEY || "ollama"

    try {
        const resp = await axios.post(
            `${baseUrl.replace(/\/$/, "")}/chat/completions`,
            {
                model,
                temperature: 0.1,
                messages: [
                    {
                        role: "system",
                        content:
                            'You are an Islamic camp exam grading assistant. Grade the student answer fairly against the model answer and rubric keywords. Reply ONLY with valid JSON: {"marks": number, "rationale": "short 1-sentence explanation"}.',
                    },
                    {
                        role: "user",
                        content: `Question: ${prompt}\nMax Marks: ${maxMarks}\nModel Answer: ${modelAnswer || "N/A"}\nRubric Keywords: ${rubricKeywords.join(", ") || "N/A"}\nStudent Answer: ${studentText || "(blank)"}`,
                    },
                ],
            },
            {
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    "Content-Type": "application/json",
                },
                timeout: 20000,
            }
        )

        const raw = resp.data?.choices?.[0]?.message?.content || ""
        const jsonMatch = raw.match(/\{[\s\S]*\}/)
        if (!jsonMatch) return null
        const parsed = JSON.parse(jsonMatch[0])
        const marks = Math.min(maxMarks, Math.max(0, Number(parsed.marks) || 0))
        return {
            marks: Math.round(marks * 2) / 2,
            rationale: `[Open-Source AI: ${model}] ${String(parsed.rationale || "").slice(0, 260)}`,
        }
    } catch (err: any) {
        console.error("Open-source LLM pre-score fallback triggered:", err?.message)
        return null
    }
}

export async function runOpenSourceAiPreScore(attemptId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const [attempt] = await db
            .select()
            .from(programmeAssessmentAttempts)
            .where(eq(programmeAssessmentAttempts.id, attemptId))
            .limit(1)
        if (!attempt) return { success: false, error: "Attempt not found" }

        const rows = await db
            .select({
                ans: programmeAssessmentAnswers,
                q: programmeAssessmentQuestions,
            })
            .from(programmeAssessmentAnswers)
            .innerJoin(programmeAssessmentQuestions, eq(programmeAssessmentAnswers.questionId, programmeAssessmentQuestions.id))
            .where(
                and(
                    eq(programmeAssessmentAnswers.attemptId, attemptId),
                    eq(programmeAssessmentQuestions.questionType, "SHORT_THEORY")
                )
            )

        let scoredCount = 0
        for (const r of rows) {
            const maxMarks = parseFloat(r.q.maxMarks || "5")
            const keywords = Array.isArray(r.q.rubricKeywords) ? (r.q.rubricKeywords as string[]) : []
            const llmRes = await openSourceLlmPreScore(
                r.q.prompt,
                r.ans.theoryAnswerText || "",
                r.q.modelAnswer || "",
                keywords,
                maxMarks
            )
            const finalSuggestion =
                llmRes ||
                deterministicRubricPreScore(
                    r.ans.theoryAnswerText || "",
                    r.q.modelAnswer || "",
                    keywords,
                    maxMarks
                )

            await db
                .update(programmeAssessmentAnswers)
                .set({
                    aiSuggestedMarks: finalSuggestion.marks.toFixed(2),
                    aiRationale: finalSuggestion.rationale,
                    updatedAt: new Date(),
                })
                .where(eq(programmeAssessmentAnswers.id, r.ans.id))
            scoredCount++
        }

        revalidateAssessmentPaths(attempt.programmeId)
        return {
            success: true,
            scoredCount,
            engine: process.env.OPENSOURCE_AI_BASE_URL
                ? `Open-Source LLM (${process.env.OPENSOURCE_AI_MODEL || "llama3.1:8b"})`
                : "Built-in Open-Source Rubric NLP Scorer",
        }
    } catch (error: any) {
        return { success: false, error: error.message || "AI pre-scoring failed" }
    }
}

export async function gradeTheoryAttempt(
    attemptId: string,
    grades: Array<{ answerId: string; marksAwarded: number; graderComment?: string }>
) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const [attempt] = await db
            .select()
            .from(programmeAssessmentAttempts)
            .where(eq(programmeAssessmentAttempts.id, attemptId))
            .limit(1)
        if (!attempt) return { success: false, error: "Attempt not found" }

        const [assessment] = await db
            .select()
            .from(programmeAssessments)
            .where(eq(programmeAssessments.id, attempt.assessmentId))
            .limit(1)
        if (!assessment) return { success: false, error: "Assessment not found" }

        for (const g of grades) {
            await db
                .update(programmeAssessmentAnswers)
                .set({
                    marksAwarded: Number(g.marksAwarded || 0).toFixed(2),
                    graderComment: g.graderComment?.trim() || null,
                    updatedAt: new Date(),
                })
                .where(and(eq(programmeAssessmentAnswers.id, g.answerId), eq(programmeAssessmentAnswers.attemptId, attemptId)))
        }

        // Recompute totals
        const allAns = await db
            .select({
                ans: programmeAssessmentAnswers,
                q: programmeAssessmentQuestions,
            })
            .from(programmeAssessmentAnswers)
            .innerJoin(programmeAssessmentQuestions, eq(programmeAssessmentAnswers.questionId, programmeAssessmentQuestions.id))
            .where(eq(programmeAssessmentAnswers.attemptId, attemptId))

        let autoScore = 0
        let theoryScore = 0
        let maxScore = 0

        for (const row of allAns) {
            maxScore += parseFloat(row.q.maxMarks || "1")
            const awarded = parseFloat(row.ans.marksAwarded || "0")
            if (row.q.questionType === "SHORT_THEORY") theoryScore += awarded
            else autoScore += awarded
        }

        const totalScore = autoScore + theoryScore
        const pct = maxScore > 0 ? (totalScore / maxScore) * 100 : 0
        const passed = pct >= (assessment.passMarkPercent ?? 55)

        await db
            .update(programmeAssessmentAttempts)
            .set({
                autoScore: autoScore.toFixed(2),
                theoryScore: theoryScore.toFixed(2),
                totalScore: totalScore.toFixed(2),
                maxScore: maxScore.toFixed(2),
                percentage: pct.toFixed(2),
                gradingStatus: "GRADED",
                passed,
                gradedBy: session.user.id,
                gradedAt: new Date(),
            })
            .where(eq(programmeAssessmentAttempts.id, attemptId))

        revalidateAssessmentPaths(attempt.programmeId)
        return { success: true, totalScore, maxScore, percentage: Number(pct.toFixed(2)), passed }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to save grades" }
    }
}

// ============================================================================
// 5. AGGREGATE SCORE ENGINE & CERTIFICATE TIER RESOLVER
// ============================================================================

export async function computeDelegateAssessmentSummary(programmeId: string, registrationId: string) {
    const [prog] = await db
        .select({ assessmentConfig: programmes.assessmentConfig })
        .from(programmes)
        .where(eq(programmes.id, programmeId))
        .limit(1)
    const config = normalizeConfig(prog?.assessmentConfig)

    const [reg] = await db
        .select({
            id: programmeRegistrations.id,
            campClassId: programmeRegistrations.campClassId,
            className: programmeClasses.name,
        })
        .from(programmeRegistrations)
        .leftJoin(programmeClasses, eq(programmeRegistrations.campClassId, programmeClasses.id))
        .where(eq(programmeRegistrations.id, registrationId))
        .limit(1)

    const publishedAssessments = await db
        .select()
        .from(programmeAssessments)
        .where(and(eq(programmeAssessments.programmeId, programmeId), eq(programmeAssessments.isPublished, true)))

    // Applicable assessments = general (campClassId is null) OR matching delegate's class
    let applicable = publishedAssessments.filter(
        (a) => !a.campClassId || (reg?.campClassId && a.campClassId === reg.campClassId)
    )

    if (config.scoringMode === "FINAL_EXAM_ONLY") {
        const finals = applicable.filter((a) => a.scope === "FINAL_EXAM")
        if (finals.length > 0) applicable = finals
    }

    if (applicable.length === 0) {
        return {
            hasAssessments: false,
            finalPercentage: null as number | null,
            tier: "PARTICIPATION" as "EXCELLENCE" | "MERIT" | "PARTICIPATION",
            certificateTitle: config.participationCertTitle,
            passed: false,
            className: reg?.className || null,
            showScoreOnCertificate: config.showScoreOnCertificate,
            completedCount: 0,
            totalApplicable: 0,
        }
    }

    const attempts = await db
        .select()
        .from(programmeAssessmentAttempts)
        .where(
            and(
                eq(programmeAssessmentAttempts.registrationId, registrationId),
                eq(programmeAssessmentAttempts.gradingStatus, "GRADED")
            )
        )

    // Best graded percentage per assessment
    const bestPctByAssessment = new Map<string, number>()
    for (const att of attempts) {
        const pct = parseFloat(att.percentage || "0")
        const prev = bestPctByAssessment.get(att.assessmentId)
        if (prev === undefined || pct > prev) {
            bestPctByAssessment.set(att.assessmentId, pct)
        }
    }

    let finalPct = 0
    if (config.scoringMode === "WEIGHTED_AVERAGE") {
        const totalWeight = applicable.reduce((sum, a) => sum + (a.weightPercent || 100), 0)
        if (totalWeight > 0) {
            let weightedSum = 0
            for (const a of applicable) {
                const pct = bestPctByAssessment.get(a.id) ?? 0
                weightedSum += pct * ((a.weightPercent || 100) / totalWeight)
            }
            finalPct = weightedSum
        }
    } else {
        // SIMPLE_AVERAGE or FINAL_EXAM_ONLY
        const sum = applicable.reduce((acc, a) => acc + (bestPctByAssessment.get(a.id) ?? 0), 0)
        finalPct = sum / applicable.length
    }

    const completedCount = applicable.filter((a) => bestPctByAssessment.has(a.id)).length
    const rounded = Number(finalPct.toFixed(2))

    let tier: "EXCELLENCE" | "MERIT" | "PARTICIPATION" = "PARTICIPATION"
    let certificateTitle = config.participationCertTitle
    if (completedCount > 0 && rounded >= config.distinctionPercent) {
        tier = "EXCELLENCE"
        certificateTitle = config.excellenceCertTitle
    } else if (completedCount > 0 && rounded >= config.passMarkPercent) {
        tier = "MERIT"
        certificateTitle = config.meritCertTitle
    }

    return {
        hasAssessments: true,
        finalPercentage: completedCount > 0 ? rounded : null,
        tier,
        certificateTitle,
        passed: tier !== "PARTICIPATION",
        className: reg?.className || null,
        showScoreOnCertificate: config.showScoreOnCertificate,
        completedCount,
        totalApplicable: applicable.length,
    }
}

// ============================================================================
// 6. ADMIN DASHBOARD (CLASSES, ASSESSMENTS, GRADING QUEUE, AWARDS LEADERBOARD)
// ============================================================================

export async function getAssessmentAdminDashboard(programmeId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const [programme] = await db
            .select()
            .from(programmes)
            .where(eq(programmes.id, programmeId))
            .limit(1)
        if (!programme) return { success: false, error: "Programme not found" }

        const config = normalizeConfig(programme.assessmentConfig)

        const [classes, schedules, assessments, questions, attempts, regs, zones] = await Promise.all([
            db
                .select()
                .from(programmeClasses)
                .where(eq(programmeClasses.programmeId, programmeId))
                .orderBy(asc(programmeClasses.sortOrder), asc(programmeClasses.name)),
            db
                .select()
                .from(programmeSchedules)
                .where(eq(programmeSchedules.programmeId, programmeId))
                .orderBy(asc(programmeSchedules.dayNumber), asc(programmeSchedules.displayOrder)),
            db
                .select()
                .from(programmeAssessments)
                .where(eq(programmeAssessments.programmeId, programmeId))
                .orderBy(desc(programmeAssessments.createdAt)),
            db
                .select()
                .from(programmeAssessmentQuestions)
                .orderBy(asc(programmeAssessmentQuestions.sortOrder)),
            db
                .select()
                .from(programmeAssessmentAttempts)
                .where(eq(programmeAssessmentAttempts.programmeId, programmeId))
                .orderBy(desc(programmeAssessmentAttempts.submittedAt)),
            db
                .select({
                    id: programmeRegistrations.id,
                    name: programmeRegistrations.name,
                    email: programmeRegistrations.email,
                    state: programmeRegistrations.state,
                    status: programmeRegistrations.status,
                    campClassId: programmeRegistrations.campClassId,
                    campZoneId: programmeRegistrations.campZoneId,
                })
                .from(programmeRegistrations)
                .where(eq(programmeRegistrations.programmeId, programmeId)),
            db.select().from(programmeCampZones).where(eq(programmeCampZones.programmeId, programmeId)),
        ])

        const assessIds = new Set(assessments.map((a) => a.id))
        const progQuestions = questions.filter((q) => assessIds.has(q.assessmentId))
        const questionsByAssess = new Map<string, typeof progQuestions>()
        for (const q of progQuestions) {
            const arr = questionsByAssess.get(q.assessmentId) || []
            arr.push(q)
            questionsByAssess.set(q.assessmentId, arr)
        }

        const regMap = new Map(regs.map((r) => [r.id, r]))
        const classMap = new Map(classes.map((c) => [c.id, c]))
        const zoneMap = new Map(zones.map((z) => [z.id, z]))
        const schedMap = new Map(schedules.map((s) => [s.id, s]))

        // Pending theory grading queue (fetch answers for pending attempts)
        const pendingAttempts = attempts.filter((a) => a.gradingStatus === "PENDING_THEORY_GRADING")
        let pendingQueue: any[] = []
        if (pendingAttempts.length > 0) {
            const pendingIds = pendingAttempts.map((a) => a.id)
            const ansRows = await db
                .select()
                .from(programmeAssessmentAnswers)
                .where(inArray(programmeAssessmentAnswers.attemptId, pendingIds))
            const qMap = new Map(progQuestions.map((q) => [q.id, q]))

            pendingQueue = pendingAttempts.map((att) => {
                const reg = regMap.get(att.registrationId)
                const assess = assessments.find((a) => a.id === att.assessmentId)
                const theoryAnswers = ansRows
                    .filter((ans) => ans.attemptId === att.id && qMap.get(ans.questionId)?.questionType === "SHORT_THEORY")
                    .map((ans) => {
                        const q = qMap.get(ans.questionId)!
                        return {
                            answerId: ans.id,
                            questionId: q.id,
                            prompt: q.prompt,
                            modelAnswer: q.modelAnswer || "",
                            rubricKeywords: Array.isArray(q.rubricKeywords) ? q.rubricKeywords : [],
                            maxMarks: parseFloat(q.maxMarks || "5"),
                            theoryAnswerText: ans.theoryAnswerText || "",
                            marksAwarded: ans.marksAwarded ? parseFloat(ans.marksAwarded) : null,
                            aiSuggestedMarks: ans.aiSuggestedMarks ? parseFloat(ans.aiSuggestedMarks) : null,
                            aiRationale: ans.aiRationale || "",
                            graderComment: ans.graderComment || "",
                        }
                    })

                return {
                    attemptId: att.id,
                    assessmentId: att.assessmentId,
                    assessmentTitle: assess?.title || "Assessment",
                    delegateName: reg?.name || "Delegate",
                    delegateEmail: reg?.email || "",
                    className: reg?.campClassId ? classMap.get(reg.campClassId)?.name || "" : "",
                    zoneCode: reg?.campZoneId ? zoneMap.get(reg.campZoneId)?.code || "" : "",
                    autoScore: parseFloat(att.autoScore || "0"),
                    submittedAt: att.submittedAt ? att.submittedAt.toISOString() : null,
                    theoryAnswers,
                }
            })
        }

        // Compute Awards Leaderboard across all delegates who have at least 1 graded attempt
        const published = assessments.filter((a) => a.isPublished)
        const gradedAttempts = attempts.filter((a) => a.gradingStatus === "GRADED")
        const attemptsByReg = new Map<string, typeof gradedAttempts>()
        for (const att of gradedAttempts) {
            const list = attemptsByReg.get(att.registrationId) || []
            list.push(att)
            attemptsByReg.set(att.registrationId, list)
        }

        const leaderboard: Array<{
            registrationId: string
            name: string
            email: string
            state: string
            classId: string | null
            className: string
            zoneCode: string
            finalPercentage: number
            tier: "EXCELLENCE" | "MERIT" | "PARTICIPATION"
            testsCompleted: number
            totalDurationSec: number
        }> = []

        for (const [regId, regAttempts] of attemptsByReg.entries()) {
            const reg = regMap.get(regId)
            if (!reg) continue
            let applicable = published.filter((a) => !a.campClassId || (reg.campClassId && a.campClassId === reg.campClassId))
            if (config.scoringMode === "FINAL_EXAM_ONLY") {
                const finals = applicable.filter((a) => a.scope === "FINAL_EXAM")
                if (finals.length > 0) applicable = finals
            }
            if (applicable.length === 0) continue

            const bestByA = new Map<string, { pct: number; dur: number }>()
            for (const att of regAttempts) {
                const pct = parseFloat(att.percentage || "0")
                const prev = bestByA.get(att.assessmentId)
                if (!prev || pct > prev.pct) {
                    bestByA.set(att.assessmentId, { pct, dur: att.durationSeconds || 0 })
                }
            }

            let finalPct = 0
            if (config.scoringMode === "WEIGHTED_AVERAGE") {
                const totalWeight = applicable.reduce((s, a) => s + (a.weightPercent || 100), 0)
                for (const a of applicable) {
                    finalPct += (bestByA.get(a.id)?.pct ?? 0) * ((a.weightPercent || 100) / Math.max(1, totalWeight))
                }
            } else {
                finalPct = applicable.reduce((s, a) => s + (bestByA.get(a.id)?.pct ?? 0), 0) / applicable.length
            }

            const totalDurationSec = Array.from(bestByA.values()).reduce((s, v) => s + v.dur, 0)
            const rounded = Number(finalPct.toFixed(2))
            const tier =
                rounded >= config.distinctionPercent
                    ? "EXCELLENCE"
                    : rounded >= config.passMarkPercent
                    ? "MERIT"
                    : "PARTICIPATION"

            leaderboard.push({
                registrationId: regId,
                name: reg.name,
                email: reg.email,
                state: reg.state || "",
                classId: reg.campClassId || null,
                className: reg.campClassId ? classMap.get(reg.campClassId)?.name || "Unassigned" : "Unassigned",
                zoneCode: reg.campZoneId ? zoneMap.get(reg.campZoneId)?.code || "Unassigned" : "Unassigned",
                finalPercentage: rounded,
                tier,
                testsCompleted: bestByA.size,
                totalDurationSec,
            })
        }

        leaderboard.sort((a, b) => {
            if (b.finalPercentage !== a.finalPercentage) return b.finalPercentage - a.finalPercentage
            return a.totalDurationSec - b.totalDurationSec
        })

        // Best student per class & per zone
        const bestByClass: Record<string, (typeof leaderboard)[0]> = {}
        const bestByZone: Record<string, (typeof leaderboard)[0]> = {}
        for (const entry of leaderboard) {
            if (entry.className && entry.className !== "Unassigned" && !bestByClass[entry.className]) {
                bestByClass[entry.className] = entry
            }
            if (entry.zoneCode && entry.zoneCode !== "Unassigned" && !bestByZone[entry.zoneCode]) {
                bestByZone[entry.zoneCode] = entry
            }
        }

        const classCounts = new Map<string, number>()
        for (const r of regs) {
            if (r.campClassId) classCounts.set(r.campClassId, (classCounts.get(r.campClassId) || 0) + 1)
        }

        return {
            success: true,
            programme: { id: programme.id, title: programme.title },
            config,
            openSourceAiConfigured: Boolean(process.env.OPENSOURCE_AI_BASE_URL),
            openSourceAiModel: process.env.OPENSOURCE_AI_MODEL || "Built-in Rubric NLP",
            classes: classes.map((c) => ({
                ...c,
                delegateCount: classCounts.get(c.id) || 0,
            })),
            schedules: schedules.map((s) => ({
                id: s.id,
                title: s.title,
                dayNumber: s.dayNumber,
                speaker: s.speaker || "",
                campClassId: s.campClassId || null,
            })),
            assessments: assessments.map((a) => ({
                ...a,
                className: a.campClassId ? classMap.get(a.campClassId)?.name || "" : "All Classes",
                lectureTitle: a.scheduleId ? schedMap.get(a.scheduleId)?.title || "" : "",
                questions: (questionsByAssess.get(a.id) || []).map((q) => ({
                    id: q.id,
                    questionType: q.questionType,
                    prompt: q.prompt,
                    options: Array.isArray(q.optionsJson) ? (q.optionsJson as string[]) : [],
                    correctOptionIndex: q.correctOptionIndex,
                    modelAnswer: q.modelAnswer || "",
                    rubricKeywords: Array.isArray(q.rubricKeywords) ? (q.rubricKeywords as string[]) : [],
                    maxMarks: parseFloat(q.maxMarks || "1"),
                })),
                attemptsCount: attempts.filter((att) => att.assessmentId === a.id).length,
            })),
            pendingQueue,
            leaderboard,
            bestByClass,
            bestByZone,
        }
    } catch (error: any) {
        console.error("getAssessmentAdminDashboard error:", error)
        return { success: false, error: error.message || "Failed to load assessments dashboard" }
    }
}

// ============================================================================
// 7. DELEGATE ASSESSMENT PORTAL LOADER
// ============================================================================

export async function getDelegateAssessmentPortal(programmeId: string, regId?: string) {
    try {
        const session = await getServerSession()
        const [programme] = await db
            .select({ id: programmes.id, title: programmes.title, assessmentConfig: programmes.assessmentConfig })
            .from(programmes)
            .where(eq(programmes.id, programmeId))
            .limit(1)
        if (!programme) return { success: false, error: "Programme not found" }

        const config = normalizeConfig(programme.assessmentConfig)
        const classes = await db
            .select()
            .from(programmeClasses)
            .where(and(eq(programmeClasses.programmeId, programmeId), eq(programmeClasses.isActive, true)))
            .orderBy(asc(programmeClasses.sortOrder), asc(programmeClasses.name))

        // Resolve delegate registration
        let reg: any = null
        if (regId) {
            const [r] = await db
                .select()
                .from(programmeRegistrations)
                .where(and(eq(programmeRegistrations.id, regId), eq(programmeRegistrations.programmeId, programmeId)))
                .limit(1)
            reg = r || null
        } else if (session?.user?.id || session?.user?.email) {
            const conds = []
            if (session.user.id) conds.push(eq(programmeRegistrations.userId, session.user.id))
            if (session.user.email) conds.push(sql`LOWER(TRIM(${programmeRegistrations.email})) = LOWER(TRIM(${session.user.email}))`)
            const [r] = await db
                .select()
                .from(programmeRegistrations)
                .where(and(eq(programmeRegistrations.programmeId, programmeId), or(...conds)))
                .orderBy(desc(programmeRegistrations.registeredAt))
                .limit(1)
            reg = r || null
        }

        const published = await db
            .select()
            .from(programmeAssessments)
            .where(and(eq(programmeAssessments.programmeId, programmeId), eq(programmeAssessments.isPublished, true)))
            .orderBy(asc(programmeAssessments.createdAt))

        const applicable = published.filter(
            (a) => !a.campClassId || (reg?.campClassId && a.campClassId === reg.campClassId)
        )

        const attempts = reg
            ? await db
                  .select()
                  .from(programmeAssessmentAttempts)
                  .where(
                      and(
                          eq(programmeAssessmentAttempts.programmeId, programmeId),
                          eq(programmeAssessmentAttempts.registrationId, reg.id)
                      )
                  )
                  .orderBy(desc(programmeAssessmentAttempts.attemptNumber))
            : []

        const summary = reg ? await computeDelegateAssessmentSummary(programmeId, reg.id) : null
        const classMap = new Map(classes.map((c) => [c.id, c]))

        return {
            success: true,
            programme: { id: programme.id, title: programme.title },
            config,
            classes: classes.map((c) => ({
                id: c.id,
                code: c.code,
                name: c.name,
                description: c.description || "",
                language: c.language || "English",
            })),
            delegate: reg
                ? {
                      id: reg.id,
                      name: reg.name,
                      email: reg.email,
                      status: reg.status,
                      campClassId: reg.campClassId || null,
                      className: reg.campClassId ? classMap.get(reg.campClassId)?.name || null : null,
                  }
                : null,
            assessments: applicable.map((a) => {
                const myAttempts = attempts.filter((att) => att.assessmentId === a.id)
                const latest = myAttempts[0] || null
                return {
                    id: a.id,
                    title: a.title,
                    description: a.description || "",
                    type: a.type,
                    scope: a.scope,
                    durationMinutes: a.durationMinutes ?? 30,
                    passMarkPercent: a.passMarkPercent ?? config.passMarkPercent,
                    weightPercent: a.weightPercent ?? 100,
                    maxAttempts: a.maxAttempts ?? 1,
                    attemptsUsed: myAttempts.length,
                    latestAttempt: latest
                        ? {
                              id: latest.id,
                              gradingStatus: latest.gradingStatus,
                              percentage: parseFloat(latest.percentage || "0"),
                              passed: Boolean(latest.passed),
                              submittedAt: latest.submittedAt ? latest.submittedAt.toISOString() : null,
                          }
                        : null,
                }
            }),
            summary,
        }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to load assessments portal" }
    }
}
