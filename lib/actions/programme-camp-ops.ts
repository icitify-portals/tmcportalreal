"use server"

import { db } from "@/lib/db"
import { 
    programmes, 
    programmeMealSchedules, 
    programmeMealRatings, 
    programmeCampObservations, 
    programmeSchedules,
    programmeVisitors,
    programmeGatePasses,
    programmeVendors,
    programmeDepartments,
    programmeDepartmentAssessments,
    programmeDepartmentReviews,
    programmeDepartmentActivityLogs,
    programmeAnnouncements,
    programmeChannelMessages,
    programmeVirtualConfigs,
    programmeVirtualCheckins,
    programmeVirtualQuestions,
    programmeMaterials,
    programmeCampZones,
    users,
    programmeRegistrations,
    payments
} from "@/lib/db/schema"
import { eq, and, or, isNull, desc, asc, sql } from "drizzle-orm"
import { checkZoneWritePermission } from "@/lib/actions/programme-camp-zones"
import { getServerSession } from "@/lib/session"
import { revalidatePath } from "next/cache"
import { v4 as uuidv4 } from "uuid"
import { normalizeKpiCriteria, type DepartmentKpiCriterion } from "@/lib/department-kpis"
import { initializePayment, verifyPayment } from "@/lib/payments"

// ============================================================================
// 1. FOOD TIMETABLE & MEAL RATINGS
// ============================================================================

export async function getProgrammeMealSchedules(programmeId: string, campZoneId?: string | null) {
    try {
        const whereClause = campZoneId
            ? and(eq(programmeMealSchedules.programmeId, programmeId), eq(programmeMealSchedules.campZoneId, campZoneId))
            : eq(programmeMealSchedules.programmeId, programmeId)

        const meals = await db.select()
            .from(programmeMealSchedules)
            .where(whereClause)
            .orderBy(asc(programmeMealSchedules.dayNumber), asc(programmeMealSchedules.createdAt))
        
        return { success: true, data: meals }
    } catch (error: any) {
        console.error("Error fetching meal schedules:", error)
        return { success: false, error: error.message || "Failed to fetch meal schedule", data: [] }
    }
}

export async function createProgrammeMealSchedule(data: {
    programmeId: string
    campZoneId?: string | null
    dayNumber: number
    date?: string
    mealType: string
    menuTitle: string
    description?: string
    servingTime?: string
    venue?: string
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }
    const perm = await checkZoneWritePermission(data.programmeId, data.campZoneId)
    if (!perm.allowed) return { success: false, error: perm.error || "Forbidden" }

    try {
        const id = uuidv4()
        await db.insert(programmeMealSchedules).values({
            id,
            programmeId: data.programmeId,
            campZoneId: data.campZoneId || null,
            dayNumber: Number(data.dayNumber) || 1,
            date: data.date?.trim() || null,
            mealType: data.mealType.toUpperCase(),
            menuTitle: data.menuTitle.trim(),
            description: data.description?.trim() || null,
            servingTime: data.servingTime?.trim() || null,
            venue: data.venue?.trim() || "Main Dining Hall",
            createdBy: session.user.id,
            isActive: true,
        })

        revalidatePath(`/programmes/${data.programmeId}/meals`)
        revalidatePath(`/programmes/${data.programmeId}/live-camps`)
        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/meals`)
        return { success: true, id }
    } catch (error: any) {
        console.error("Create meal schedule error:", error)
        return { success: false, error: error.message || "Failed to save meal schedule" }
    }
}

export async function updateProgrammeMealSchedule(id: string, data: {
    programmeId: string
    dayNumber?: number
    date?: string
    mealType?: string
    menuTitle?: string
    description?: string
    servingTime?: string
    venue?: string
    isActive?: boolean
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        await db.update(programmeMealSchedules).set({
            ...(data.dayNumber !== undefined ? { dayNumber: Number(data.dayNumber) } : {}),
            ...(data.date !== undefined ? { date: data.date.trim() } : {}),
            ...(data.mealType ? { mealType: data.mealType.toUpperCase() } : {}),
            ...(data.menuTitle ? { menuTitle: data.menuTitle.trim() } : {}),
            ...(data.description !== undefined ? { description: data.description?.trim() || null } : {}),
            ...(data.servingTime !== undefined ? { servingTime: data.servingTime?.trim() || null } : {}),
            ...(data.venue !== undefined ? { venue: data.venue?.trim() || null } : {}),
            ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
            updatedAt: new Date(),
        }).where(eq(programmeMealSchedules.id, id))

        revalidatePath(`/programmes/${data.programmeId}/meals`)
        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/meals`)
        return { success: true }
    } catch (error: any) {
        console.error("Update meal schedule error:", error)
        return { success: false, error: error.message || "Failed to update meal schedule" }
    }
}

export async function deleteProgrammeMealSchedule(id: string, programmeId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        await db.delete(programmeMealSchedules).where(eq(programmeMealSchedules.id, id))
        revalidatePath(`/programmes/${programmeId}/meals`)
        revalidatePath(`/dashboard/admin/programmes/${programmeId}/meals`)
        return { success: true }
    } catch (error: any) {
        console.error("Delete meal schedule error:", error)
        return { success: false, error: error.message || "Failed to delete meal schedule" }
    }
}

export async function submitProgrammeMealRating(data: {
    mealScheduleId: string
    programmeId: string
    registrationId?: string
    raterName?: string
    rating: number
    tasteRating?: number
    portionRating?: number
    timingRating?: number
    hygieneRating?: number
    comment?: string
}) {
    const session = await getServerSession()
    const userId = session?.user?.id || null

    if (!data.mealScheduleId || !data.rating) {
        return { success: false, error: "Rating is required" }
    }

    try {
        // Prevent spam: if user/regId already rated this meal, update it
        let existingId: string | null = null
        if (userId) {
            const [existing] = await db.select({ id: programmeMealRatings.id })
                .from(programmeMealRatings)
                .where(and(
                    eq(programmeMealRatings.mealScheduleId, data.mealScheduleId),
                    eq(programmeMealRatings.userId, userId)
                )).limit(1)
            if (existing) existingId = existing.id
        } else if (data.registrationId) {
            const [existing] = await db.select({ id: programmeMealRatings.id })
                .from(programmeMealRatings)
                .where(and(
                    eq(programmeMealRatings.mealScheduleId, data.mealScheduleId),
                    eq(programmeMealRatings.registrationId, data.registrationId)
                )).limit(1)
            if (existing) existingId = existing.id
        }

        if (existingId) {
            await db.update(programmeMealRatings).set({
                rating: data.rating,
                tasteRating: data.tasteRating || null,
                portionRating: data.portionRating || null,
                timingRating: data.timingRating || null,
                hygieneRating: data.hygieneRating || null,
                comment: data.comment?.trim() || null,
                raterName: data.raterName?.trim() || session?.user?.name || null,
            }).where(eq(programmeMealRatings.id, existingId))
        } else {
            await db.insert(programmeMealRatings).values({
                id: uuidv4(),
                mealScheduleId: data.mealScheduleId,
                programmeId: data.programmeId,
                registrationId: data.registrationId || null,
                userId,
                raterName: data.raterName?.trim() || session?.user?.name || "Delegate",
                rating: Math.max(1, Math.min(5, Number(data.rating))),
                tasteRating: data.tasteRating ? Math.max(1, Math.min(5, Number(data.tasteRating))) : null,
                portionRating: data.portionRating ? Math.max(1, Math.min(5, Number(data.portionRating))) : null,
                timingRating: data.timingRating ? Math.max(1, Math.min(5, Number(data.timingRating))) : null,
                hygieneRating: data.hygieneRating ? Math.max(1, Math.min(5, Number(data.hygieneRating))) : null,
                comment: data.comment?.trim() || null,
            })
        }

        revalidatePath(`/programmes/${data.programmeId}/meals`)
        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/meals`)
        return { success: true }
    } catch (error: any) {
        console.error("Submit meal rating error:", error)
        return { success: false, error: error.message || "Failed to submit rating" }
    }
}

export async function getMealRatingsAnalytics(programmeId: string, campZoneId?: string | null) {
    try {
        const mealWhere = campZoneId
            ? and(eq(programmeMealSchedules.programmeId, programmeId), eq(programmeMealSchedules.campZoneId, campZoneId))
            : eq(programmeMealSchedules.programmeId, programmeId)

        const [meals, allRatings] = await Promise.all([
            db.select().from(programmeMealSchedules)
                .where(mealWhere)
                .orderBy(asc(programmeMealSchedules.dayNumber)),
            db.select().from(programmeMealRatings)
                .where(eq(programmeMealRatings.programmeId, programmeId))
                .orderBy(desc(programmeMealRatings.createdAt))
        ])

        const mealIdSet = new Set(meals.map(m => m.id))
        const ratings = campZoneId ? allRatings.filter(r => mealIdSet.has(r.mealScheduleId)) : allRatings

        const mealsWithStats = meals.map(meal => {
            const mealRatings = ratings.filter(r => r.mealScheduleId === meal.id)
            const count = mealRatings.length
            const avgRating = count > 0 
                ? (mealRatings.reduce((acc, curr) => acc + curr.rating, 0) / count).toFixed(1) 
                : "0.0"
            const avgTaste = count > 0 
                ? (mealRatings.filter(r => r.tasteRating).reduce((acc, curr) => acc + (curr.tasteRating || 0), 0) / (mealRatings.filter(r => r.tasteRating).length || 1)).toFixed(1)
                : null

            return {
                ...meal,
                totalRatings: count,
                avgRating: Number(avgRating),
                avgTaste: avgTaste ? Number(avgTaste) : null,
                recentComments: mealRatings.filter(r => r.comment && r.comment.trim().length > 0).slice(0, 5)
            }
        })

        const totalReviews = ratings.length
        const overallAverage = totalReviews > 0
            ? (ratings.reduce((acc, curr) => acc + curr.rating, 0) / totalReviews).toFixed(1)
            : "0.0"

        return {
            success: true,
            meals: mealsWithStats,
            totalReviews,
            overallAverage: Number(overallAverage),
            recentRatings: ratings.slice(0, 20)
        }
    } catch (error: any) {
        console.error("Meal ratings analytics error:", error)
        return { success: false, error: error.message, meals: [], totalReviews: 0, overallAverage: 0, recentRatings: [] }
    }
}

// ============================================================================
// 2. "AS I SEE IT" - REAL-TIME CAMP OBSERVATION BOX
// ============================================================================

export async function submitCampObservation(data: {
    programmeId: string
    campZoneId?: string | null
    registrationId?: string
    submitterName?: string
    isAnonymous?: boolean
    category: string
    title: string
    description: string
    urgency?: string
}) {
    const session = await getServerSession()
    const userId = session?.user?.id || null

    if (!data.programmeId || !data.title || !data.description || !data.category) {
        return { success: false, error: "Please fill out all required fields" }
    }

    try {
        const id = uuidv4()
        const submitter = data.isAnonymous 
            ? "Anonymous Delegate" 
            : (data.submitterName?.trim() || session?.user?.name || "Camp Delegate")

        await db.insert(programmeCampObservations).values({
            id,
            programmeId: data.programmeId,
            campZoneId: data.campZoneId || null,
            registrationId: data.registrationId || null,
            userId: data.isAnonymous ? null : userId,
            submitterName: submitter,
            isAnonymous: !!data.isAnonymous,
            category: data.category.toUpperCase(),
            title: data.title.trim(),
            description: data.description.trim(),
            urgency: (data.urgency || "MEDIUM").toUpperCase(),
            status: "PENDING",
        })

        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/as-i-see-it`)
        return { success: true, id }
    } catch (error: any) {
        console.error("Submit camp observation error:", error)
        return { success: false, error: error.message || "Failed to submit observation" }
    }
}

export async function getCampObservations(programmeId: string, campZoneId?: string | null) {
    try {
        const whereClause = campZoneId
            ? and(eq(programmeCampObservations.programmeId, programmeId), eq(programmeCampObservations.campZoneId, campZoneId))
            : eq(programmeCampObservations.programmeId, programmeId)

        const observations = await db.select()
            .from(programmeCampObservations)
            .where(whereClause)
            .orderBy(desc(programmeCampObservations.createdAt))

        return { success: true, data: observations }
    } catch (error: any) {
        console.error("Get observations error:", error)
        return { success: false, error: error.message, data: [] }
    }
}

export async function updateCampObservationStatus(id: string, programmeId: string, data: {
    status: 'PENDING' | 'INVESTIGATING' | 'RESOLVED' | 'FLAGGED_FOR_FINAL_DAY'
    adminNotes?: string
    actionTaken?: string
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        await db.update(programmeCampObservations).set({
            status: data.status,
            ...(data.adminNotes !== undefined ? { adminNotes: data.adminNotes } : {}),
            ...(data.actionTaken !== undefined ? { actionTaken: data.actionTaken } : {}),
            resolvedBy: session.user.id,
            resolvedAt: new Date(),
            updatedAt: new Date(),
        }).where(eq(programmeCampObservations.id, id))

        revalidatePath(`/dashboard/admin/programmes/${programmeId}/as-i-see-it`)
        return { success: true }
    } catch (error: any) {
        console.error("Update observation status error:", error)
        return { success: false, error: error.message || "Failed to update observation" }
    }
}

// ============================================================================
// 3. PROGRAMME SCHEDULE / TIMETABLE & NEXT ACTION TICKER
// ============================================================================

export async function getProgrammeScheduleTimeline(programmeId: string, campZoneId?: string | null) {
    try {
        const [prog] = await db.select({
            id: programmes.id,
            title: programmes.title,
            nextActionTicker: programmes.nextActionTicker,
            startDate: programmes.startDate,
            endDate: programmes.endDate,
            venue: programmes.venue,
        }).from(programmes).where(eq(programmes.id, programmeId)).limit(1)

        let effectiveProg = prog
        if (campZoneId && prog) {
            const [zone] = await db
                .select({
                    name: programmeCampZones.name,
                    venueName: programmeCampZones.venueName,
                    nextActionTicker: programmeCampZones.nextActionTicker,
                })
                .from(programmeCampZones)
                .where(eq(programmeCampZones.id, campZoneId))
                .limit(1)
            if (zone) {
                effectiveProg = {
                    ...prog,
                    venue: zone.venueName || prog.venue,
                    nextActionTicker: zone.nextActionTicker || prog.nextActionTicker,
                }
            }
        }

        const whereClause = campZoneId
            ? and(
                eq(programmeSchedules.programmeId, programmeId),
                or(eq(programmeSchedules.campZoneId, campZoneId), isNull(programmeSchedules.campZoneId))
            )
            : eq(programmeSchedules.programmeId, programmeId)

        const schedules = await db.select()
            .from(programmeSchedules)
            .where(whereClause)
            .orderBy(asc(programmeSchedules.dayNumber), asc(programmeSchedules.displayOrder), asc(programmeSchedules.startTime))

        return { 
            success: true, 
            programme: effectiveProg, 
            schedules 
        }
    } catch (error: any) {
        console.error("Get schedule timeline error:", error)
        return { success: false, error: error.message, programme: null, schedules: [] }
    }
}

export async function createProgrammeScheduleItem(data: {
    programmeId: string
    campZoneId?: string | null
    dayNumber: number
    date?: string
    startTime: string
    endTime?: string
    title: string
    speaker?: string
    venue?: string
    category?: string
    description?: string
    displayOrder?: number
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }
    const perm = await checkZoneWritePermission(data.programmeId, data.campZoneId)
    if (!perm.allowed) return { success: false, error: perm.error || "Forbidden" }

    try {
        const id = uuidv4()
        await db.insert(programmeSchedules).values({
            id,
            programmeId: data.programmeId,
            campZoneId: data.campZoneId || null,
            dayNumber: Number(data.dayNumber) || 1,
            date: data.date?.trim() || null,
            startTime: data.startTime.trim(),
            endTime: data.endTime?.trim() || null,
            title: data.title.trim(),
            speaker: data.speaker?.trim() || null,
            venue: data.venue?.trim() || null,
            category: (data.category || "LECTURE").toUpperCase(),
            description: data.description?.trim() || null,
            displayOrder: Number(data.displayOrder) || 0,
            isCurrentSession: false,
        })

        revalidatePath(`/programmes/${data.programmeId}/schedule`)
        revalidatePath(`/programmes/${data.programmeId}/live-camps`)
        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/schedule`)
        return { success: true, id }
    } catch (error: any) {
        console.error("Create schedule item error:", error)
        return { success: false, error: error.message || "Failed to create schedule session" }
    }
}

export async function updateProgrammeScheduleItem(id: string, data: {
    programmeId: string
    dayNumber?: number
    date?: string
    startTime?: string
    endTime?: string
    title?: string
    speaker?: string
    venue?: string
    category?: string
    description?: string
    isCurrentSession?: boolean
    displayOrder?: number
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        await db.update(programmeSchedules).set({
            ...(data.dayNumber !== undefined ? { dayNumber: Number(data.dayNumber) } : {}),
            ...(data.date !== undefined ? { date: data.date.trim() } : {}),
            ...(data.startTime ? { startTime: data.startTime.trim() } : {}),
            ...(data.endTime !== undefined ? { endTime: data.endTime?.trim() || null } : {}),
            ...(data.title ? { title: data.title.trim() } : {}),
            ...(data.speaker !== undefined ? { speaker: data.speaker?.trim() || null } : {}),
            ...(data.venue !== undefined ? { venue: data.venue?.trim() || null } : {}),
            ...(data.category ? { category: data.category.toUpperCase() } : {}),
            ...(data.description !== undefined ? { description: data.description?.trim() || null } : {}),
            ...(data.isCurrentSession !== undefined ? { isCurrentSession: data.isCurrentSession } : {}),
            ...(data.displayOrder !== undefined ? { displayOrder: Number(data.displayOrder) } : {}),
            updatedAt: new Date(),
        }).where(eq(programmeSchedules.id, id))

        revalidatePath(`/programmes/${data.programmeId}/schedule`)
        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/schedule`)
        return { success: true }
    } catch (error: any) {
        console.error("Update schedule item error:", error)
        return { success: false, error: error.message || "Failed to update schedule item" }
    }
}

export async function deleteProgrammeScheduleItem(id: string, programmeId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        await db.delete(programmeSchedules).where(eq(programmeSchedules.id, id))
        revalidatePath(`/programmes/${programmeId}/schedule`)
        revalidatePath(`/dashboard/admin/programmes/${programmeId}/schedule`)
        return { success: true }
    } catch (error: any) {
        console.error("Delete schedule item error:", error)
        return { success: false, error: error.message || "Failed to delete schedule item" }
    }
}

export async function setSessionAsCurrent(scheduleId: string, programmeId: string, campZoneId?: string | null) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const [target] = await db.select({ campZoneId: programmeSchedules.campZoneId })
            .from(programmeSchedules)
            .where(eq(programmeSchedules.id, scheduleId))
            .limit(1)
        const scopeZoneId = campZoneId !== undefined ? campZoneId : (target?.campZoneId ?? null)

        const perm = await checkZoneWritePermission(programmeId, scopeZoneId)
        if (!perm.allowed) return { success: false, error: perm.error || "Forbidden" }

        // Reset sessions only within this zone (or National if null)
        const resetWhere = scopeZoneId
            ? and(eq(programmeSchedules.programmeId, programmeId), eq(programmeSchedules.campZoneId, scopeZoneId))
            : and(eq(programmeSchedules.programmeId, programmeId), isNull(programmeSchedules.campZoneId))

        await db.update(programmeSchedules).set({ isCurrentSession: false }).where(resetWhere)
        
        // Mark this one active
        await db.update(programmeSchedules).set({ isCurrentSession: true, updatedAt: new Date() })
            .where(eq(programmeSchedules.id, scheduleId))

        revalidatePath(`/programmes/${programmeId}/schedule`)
        revalidatePath(`/programmes/${programmeId}/live-camps`)
        revalidatePath(`/dashboard/admin/programmes/${programmeId}/schedule`)
        return { success: true }
    } catch (error: any) {
        console.error("Set current session error:", error)
        return { success: false, error: error.message }
    }
}

export async function updateNextActionTicker(programmeId: string, tickerText: string, campZoneId?: string | null) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }
    const perm = await checkZoneWritePermission(programmeId, campZoneId)
    if (!perm.allowed) return { success: false, error: perm.error || "Forbidden" }

    try {
        if (campZoneId) {
            await db.update(programmeCampZones).set({
                nextActionTicker: tickerText.trim() || null,
                updatedAt: new Date(),
            }).where(and(eq(programmeCampZones.id, campZoneId), eq(programmeCampZones.programmeId, programmeId)))
        } else {
            await db.update(programmes).set({
                nextActionTicker: tickerText.trim() || null,
            }).where(eq(programmes.id, programmeId))
        }

        revalidatePath(`/programmes/${programmeId}/schedule`)
        revalidatePath(`/programmes/${programmeId}/meals`)
        revalidatePath(`/programmes/${programmeId}/live-camps`)
        revalidatePath(`/programmes/registrations`)
        return { success: true }
    } catch (error: any) {
        console.error("Update next action ticker error:", error)
        return { success: false, error: error.message }
    }
}

export async function getProgrammeCampDetails(programmeId: string) {
    try {
        const [prog] = await db.select({
            id: programmes.id,
            title: programmes.title,
            nextActionTicker: programmes.nextActionTicker,
            startDate: programmes.startDate,
            endDate: programmes.endDate,
            venue: programmes.venue,
        }).from(programmes).where(eq(programmes.id, programmeId)).limit(1)

        return prog || null
    } catch {
        return null
    }
}

// ============================================================================
// 4. CAMP VISITOR MANAGEMENT
// ============================================================================

export async function getProgrammeVisitors(programmeId: string, campZoneId?: string | null) {
    try {
        const whereClause = campZoneId
            ? and(eq(programmeVisitors.programmeId, programmeId), eq(programmeVisitors.campZoneId, campZoneId))
            : eq(programmeVisitors.programmeId, programmeId)

        const visitors = await db.select()
            .from(programmeVisitors)
            .where(whereClause)
            .orderBy(desc(programmeVisitors.createdAt))

        return { success: true, data: visitors }
    } catch (error: any) {
        console.error("Error fetching visitors:", error)
        return { success: false, error: error.message, data: [] }
    }
}

export async function createProgrammeVisitor(data: {
    programmeId: string
    campZoneId?: string | null
    visitorName: string
    phoneNumber: string
    email?: string
    organization?: string
    purpose: string
    hostDelegateName?: string
    hostDelegatePhone?: string
    tagNumber?: string
    expectedExitTime?: string
    photoUrl?: string
    overnightApproved?: boolean
    overnightReason?: string
    securityNotes?: string
}) {
    const session = await getServerSession()
    if (!data.programmeId || !data.visitorName || !data.phoneNumber || !data.purpose) {
        return { success: false, error: "Please fill out all required fields" }
    }

    try {
        const id = uuidv4()
        const count = await db.select({ count: sql<number>`count(*)` })
            .from(programmeVisitors)
            .where(eq(programmeVisitors.programmeId, data.programmeId))
        const tag = data.tagNumber?.trim() || `VIS-${String(Number(count[0]?.count || 0) + 1).padStart(3, '0')}`

        const parsedExitTime = data.expectedExitTime ? new Date(data.expectedExitTime) : null
        const validExitTime = parsedExitTime && !isNaN(parsedExitTime.getTime()) ? parsedExitTime : null
        const overnightApproved = !!data.overnightApproved
        const actorName = session?.user?.name || "Security Desk"

        const record = {
            id,
            programmeId: data.programmeId,
            campZoneId: data.campZoneId || null,
            visitorName: data.visitorName.trim(),
            phoneNumber: data.phoneNumber.trim(),
            email: data.email?.trim() || null,
            organization: data.organization?.trim() || null,
            purpose: data.purpose.trim(),
            hostDelegateName: data.hostDelegateName?.trim() || null,
            hostDelegatePhone: data.hostDelegatePhone?.trim() || null,
            tagNumber: tag,
            photoUrl: data.photoUrl || null,
            checkInTime: new Date(),
            expectedExitTime: validExitTime,
            overnightApproved,
            overnightReason: overnightApproved ? (data.overnightReason?.trim() || "Approved overnight stay") : null,
            overnightApprovedBy: overnightApproved ? actorName : null,
            status: "CHECKED_IN",
            securityNotes: data.securityNotes?.trim() || null,
            checkedInBy: actorName,
        }

        await db.insert(programmeVisitors).values(record)

        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/visitors`)
        return { success: true, id, tagNumber: tag, visitor: record }
    } catch (error: any) {
        console.error("Create visitor error:", error)
        return { success: false, error: error.message || "Failed to record visitor" }
    }
}

export async function updateVisitorOvernightExemption(
    visitorId: string,
    approved: boolean,
    reason?: string
) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const [existing] = await db.select().from(programmeVisitors).where(eq(programmeVisitors.id, visitorId)).limit(1)
        if (!existing) return { success: false, error: "Visitor not found" }

        await db.update(programmeVisitors).set({
            overnightApproved: approved,
            overnightReason: approved ? (reason?.trim() || "Approved overnight stay") : null,
            overnightApprovedBy: approved ? (session.user.name || "Camp Security") : null,
        }).where(eq(programmeVisitors.id, visitorId))

        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/visitors`)
        return { success: true }
    } catch (error: any) {
        console.error("Overnight exemption error:", error)
        return { success: false, error: error.message || "Failed to update overnight exemption" }
    }
}

export async function broadcastVisitorCurfewAnnouncement(programmeId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const onCamp = await db.select()
            .from(programmeVisitors)
            .where(and(
                eq(programmeVisitors.programmeId, programmeId),
                eq(programmeVisitors.status, "CHECKED_IN")
            ))
            .orderBy(asc(programmeVisitors.checkInTime))

        const toDepart = onCamp.filter(v => !v.overnightApproved)
        if (toDepart.length === 0) {
            return { success: false, error: "No non-exempted visitors are currently on camp to announce." }
        }

        const listLines = toDepart.map((v, idx) =>
            `${idx + 1}. ${v.visitorName} (${v.tagNumber || "No Tag"}) — Host: ${v.hostDelegateName || "N/A"}`
        ).join("\n")

        const content = `All non-residential day visitors are reminded that camp visiting hours end at 7:00 PM. The following ${toDepart.length} visitor(s) are still checked in on camp and are kindly requested to report to the Security Gate for immediate check-out (unless granted overnight clearance):\n\n${listLines}`

        await db.insert(programmeAnnouncements).values({
            id: uuidv4(),
            programmeId,
            title: `7:00 PM Visitor Curfew Announcement (${toDepart.length} On Camp)`,
            content,
            category: "URGENT_DIRECTIVE",
            priority: "CRITICAL",
            targetAudience: "ALL_DELEGATES",
            isPinned: true,
            authorName: `${session.user.name || "Camp Security Desk"} (Security Directorate)`,
        })

        revalidatePath(`/dashboard/admin/programmes/${programmeId}/announcements`)
        revalidatePath(`/programmes/${programmeId}/announcements`)
        return { success: true, count: toDepart.length }
    } catch (error: any) {
        console.error("Broadcast curfew announcement error:", error)
        return { success: false, error: error.message || "Failed to broadcast announcement" }
    }
}

export async function checkOutProgrammeVisitor(visitorId: string, securityNotes?: string) {
    const session = await getServerSession()
    try {
        const [existing] = await db.select().from(programmeVisitors).where(eq(programmeVisitors.id, visitorId)).limit(1)
        if (!existing) return { success: false, error: "Visitor not found" }

        await db.update(programmeVisitors).set({
            status: "CHECKED_OUT",
            checkOutTime: new Date(),
            checkedOutBy: session?.user?.name || "Security Desk",
            securityNotes: securityNotes ? `${existing.securityNotes ? existing.securityNotes + " | " : ""}${securityNotes}` : existing.securityNotes,
        }).where(eq(programmeVisitors.id, visitorId))

        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/visitors`)
        return { success: true }
    } catch (error: any) {
        console.error("Visitor checkout error:", error)
        return { success: false, error: error.message || "Failed to check out visitor" }
    }
}

export async function deleteProgrammeVisitor(visitorId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const [existing] = await db.select().from(programmeVisitors).where(eq(programmeVisitors.id, visitorId)).limit(1)
        if (!existing) return { success: false, error: "Visitor not found" }

        await db.delete(programmeVisitors).where(eq(programmeVisitors.id, visitorId))
        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/visitors`)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 5. CAMP EXIT PROCEDURES, GATE PASSES & DAILY MOVEMENT REPORTS
// Workflow: Delegate Request (PENDING_WAKIL) -> LG Wakil Approval (WAKIL_APPROVED)
//           -> Security Unit Permit Issuance (ACTIVE / EXITED_FINAL)
//           -> Return Check-In (RETURNED / RETURNED_LATE) & Daily Reports
// ============================================================================

let gatePassColumnsEnsured: Promise<void> | null = null

async function ensureGatePassWorkflowColumns(): Promise<void> {
    if (gatePassColumnsEnsured) return gatePassColumnsEnsured
    gatePassColumnsEnsured = (async () => {
        try {
            const res: any = await db.execute(sql.raw("SHOW COLUMNS FROM `programme_gate_passes`"))
            const rows: any[] = Array.isArray(res?.[0]) ? res[0] : Array.isArray(res) ? res : []
            const existingCols = new Set(rows.map((r: any) => String(r.Field || r.field || "")))

            const requiredCols: Array<{ name: string; def: string }> = [
                { name: "requestCode", def: "VARCHAR(64) NULL" },
                { name: "requesterUserId", def: "VARCHAR(255) NULL" },
                { name: "delegateEmail", def: "VARCHAR(255) NULL" },
                { name: "state", def: "VARCHAR(255) NULL" },
                { name: "localGovernment", def: "VARCHAR(255) NULL" },
                { name: "branch", def: "VARCHAR(255) NULL" },
                { name: "exitType", def: "VARCHAR(32) DEFAULT 'TEMPORARY'" },
                { name: "requestedExitTime", def: "TIMESTAMP(3) NULL" },
                { name: "wakilApprovedBy", def: "VARCHAR(255) NULL" },
                { name: "wakilApprovedByUserId", def: "VARCHAR(255) NULL" },
                { name: "wakilApprovedAt", def: "TIMESTAMP(3) NULL" },
                { name: "wakilNotes", def: "TEXT NULL" },
                { name: "permitNumber", def: "VARCHAR(64) NULL" },
                { name: "permitIssuedBy", def: "VARCHAR(255) NULL" },
                { name: "permitIssuedByUserId", def: "VARCHAR(255) NULL" },
                { name: "permitIssuedAt", def: "TIMESTAMP(3) NULL" },
                { name: "securityNotes", def: "TEXT NULL" },
                { name: "rejectionReason", def: "TEXT NULL" },
                { name: "rejectedBy", def: "VARCHAR(255) NULL" },
                { name: "rejectedAt", def: "TIMESTAMP(3) NULL" },
            ]

            const missing = requiredCols.filter((c) => !existingCols.has(c.name))
            if (missing.length > 0) {
                const addClauses = missing.map((c) => `ADD COLUMN \`${c.name}\` ${c.def}`).join(", ")
                await db.execute(sql.raw(`ALTER TABLE \`programme_gate_passes\` MODIFY COLUMN \`expectedReturnTime\` TIMESTAMP(3) NULL, ${addClauses}`))
                if (missing.some((c) => c.name === "permitNumber")) {
                    await db.execute(
                        sql.raw(
                            "UPDATE `programme_gate_passes` SET `permitNumber` = COALESCE(`permitNumber`, `passNumber`), `permitIssuedAt` = COALESCE(`permitIssuedAt`, `exitTime`, `createdAt`), `permitIssuedBy` = COALESCE(`permitIssuedBy`, `securityOfficerExit`, `approvedBy`), `exitType` = COALESCE(`exitType`, 'TEMPORARY') WHERE `status` IN ('ACTIVE', 'RETURNED', 'RETURNED_LATE', 'OVERDUE')"
                        )
                    )
                }
            }
        } catch (err) {
            console.error("ensureGatePassWorkflowColumns warning:", err)
            gatePassColumnsEnsured = null
        }
    })()
    return gatePassColumnsEnsured
}

export async function getProgrammeGatePasses(programmeId: string, campZoneId?: string | null) {
    try {
        await ensureGatePassWorkflowColumns()
        const whereClause = campZoneId
            ? and(eq(programmeGatePasses.programmeId, programmeId), eq(programmeGatePasses.campZoneId, campZoneId))
            : eq(programmeGatePasses.programmeId, programmeId)

        const passes = await db.select()
            .from(programmeGatePasses)
            .where(whereClause)
            .orderBy(desc(programmeGatePasses.createdAt))

        return { success: true, data: passes }
    } catch (error: any) {
        console.error("Error fetching gate passes:", error)
        return { success: false, error: error.message, data: [] }
    }
}

export async function getProgrammeGatePassById(passId: string) {
    try {
        await ensureGatePassWorkflowColumns()
        const [pass] = await db.select()
            .from(programmeGatePasses)
            .where(eq(programmeGatePasses.id, passId))
            .limit(1)

        if (!pass) return { success: false, error: "Exit permit record not found", data: null, programme: null }

        const [prog] = await db.select()
            .from(programmes)
            .where(eq(programmes.id, pass.programmeId))
            .limit(1)

        return { success: true, data: pass, programme: prog || null }
    } catch (error: any) {
        console.error("Error fetching gate pass by ID:", error)
        return { success: false, error: error.message || "Failed to fetch exit permit", data: null, programme: null }
    }
}

export async function getDelegateRegistrationProfile(programmeId: string) {
    const session = await getServerSession()
    if (!session?.user?.id && !session?.user?.email) {
        return { success: true, data: null }
    }

    try {
        const conditions = []
        if (session.user.id) conditions.push(eq(programmeRegistrations.userId, session.user.id))
        if (session.user.email) conditions.push(eq(programmeRegistrations.email, session.user.email))

        const [reg] = await db.select({
            id: programmeRegistrations.id,
            name: programmeRegistrations.name,
            email: programmeRegistrations.email,
            phone: programmeRegistrations.phone,
            state: programmeRegistrations.state,
            lga: programmeRegistrations.lga,
            branch: programmeRegistrations.branch,
        })
            .from(programmeRegistrations)
            .where(and(
                eq(programmeRegistrations.programmeId, programmeId),
                conditions.length > 1 ? or(...conditions) : conditions[0]
            ))
            .limit(1)

        return { success: true, data: reg || null }
    } catch (error: any) {
        console.error("getDelegateRegistrationProfile error:", error)
        return { success: false, data: null }
    }
}

export async function lookupDelegateExitRequests(programmeId: string, query?: string) {
    try {
        await ensureGatePassWorkflowColumns()
        const session = await getServerSession()
        const trimmed = query?.trim()

        if (trimmed) {
            const matches = await db.select()
                .from(programmeGatePasses)
                .where(and(
                    eq(programmeGatePasses.programmeId, programmeId),
                    or(
                        eq(programmeGatePasses.requestCode, trimmed.toUpperCase()),
                        eq(programmeGatePasses.permitNumber, trimmed.toUpperCase()),
                        eq(programmeGatePasses.passNumber, trimmed.toUpperCase()),
                        eq(programmeGatePasses.phoneNumber, trimmed),
                        eq(programmeGatePasses.delegateEmail, trimmed)
                    )
                ))
                .orderBy(desc(programmeGatePasses.createdAt))

            return { success: true, data: matches }
        }

        if (session?.user?.id || session?.user?.email) {
            const userConditions = []
            if (session.user.id) userConditions.push(eq(programmeGatePasses.requesterUserId, session.user.id))
            if (session.user.email) userConditions.push(eq(programmeGatePasses.delegateEmail, session.user.email))

            const mine = await db.select()
                .from(programmeGatePasses)
                .where(and(
                    eq(programmeGatePasses.programmeId, programmeId),
                    userConditions.length > 1 ? or(...userConditions) : userConditions[0]
                ))
                .orderBy(desc(programmeGatePasses.createdAt))

            return { success: true, data: mine }
        }

        return { success: true, data: [] }
    } catch (error: any) {
        console.error("lookupDelegateExitRequests error:", error)
        return { success: false, error: error.message || "Lookup failed", data: [] }
    }
}

// STAGE 1: Delegate initiates a request to leave the camp site
export async function submitDelegateExitRequest(data: {
    programmeId: string
    campZoneId?: string | null
    registrationId?: string
    delegateName: string
    phoneNumber: string
    delegateEmail?: string
    state?: string
    localGovernment: string
    branch?: string
    exitType: "TEMPORARY" | "FINAL_EXIT"
    reason: string
    destination: string
    requestedExitTime?: string
    expectedReturnTime?: string
    notes?: string
}) {
    await ensureGatePassWorkflowColumns()
    const session = await getServerSession()

    if (
        !data.programmeId ||
        !data.delegateName?.trim() ||
        !data.phoneNumber?.trim() ||
        !data.localGovernment?.trim() ||
        !data.reason?.trim() ||
        !data.destination?.trim()
    ) {
        return { success: false, error: "Please fill out delegate name, phone, Local Government, reason, and destination." }
    }

    const exitType = data.exitType === "FINAL_EXIT" ? "FINAL_EXIT" : "TEMPORARY"
    if (exitType === "TEMPORARY" && !data.expectedReturnTime) {
        return { success: false, error: "Expected return time is required for a temporary camp exit." }
    }

    try {
        const id = uuidv4()
        const requestCode = generateShortCode("EXIT")

        // Auto-resolve registrationId if not explicitly passed
        let resolvedRegId = data.registrationId || null
        if (!resolvedRegId) {
            const lookupConds = []
            if (session?.user?.id) lookupConds.push(eq(programmeRegistrations.userId, session.user.id))
            if (data.delegateEmail?.trim()) lookupConds.push(eq(programmeRegistrations.email, data.delegateEmail.trim()))
            if (data.phoneNumber?.trim()) lookupConds.push(eq(programmeRegistrations.phone, data.phoneNumber.trim()))

            if (lookupConds.length > 0) {
                const [reg] = await db.select({ id: programmeRegistrations.id })
                    .from(programmeRegistrations)
                    .where(and(
                        eq(programmeRegistrations.programmeId, data.programmeId),
                        lookupConds.length > 1 ? or(...lookupConds) : lookupConds[0]
                    ))
                    .limit(1)
                if (reg) resolvedRegId = reg.id
            }
        }

        const requestedExitDate = data.requestedExitTime ? new Date(data.requestedExitTime) : new Date()
        const expectedReturnDate = exitType === "TEMPORARY" && data.expectedReturnTime
            ? new Date(data.expectedReturnTime)
            : null

        await db.insert(programmeGatePasses).values({
            id,
            programmeId: data.programmeId,
            campZoneId: data.campZoneId || null,
            registrationId: resolvedRegId,
            requestCode,
            requesterUserId: session?.user?.id || null,
            delegateName: data.delegateName.trim(),
            phoneNumber: data.phoneNumber.trim(),
            delegateEmail: data.delegateEmail?.trim() || session?.user?.email || null,
            state: data.state?.trim() || null,
            localGovernment: data.localGovernment.trim(),
            branch: data.branch?.trim() || null,
            exitType,
            passNumber: requestCode, // Replaced with official Permit # once Security Unit issues permit
            reason: data.reason.trim(),
            destination: data.destination.trim(),
            requestedExitTime: requestedExitDate,
            exitTime: requestedExitDate,
            expectedReturnTime: expectedReturnDate,
            status: "PENDING_WAKIL",
            notes: data.notes?.trim() || null,
        })

        revalidatePath(`/programmes/${data.programmeId}/gate-pass`)
        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/gate-pass`)
        return { success: true, id, requestCode }
    } catch (error: any) {
        console.error("submitDelegateExitRequest error:", error)
        return { success: false, error: error.message || "Failed to submit camp exit request" }
    }
}

// STAGE 2: Local Government Wakil reviews and approves (or rejects) the delegate's exit request
export async function wakilReviewExitRequest(data: {
    passId: string
    decision: "APPROVE" | "REJECT"
    wakilName?: string
    wakilNotes?: string
    rejectionReason?: string
}) {
    await ensureGatePassWorkflowColumns()
    const session = await getServerSession()
    if (!session?.user?.id) {
        return { success: false, error: "Unauthorized. Please sign in as a Local Government Wakil or authorized officer." }
    }

    try {
        const [existing] = await db.select()
            .from(programmeGatePasses)
            .where(eq(programmeGatePasses.id, data.passId))
            .limit(1)

        if (!existing) return { success: false, error: "Exit request not found" }
        if (existing.status !== "PENDING_WAKIL") {
            return { success: false, error: `Request cannot be reviewed by Wakil at status: ${existing.status}` }
        }

        const actorName = data.wakilName?.trim() || session.user.name || "Local Government Wakil"
        const now = new Date()

        if (data.decision === "APPROVE") {
            await db.update(programmeGatePasses).set({
                status: "WAKIL_APPROVED",
                wakilApprovedBy: actorName,
                wakilApprovedByUserId: session.user.id,
                wakilApprovedAt: now,
                wakilNotes: data.wakilNotes?.trim() || null,
                approvedBy: `${actorName} (Wakil - ${existing.localGovernment || "LGA"})`,
            }).where(eq(programmeGatePasses.id, data.passId))
        } else {
            if (!data.rejectionReason?.trim()) {
                return { success: false, error: "Please provide a reason for declining this exit request." }
            }
            await db.update(programmeGatePasses).set({
                status: "WAKIL_REJECTED",
                wakilNotes: data.wakilNotes?.trim() || null,
                rejectionReason: data.rejectionReason.trim(),
                rejectedBy: `${actorName} (Wakil)`,
                rejectedAt: now,
            }).where(eq(programmeGatePasses.id, data.passId))
        }

        revalidatePath(`/programmes/${existing.programmeId}/gate-pass`)
        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/gate-pass`)
        return { success: true }
    } catch (error: any) {
        console.error("wakilReviewExitRequest error:", error)
        return { success: false, error: error.message || "Failed to record Wakil decision" }
    }
}

// STAGE 3: Security Unit receives Wakil-approved request and issues official Exit Permit (or declines)
export async function securityIssueExitPermit(data: {
    passId: string
    decision: "ISSUE" | "REJECT"
    securityOfficerName?: string
    securityNotes?: string
    rejectionReason?: string
    expectedReturnTime?: string
}) {
    await ensureGatePassWorkflowColumns()
    const session = await getServerSession()
    if (!session?.user?.id) {
        return { success: false, error: "Unauthorized. Please sign in as a Security Unit officer." }
    }

    try {
        const [existing] = await db.select()
            .from(programmeGatePasses)
            .where(eq(programmeGatePasses.id, data.passId))
            .limit(1)

        if (!existing) return { success: false, error: "Exit request not found" }
        if (existing.status !== "WAKIL_APPROVED") {
            return {
                success: false,
                error: "Security Unit can only issue an exit permit after Local Government Wakil approval."
            }
        }

        const officerName = data.securityOfficerName?.trim() || session.user.name || "Camp Security Unit"
        const now = new Date()

        if (data.decision === "REJECT") {
            if (!data.rejectionReason?.trim()) {
                return { success: false, error: "Please provide a security reason for holding/declining the permit." }
            }
            await db.update(programmeGatePasses).set({
                status: "SECURITY_REJECTED",
                securityNotes: data.securityNotes?.trim() || null,
                rejectionReason: data.rejectionReason.trim(),
                rejectedBy: `${officerName} (Security Unit)`,
                rejectedAt: now,
            }).where(eq(programmeGatePasses.id, data.passId))

            revalidatePath(`/programmes/${existing.programmeId}/gate-pass`)
            revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/gate-pass`)
            return { success: true }
        }

        // Generate sequential official Exit Permit number for this programme
        const issuedRows = await db.select({ count: sql<number>`count(*)` })
            .from(programmeGatePasses)
            .where(and(
                eq(programmeGatePasses.programmeId, existing.programmeId),
                sql`${programmeGatePasses.permitNumber} IS NOT NULL`
            ))
        const seq = Number(issuedRows[0]?.count || 0) + 1
        const year = now.getFullYear()
        const permitNumber = `EP-${year}-${String(seq).padStart(4, "0")}`
        const nextStatus = existing.exitType === "FINAL_EXIT" ? "EXITED_FINAL" : "ACTIVE"

        await db.update(programmeGatePasses).set({
            status: nextStatus,
            permitNumber,
            passNumber: permitNumber,
            permitIssuedBy: officerName,
            permitIssuedByUserId: session.user.id,
            permitIssuedAt: now,
            securityOfficerExit: officerName,
            exitTime: now,
            ...(data.expectedReturnTime ? { expectedReturnTime: new Date(data.expectedReturnTime) } : {}),
            securityNotes: data.securityNotes?.trim() || null,
        }).where(eq(programmeGatePasses.id, data.passId))

        revalidatePath(`/programmes/${existing.programmeId}/gate-pass`)
        revalidatePath(`/programmes/${existing.programmeId}/gate-pass/permit/${existing.id}`)
        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/gate-pass`)
        return { success: true, permitNumber, status: nextStatus }
    } catch (error: any) {
        console.error("securityIssueExitPermit error:", error)
        return { success: false, error: error.message || "Failed to issue exit permit" }
    }
}

// Direct Security Desk issuance (for emergency / verified walk-in with recorded Wakil endorsement)
export async function createProgrammeGatePass(data: {
    programmeId: string
    campZoneId?: string | null
    registrationId?: string
    delegateName: string
    phoneNumber: string
    state?: string
    localGovernment?: string
    branch?: string
    exitType?: "TEMPORARY" | "FINAL_EXIT"
    wakilApprovedBy?: string
    reason: string
    destination: string
    expectedReturnTime?: string // ISO string or parsable date string
    notes?: string
}) {
    await ensureGatePassWorkflowColumns()
    const session = await getServerSession()
    if (!data.programmeId || !data.delegateName || !data.phoneNumber || !data.destination) {
        return { success: false, error: "Please fill out all required fields" }
    }

    const exitType = data.exitType === "FINAL_EXIT" ? "FINAL_EXIT" : "TEMPORARY"
    if (exitType === "TEMPORARY" && !data.expectedReturnTime) {
        return { success: false, error: "Expected return time is required for a temporary exit" }
    }

    try {
        const id = uuidv4()
        const now = new Date()
        const count = await db.select({ count: sql<number>`count(*)` })
            .from(programmeGatePasses)
            .where(and(
                eq(programmeGatePasses.programmeId, data.programmeId),
                sql`${programmeGatePasses.permitNumber} IS NOT NULL`
            ))
        const seq = Number(count[0]?.count || 0) + 1
        const permitNum = `EP-${now.getFullYear()}-${String(seq).padStart(4, "0")}`
        const requestCode = generateShortCode("EXIT")
        const officerName = session?.user?.name || "Main Gate Security"
        const wakilName = data.wakilApprovedBy?.trim() || "Verified LG Wakil (Walk-in)"
        const nextStatus = exitType === "FINAL_EXIT" ? "EXITED_FINAL" : "ACTIVE"

        await db.insert(programmeGatePasses).values({
            id,
            programmeId: data.programmeId,
            campZoneId: data.campZoneId || null,
            registrationId: data.registrationId || null,
            requestCode,
            delegateName: data.delegateName.trim(),
            phoneNumber: data.phoneNumber.trim(),
            state: data.state?.trim() || null,
            localGovernment: data.localGovernment?.trim() || null,
            branch: data.branch?.trim() || null,
            exitType,
            passNumber: permitNum,
            permitNumber: permitNum,
            reason: data.reason.trim(),
            destination: data.destination.trim(),
            requestedExitTime: now,
            exitTime: now,
            expectedReturnTime: exitType === "TEMPORARY" && data.expectedReturnTime ? new Date(data.expectedReturnTime) : null,
            status: nextStatus,
            wakilApprovedBy: wakilName,
            wakilApprovedAt: now,
            permitIssuedBy: officerName,
            permitIssuedByUserId: session?.user?.id || null,
            permitIssuedAt: now,
            approvedBy: wakilName,
            securityOfficerExit: officerName,
            notes: data.notes?.trim() || null,
        })

        revalidatePath(`/programmes/${data.programmeId}/gate-pass`)
        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/gate-pass`)
        return { success: true, id, passNumber: permitNum, permitNumber: permitNum }
    } catch (error: any) {
        console.error("Create gate pass error:", error)
        return { success: false, error: error.message || "Failed to issue exit permit" }
    }
}

export async function recordGatePassReturn(passId: string, returnNotes?: string) {
    await ensureGatePassWorkflowColumns()
    const session = await getServerSession()
    try {
        const [existing] = await db.select().from(programmeGatePasses).where(eq(programmeGatePasses.id, passId)).limit(1)
        if (!existing) return { success: false, error: "Exit permit not found" }

        const now = new Date()
        const isOverdue = Boolean(existing.expectedReturnTime && now > new Date(existing.expectedReturnTime))

        await db.update(programmeGatePasses).set({
            status: isOverdue ? "RETURNED_LATE" : "RETURNED",
            actualReturnTime: now,
            securityOfficerReturn: session?.user?.name || "Main Gate Security",
            notes: returnNotes ? `${existing.notes ? existing.notes + " | " : ""}${returnNotes}` : existing.notes,
        }).where(eq(programmeGatePasses.id, passId))

        revalidatePath(`/programmes/${existing.programmeId}/gate-pass`)
        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/gate-pass`)
        return { success: true, isOverdue }
    } catch (error: any) {
        console.error("Gate pass return error:", error)
        return { success: false, error: error.message || "Failed to record return" }
    }
}

export async function cancelProgrammeGatePass(passId: string) {
    await ensureGatePassWorkflowColumns()
    try {
        const [existing] = await db.select().from(programmeGatePasses).where(eq(programmeGatePasses.id, passId)).limit(1)
        if (!existing) return { success: false, error: "Exit permit not found" }

        await db.update(programmeGatePasses).set({
            status: "CANCELLED"
        }).where(eq(programmeGatePasses.id, passId))

        revalidatePath(`/programmes/${existing.programmeId}/gate-pass`)
        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/gate-pass`)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// DAILY EXIT PERMIT REPORT GENERATOR
function toDateKey(dt: Date | string | null | undefined): string {
    if (!dt) return ""
    const d = new Date(dt)
    if (Number.isNaN(d.getTime())) return ""
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, "0")
    const day = String(d.getDate()).padStart(2, "0")
    return `${y}-${m}-${day}`
}

export async function getDailyExitPermitReport(programmeId: string, reportDate?: string) {
    try {
        await ensureGatePassWorkflowColumns()
        const [prog] = await db.select({
            id: programmes.id,
            title: programmes.title,
            venue: programmes.venue,
            startDate: programmes.startDate,
            endDate: programmes.endDate,
        })
            .from(programmes)
            .where(eq(programmes.id, programmeId))
            .limit(1)

        const allPasses = await db.select()
            .from(programmeGatePasses)
            .where(eq(programmeGatePasses.programmeId, programmeId))
            .orderBy(desc(programmeGatePasses.createdAt))

        const now = new Date()
        const targetDate = reportDate && /^\d{4}-\d{2}-\d{2}$/.test(reportDate)
            ? reportDate
            : toDateKey(now)

        // Group all records by operational date (permitIssuedAt if issued, else createdAt)
        const byDateMap = new Map<string, typeof allPasses>()
        for (const p of allPasses) {
            const key = toDateKey(p.permitIssuedAt || p.createdAt) || targetDate
            const arr = byDateMap.get(key) || []
            arr.push(p)
            byDateMap.set(key, arr)
        }

        const buildSummary = (dateKey: string, list: typeof allPasses) => {
            const issued = list.filter((p) => Boolean(p.permitNumber) || ["ACTIVE", "EXITED_FINAL", "RETURNED", "RETURNED_LATE", "OVERDUE"].includes(p.status || ""))
            const active = list.filter((p) => p.status === "ACTIVE")
            const overdue = active.filter((p) => p.expectedReturnTime && new Date(p.expectedReturnTime) < now)
            const finalExits = list.filter((p) => p.status === "EXITED_FINAL")
            const returnedOnTime = list.filter((p) => p.status === "RETURNED")
            const returnedLate = list.filter((p) => p.status === "RETURNED_LATE")
            const pendingWakil = list.filter((p) => p.status === "PENDING_WAKIL")
            const awaitingSecurity = list.filter((p) => p.status === "WAKIL_APPROVED")
            const rejectedOrCancelled = list.filter((p) =>
                ["WAKIL_REJECTED", "SECURITY_REJECTED", "CANCELLED"].includes(p.status || "")
            )

            return {
                date: dateKey,
                totalRequests: list.length,
                pendingWakil: pendingWakil.length,
                awaitingSecurity: awaitingSecurity.length,
                permitsIssued: issued.length,
                temporaryExits: issued.filter((p) => (p.exitType || "TEMPORARY") === "TEMPORARY").length,
                finalExits: finalExits.length,
                currentlyOutside: active.length,
                overdue: overdue.length,
                returnedOnTime: returnedOnTime.length,
                returnedLate: returnedLate.length,
                rejectedOrCancelled: rejectedOrCancelled.length,
            }
        }

        const dailySummaries = Array.from(byDateMap.entries())
            .map(([dateKey, list]) => buildSummary(dateKey, list))
            .sort((a, b) => b.date.localeCompare(a.date))

        const dayRecords = byDateMap.get(targetDate) || []
        const selectedSummary = buildSummary(targetDate, dayRecords)

        // LGA breakdown for the selected day
        const lgaMap = new Map<string, { lga: string; total: number; issued: number; outside: number; returned: number; finalExit: number }>()
        for (const p of dayRecords) {
            const lga = p.localGovernment?.trim() || "Unspecified LGA"
            const cur = lgaMap.get(lga) || { lga, total: 0, issued: 0, outside: 0, returned: 0, finalExit: 0 }
            cur.total += 1
            if (p.permitNumber || ["ACTIVE", "EXITED_FINAL", "RETURNED", "RETURNED_LATE"].includes(p.status || "")) cur.issued += 1
            if (p.status === "ACTIVE") cur.outside += 1
            if (p.status === "RETURNED" || p.status === "RETURNED_LATE") cur.returned += 1
            if (p.status === "EXITED_FINAL") cur.finalExit += 1
            lgaMap.set(lga, cur)
        }

        // Reason breakdown for the selected day
        const reasonMap = new Map<string, number>()
        for (const p of dayRecords) {
            const r = p.reason || "Other"
            reasonMap.set(r, (reasonMap.get(r) || 0) + 1)
        }

        return {
            success: true,
            data: {
                programme: prog || null,
                reportDate: targetDate,
                generatedAt: now.toISOString(),
                summary: selectedSummary,
                records: dayRecords,
                lgaBreakdown: Array.from(lgaMap.values()).sort((a, b) => b.total - a.total),
                reasonBreakdown: Array.from(reasonMap.entries())
                    .map(([reason, count]) => ({ reason, count }))
                    .sort((a, b) => b.count - a.count),
                dailySummaries,
            },
        }
    } catch (error: any) {
        console.error("getDailyExitPermitReport error:", error)
        return { success: false, error: error.message || "Failed to generate daily report", data: null }
    }
}

// ============================================================================
// 6. CAMP BUSINESS & VENDOR APPLICATION, REVIEW, PAYMENT & LICENSING WORKFLOW
// ============================================================================

function generateShortCode(prefix: string): string {
    const year = new Date().getFullYear()
    const randomPart = uuidv4().replace(/-/g, "").slice(0, 6).toUpperCase()
    return `${prefix}-${year}-${randomPart}`
}

let vendorColumnsEnsured: Promise<void> | null = null

async function ensureVendorWorkflowColumns(): Promise<void> {
    if (vendorColumnsEnsured) return vendorColumnsEnsured
    vendorColumnsEnsured = (async () => {
        try {
            const res: any = await db.execute(sql.raw("SHOW COLUMNS FROM `programme_vendors`"))
            const rows: any[] = Array.isArray(res?.[0]) ? res[0] : Array.isArray(res) ? res : []
            const existingCols = new Set(rows.map((r: any) => String(r.Field || r.field || "")))

            const requiredCols: Array<{ name: string; def: string }> = [
                { name: "applicantUserId", def: "VARCHAR(255) NULL" },
                { name: "applicationCode", def: "VARCHAR(64) NULL" },
                { name: "goodsToSell", def: "TEXT NULL" },
                { name: "spaceType", def: "VARCHAR(100) DEFAULT 'STANDARD_STALL'" },
                { name: "acceptedTerms", def: "BOOLEAN DEFAULT FALSE" },
                { name: "acceptedIslamicEtiquette", def: "BOOLEAN DEFAULT FALSE" },
                { name: "undertakingSignatory", def: "VARCHAR(255) NULL" },
                { name: "undertakingSignedAt", def: "TIMESTAMP(3) NULL" },
                { name: "applicationStatus", def: "VARCHAR(50) DEFAULT 'PENDING_REVIEW'" },
                { name: "assignedOfficerName", def: "VARCHAR(255) NULL" },
                { name: "reviewedBy", def: "VARCHAR(255) NULL" },
                { name: "reviewedAt", def: "TIMESTAMP(3) NULL" },
                { name: "reviewNotes", def: "TEXT NULL" },
                { name: "rejectionReason", def: "TEXT NULL" },
                { name: "feeAmount", def: "DECIMAL(10, 2) DEFAULT 0.00" },
                { name: "paymentReference", def: "VARCHAR(255) NULL" },
                { name: "paidAt", def: "TIMESTAMP(3) NULL" },
                { name: "allocationCode", def: "VARCHAR(64) NULL" },
                { name: "licenceNumber", def: "VARCHAR(64) NULL" },
                { name: "licenceIssuedAt", def: "TIMESTAMP(3) NULL" },
                { name: "licenceIssuedBy", def: "VARCHAR(255) NULL" },
            ]

            const missing = requiredCols.filter((c) => !existingCols.has(c.name))
            if (missing.length > 0) {
                const addClauses = missing.map((c) => `ADD COLUMN \`${c.name}\` ${c.def}`).join(", ")
                await db.execute(sql.raw(`ALTER TABLE \`programme_vendors\` ${addClauses}`))
                if (missing.some((c) => c.name === "applicationStatus")) {
                    await db.execute(
                        sql.raw(
                            "UPDATE `programme_vendors` SET `applicationStatus` = 'LICENSED' WHERE `applicationStatus` IS NULL OR `applicationStatus` = 'PENDING_REVIEW'"
                        )
                    )
                }
            }
        } catch (err) {
            console.error("ensureVendorWorkflowColumns warning:", err)
            vendorColumnsEnsured = null
        }
    })()
    return vendorColumnsEnsured
}

export async function getAssignedBusinessOfficer(programmeId: string) {
    try {
        const depts = await db.select()
            .from(programmeDepartments)
            .where(eq(programmeDepartments.programmeId, programmeId))

        const bizDept = depts.find(
            (d) =>
                d.code?.toUpperCase() === "BUSINESS" ||
                d.code?.toUpperCase() === "BAZAAR" ||
                d.name?.toLowerCase().includes("business") ||
                d.name?.toLowerCase().includes("bazaar")
        )

        return {
            success: true,
            officer: bizDept
                ? {
                      departmentName: bizDept.name,
                      name: bizDept.leadOfficerName || "Assigned Business Officer",
                      phone: bizDept.leadOfficerPhone || null,
                      email: bizDept.leadOfficerEmail || null,
                  }
                : {
                      departmentName: "Business & Commercial Stalls Committee",
                      name: "Assigned Business Officer",
                      phone: null,
                      email: null,
                  },
        }
    } catch (error: any) {
        return {
            success: false,
            officer: {
                departmentName: "Business & Commercial Stalls Committee",
                name: "Assigned Business Officer",
                phone: null,
                email: null,
            },
        }
    }
}

export async function getProgrammeVendors(
    programmeId: string,
    options?: { onlyLicensed?: boolean; campZoneId?: string | null }
) {
    try {
        await ensureVendorWorkflowColumns()
        const whereClause = options?.campZoneId
            ? and(eq(programmeVendors.programmeId, programmeId), eq(programmeVendors.campZoneId, options.campZoneId))
            : eq(programmeVendors.programmeId, programmeId)

        const vendors = await db.select()
            .from(programmeVendors)
            .where(whereClause)
            .orderBy(desc(programmeVendors.createdAt), asc(programmeVendors.businessName))

        const filtered = options?.onlyLicensed
            ? vendors.filter(
                  (v) =>
                      v.applicationStatus === "LICENSED" ||
                      (!v.applicationStatus && v.securityClearance === "APPROVED")
              )
            : vendors

        return { success: true, data: filtered }
    } catch (error: any) {
        console.error("Error fetching vendors:", error)
        return { success: false, error: error.message, data: [] }
    }
}

export async function getProgrammeVendorById(vendorId: string) {
    try {
        await ensureVendorWorkflowColumns()
        const [vendor] = await db.select()
            .from(programmeVendors)
            .where(eq(programmeVendors.id, vendorId))
            .limit(1)

        if (!vendor) return { success: false, error: "Vendor application not found", data: null, programme: null }

        const [prog] = await db.select({
            id: programmes.id,
            title: programmes.title,
            venue: programmes.venue,
            startDate: programmes.startDate,
            endDate: programmes.endDate,
        }).from(programmes).where(eq(programmes.id, vendor.programmeId)).limit(1)

        return { success: true, data: vendor, programme: prog || null }
    } catch (error: any) {
        console.error("Error fetching vendor by id:", error)
        return { success: false, error: error.message, data: null, programme: null }
    }
}

export async function lookupVendorApplications(programmeId: string, query?: string) {
    try {
        await ensureVendorWorkflowColumns()
        const session = await getServerSession()
        const trimmed = query?.trim()

        if (trimmed) {
            const all = await db.select()
                .from(programmeVendors)
                .where(eq(programmeVendors.programmeId, programmeId))
                .orderBy(desc(programmeVendors.createdAt))

            const q = trimmed.toLowerCase()
            const matches = all.filter(
                (v) =>
                    v.applicationCode?.toLowerCase() === q ||
                    v.allocationCode?.toLowerCase() === q ||
                    v.licenceNumber?.toLowerCase() === q ||
                    v.phoneNumber?.replace(/\s+/g, "").toLowerCase() === q.replace(/\s+/g, "") ||
                    v.email?.toLowerCase() === q
            )
            return { success: true, data: matches }
        }

        if (session?.user?.id || session?.user?.email) {
            const conditions = []
            if (session.user.id) conditions.push(eq(programmeVendors.applicantUserId, session.user.id))
            if (session.user.email) conditions.push(eq(programmeVendors.email, session.user.email))

            const mine = await db.select()
                .from(programmeVendors)
                .where(and(eq(programmeVendors.programmeId, programmeId), or(...conditions)))
                .orderBy(desc(programmeVendors.createdAt))

            return { success: true, data: mine }
        }

        return { success: true, data: [] }
    } catch (error: any) {
        console.error("Lookup vendor applications error:", error)
        return { success: false, error: error.message || "Lookup failed", data: [] }
    }
}

export async function submitVendorSpaceApplication(data: {
    programmeId: string
    campZoneId?: string | null
    businessName: string
    ownerName: string
    phoneNumber: string
    whatsappNumber?: string
    email: string
    category: string
    goodsToSell: string
    spaceType?: string
    description?: string
    acceptedTerms: boolean
    acceptedIslamicEtiquette: boolean
    undertakingSignatory: string
}) {
    const session = await getServerSession()

    if (
        !data.programmeId ||
        !data.businessName?.trim() ||
        !data.ownerName?.trim() ||
        !data.phoneNumber?.trim() ||
        !data.email?.trim() ||
        !data.category?.trim() ||
        !data.goodsToSell?.trim()
    ) {
        return { success: false, error: "Please complete all required application fields, including the goods/items to be sold." }
    }

    if (!data.acceptedTerms) {
        return { success: false, error: "You must accept the TMC Camp Business Terms & Conditions to apply." }
    }

    if (!data.acceptedIslamicEtiquette) {
        return { success: false, error: "You must accept the undertaking to abide by Islamic marketing etiquette." }
    }

    if (!data.undertakingSignatory?.trim()) {
        return { success: false, error: "Please type your full name to sign the seller undertaking." }
    }

    try {
        await ensureVendorWorkflowColumns()
        const id = uuidv4()
        const applicationCode = generateShortCode("BIZ")
        const { officer } = await getAssignedBusinessOfficer(data.programmeId)

        await db.insert(programmeVendors).values({
            id,
            programmeId: data.programmeId,
            campZoneId: data.campZoneId || null,
            applicantUserId: session?.user?.id || null,
            applicationCode,
            businessName: data.businessName.trim(),
            ownerName: data.ownerName.trim(),
            phoneNumber: data.phoneNumber.trim(),
            whatsappNumber: data.whatsappNumber?.trim() || data.phoneNumber.trim(),
            email: data.email.trim().toLowerCase(),
            category: data.category.toUpperCase(),
            goodsToSell: data.goodsToSell.trim(),
            spaceType: data.spaceType?.trim() || "STANDARD_STALL",
            description: data.description?.trim() || data.goodsToSell.trim(),
            acceptedTerms: true,
            acceptedIslamicEtiquette: true,
            undertakingSignatory: data.undertakingSignatory.trim(),
            undertakingSignedAt: new Date(),
            applicationStatus: "PENDING_REVIEW",
            assignedOfficerName: officer.name,
            feeAmount: "0.00",
            feePaid: "0.00",
            paymentStatus: "PENDING",
            securityClearance: "PENDING",
            registeredBy: "Self-Application (Portal)",
        })

        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/vendors`)
        revalidatePath(`/programmes/${data.programmeId}/vendors`)
        return { success: true, id, applicationCode, assignedOfficerName: officer.name }
    } catch (error: any) {
        console.error("Submit vendor application error:", error)
        return { success: false, error: error.message || "Failed to submit space application" }
    }
}

export async function reviewVendorApplication(
    vendorId: string,
    data: {
        decision: "APPROVE" | "REJECT"
        feeAmount?: string | number
        rejectionReason?: string
        reviewNotes?: string
        assignedOfficerName?: string
        stallNumber?: string
    }
) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        await ensureVendorWorkflowColumns()
        const [existing] = await db.select().from(programmeVendors).where(eq(programmeVendors.id, vendorId)).limit(1)
        if (!existing) return { success: false, error: "Vendor application not found" }

        const officerName = data.assignedOfficerName?.trim() || session.user.name || existing.assignedOfficerName || "Assigned Business Officer"

        if (data.decision === "REJECT") {
            if (!data.rejectionReason?.trim()) {
                return { success: false, error: "Please provide a clear reason for disapproving this application." }
            }

            await db.update(programmeVendors).set({
                applicationStatus: "REJECTED",
                securityClearance: "REJECTED",
                rejectionReason: data.rejectionReason.trim(),
                reviewNotes: data.reviewNotes?.trim() || null,
                reviewedBy: officerName,
                assignedOfficerName: officerName,
                reviewedAt: new Date(),
            }).where(eq(programmeVendors.id, vendorId))

            revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/vendors`)
            revalidatePath(`/programmes/${existing.programmeId}/vendors`)
            return { success: true, applicationStatus: "REJECTED" }
        }

        // APPROVE: generate allocation code immediately upon approval
        const feeNum = Math.max(0, Number(data.feeAmount ?? existing.feeAmount ?? 0) || 0)
        const allocationCode = existing.allocationCode || generateShortCode("ALLOC")
        const isFree = feeNum <= 0

        await db.update(programmeVendors).set({
            applicationStatus: isFree ? "PAID_AWAITING_ALLOCATION" : "APPROVED_AWAITING_PAYMENT",
            securityClearance: "APPROVED",
            allocationCode,
            feeAmount: feeNum.toFixed(2),
            paymentStatus: isFree ? "WAIVED" : existing.paymentStatus === "PAID" ? "PAID" : "PENDING",
            paidAt: isFree ? new Date() : existing.paidAt,
            stallNumber: data.stallNumber?.trim() || existing.stallNumber || null,
            reviewNotes: data.reviewNotes?.trim() || null,
            rejectionReason: null,
            reviewedBy: officerName,
            assignedOfficerName: officerName,
            reviewedAt: new Date(),
        }).where(eq(programmeVendors.id, vendorId))

        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/vendors`)
        revalidatePath(`/programmes/${existing.programmeId}/vendors`)
        return {
            success: true,
            allocationCode,
            applicationStatus: isFree ? "PAID_AWAITING_ALLOCATION" : "APPROVED_AWAITING_PAYMENT",
        }
    } catch (error: any) {
        console.error("Review vendor application error:", error)
        return { success: false, error: error.message || "Failed to review application" }
    }
}

export async function initializeVendorPayment(vendorId: string) {
    try {
        await ensureVendorWorkflowColumns()
        const [vendor] = await db.select().from(programmeVendors).where(eq(programmeVendors.id, vendorId)).limit(1)
        if (!vendor) return { success: false, error: "Vendor application not found" }

        if (vendor.applicationStatus !== "APPROVED_AWAITING_PAYMENT") {
            return { success: false, error: "This application is not currently awaiting payment." }
        }

        if (vendor.paymentStatus === "PAID" || vendor.paymentStatus === "WAIVED") {
            return { success: false, error: "Payment has already been completed for this application." }
        }

        const feeAmount = Number(vendor.feeAmount || 0)
        if (feeAmount <= 0) {
            await db.update(programmeVendors).set({
                paymentStatus: "WAIVED",
                applicationStatus: "PAID_AWAITING_ALLOCATION",
                paidAt: new Date(),
            }).where(eq(programmeVendors.id, vendorId))

            revalidatePath(`/dashboard/admin/programmes/${vendor.programmeId}/vendors`)
            revalidatePath(`/programmes/${vendor.programmeId}/vendors`)
            return { success: true, free: true }
        }

        const [prog] = await db.select().from(programmes).where(eq(programmes.id, vendor.programmeId)).limit(1)
        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || "http://localhost:3000"
        const email = vendor.email || "vendor@tmcng.net"

        const res = await initializePayment({
            email,
            amount: feeAmount,
            callbackUrl: `${baseUrl}/programmes/${vendor.programmeId}/vendors?verify_vendor_payment=${vendorId}`,
            subaccount: (prog as any)?.paystackSubaccountCode || undefined,
            metadata: {
                type: "CAMP_VENDOR_FEE",
                vendorId: vendor.id,
                programmeId: vendor.programmeId,
                allocationCode: vendor.allocationCode,
                businessName: vendor.businessName,
            },
        })

        if (!res.success || !res.authorizationUrl) {
            return { success: false, error: res.error || "Unable to initialize Paystack payment" }
        }

        await db.update(programmeVendors).set({
            paymentReference: res.reference,
        }).where(eq(programmeVendors.id, vendorId))

        return {
            success: true,
            authorizationUrl: res.authorizationUrl,
            reference: res.reference,
        }
    } catch (error: any) {
        console.error("Initialize vendor payment error:", error)
        return { success: false, error: error.message || "Failed to start payment" }
    }
}

export async function verifyVendorPayment(vendorId: string, reference: string) {
    try {
        await ensureVendorWorkflowColumns()
        const [vendor] = await db.select().from(programmeVendors).where(eq(programmeVendors.id, vendorId)).limit(1)
        if (!vendor) return { success: false, error: "Vendor application not found" }

        if (vendor.paymentStatus === "PAID") {
            return { success: true, alreadyPaid: true, allocationCode: vendor.allocationCode }
        }

        const verifyRes = await verifyPayment(reference)
        if (!verifyRes.success || verifyRes.data?.status !== "success") {
            return { success: false, error: verifyRes.error || "Payment verification failed" }
        }

        const paidAmount = Number(verifyRes.data.amount || vendor.feeAmount || 0)
        const [prog] = await db.select({ organizationId: programmes.organizationId })
            .from(programmes)
            .where(eq(programmes.id, vendor.programmeId))
            .limit(1)

        try {
            await db.insert(payments).values({
                id: uuidv4(),
                userId: vendor.applicantUserId || null,
                organizationId: prog?.organizationId || null,
                amount: paidAmount.toFixed(2) as any,
                currency: "NGN",
                status: "SUCCESS" as any,
                paymentType: "EVENT_FEE" as any,
                paystackRef: reference,
                description: `Camp Business Space Fee: ${vendor.businessName} (${vendor.allocationCode || vendor.applicationCode || vendor.id})`,
                paidAt: new Date(),
                metadata: {
                    type: "CAMP_VENDOR_FEE",
                    vendorId: vendor.id,
                    programmeId: vendor.programmeId,
                    allocationCode: vendor.allocationCode,
                },
            } as any)
        } catch (payInsertErr) {
            console.error("Vendor payment record insert warning:", payInsertErr)
        }

        // Move application to next stage on the desk of the assigned officer
        await db.update(programmeVendors).set({
            paymentStatus: "PAID",
            feePaid: paidAmount.toFixed(2),
            paymentReference: reference,
            paidAt: new Date(),
            applicationStatus: "PAID_AWAITING_ALLOCATION",
        }).where(eq(programmeVendors.id, vendorId))

        revalidatePath(`/dashboard/admin/programmes/${vendor.programmeId}/vendors`)
        revalidatePath(`/programmes/${vendor.programmeId}/vendors`)
        return { success: true, allocationCode: vendor.allocationCode, amountPaid: paidAmount }
    } catch (error: any) {
        console.error("Verify vendor payment error:", error)
        return { success: false, error: error.message || "Failed to verify payment" }
    }
}

export async function confirmVendorManualPayment(
    vendorId: string,
    data: { feePaid?: string | number; paymentReference?: string; notes?: string }
) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        await ensureVendorWorkflowColumns()
        const [existing] = await db.select().from(programmeVendors).where(eq(programmeVendors.id, vendorId)).limit(1)
        if (!existing) return { success: false, error: "Vendor application not found" }

        const amount = Number(data.feePaid ?? existing.feeAmount ?? 0) || 0
        const allocationCode = existing.allocationCode || generateShortCode("ALLOC")

        await db.update(programmeVendors).set({
            feePaid: amount.toFixed(2),
            paymentStatus: "PAID",
            paymentReference: data.paymentReference?.trim() || `DESK-${Date.now()}`,
            paidAt: new Date(),
            allocationCode,
            applicationStatus: "PAID_AWAITING_ALLOCATION",
            reviewNotes: data.notes?.trim()
                ? `${existing.reviewNotes ? existing.reviewNotes + " | " : ""}${data.notes.trim()}`
                : existing.reviewNotes,
        }).where(eq(programmeVendors.id, vendorId))

        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/vendors`)
        revalidatePath(`/programmes/${existing.programmeId}/vendors`)
        return { success: true, allocationCode }
    } catch (error: any) {
        console.error("Confirm manual payment error:", error)
        return { success: false, error: error.message || "Failed to confirm payment" }
    }
}

export async function issueVendorLicence(
    vendorId: string,
    data: { stallNumber?: string; notes?: string }
) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        await ensureVendorWorkflowColumns()
        const [existing] = await db.select().from(programmeVendors).where(eq(programmeVendors.id, vendorId)).limit(1)
        if (!existing) return { success: false, error: "Vendor application not found" }

        if (
            existing.applicationStatus !== "PAID_AWAITING_ALLOCATION" &&
            existing.paymentStatus !== "PAID" &&
            existing.paymentStatus !== "WAIVED"
        ) {
            return { success: false, error: "Applicant must complete payment before a Seller Licence can be issued." }
        }

        const allocationCode = existing.allocationCode || generateShortCode("ALLOC")
        const licenceNumber = existing.licenceNumber || generateShortCode("TMC-LIC")
        const stallNumber = data.stallNumber?.trim() || existing.stallNumber || `STALL-${allocationCode.slice(-4)}`

        await db.update(programmeVendors).set({
            applicationStatus: "LICENSED",
            securityClearance: "APPROVED",
            allocationCode,
            licenceNumber,
            stallNumber,
            licenceIssuedAt: new Date(),
            licenceIssuedBy: session.user.name || existing.assignedOfficerName || "Assigned Business Officer",
            reviewNotes: data.notes?.trim()
                ? `${existing.reviewNotes ? existing.reviewNotes + " | " : ""}${data.notes.trim()}`
                : existing.reviewNotes,
        }).where(eq(programmeVendors.id, vendorId))

        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/vendors`)
        revalidatePath(`/programmes/${existing.programmeId}/vendors`)
        revalidatePath(`/programmes/${existing.programmeId}/vendors/licence/${vendorId}`)
        return { success: true, licenceNumber, allocationCode, stallNumber }
    } catch (error: any) {
        console.error("Issue vendor licence error:", error)
        return { success: false, error: error.message || "Failed to issue seller licence" }
    }
}

export async function createProgrammeVendor(data: {
    programmeId: string
    campZoneId?: string | null
    businessName: string
    ownerName: string
    phoneNumber: string
    whatsappNumber?: string
    email?: string
    category: string
    goodsToSell?: string
    spaceType?: string
    description?: string
    stallNumber?: string
    feeAmount?: string
    feePaid?: string
    paymentStatus?: string
    securityClearance?: string
}) {
    const session = await getServerSession()
    if (!data.programmeId || !data.businessName || !data.ownerName || !data.phoneNumber || !data.category) {
        return { success: false, error: "Please fill out all required fields" }
    }

    try {
        await ensureVendorWorkflowColumns()
        const id = uuidv4()
        const applicationCode = generateShortCode("BIZ")
        const allocationCode = generateShortCode("ALLOC")
        const isPaid = (data.paymentStatus || "PAID") === "PAID" || data.paymentStatus === "WAIVED"
        const licenceNumber = isPaid ? generateShortCode("TMC-LIC") : null
        const officerName = session?.user?.name || "Business Committee"

        await db.insert(programmeVendors).values({
            id,
            programmeId: data.programmeId,
            campZoneId: data.campZoneId || null,
            applicationCode,
            businessName: data.businessName.trim(),
            ownerName: data.ownerName.trim(),
            phoneNumber: data.phoneNumber.trim(),
            whatsappNumber: data.whatsappNumber?.trim() || data.phoneNumber.trim(),
            email: data.email?.trim() || null,
            category: data.category.toUpperCase(),
            goodsToSell: data.goodsToSell?.trim() || data.description?.trim() || null,
            spaceType: data.spaceType?.trim() || "STANDARD_STALL",
            description: data.description?.trim() || null,
            acceptedTerms: true,
            acceptedIslamicEtiquette: true,
            undertakingSignatory: data.ownerName.trim(),
            undertakingSignedAt: new Date(),
            applicationStatus: isPaid ? "LICENSED" : "APPROVED_AWAITING_PAYMENT",
            assignedOfficerName: officerName,
            reviewedBy: officerName,
            reviewedAt: new Date(),
            stallNumber: data.stallNumber?.trim() || null,
            feeAmount: data.feeAmount || data.feePaid || "0.00",
            feePaid: data.feePaid || "0.00",
            paymentStatus: data.paymentStatus || "PAID",
            paidAt: isPaid ? new Date() : null,
            allocationCode,
            licenceNumber,
            licenceIssuedAt: isPaid ? new Date() : null,
            licenceIssuedBy: isPaid ? officerName : null,
            securityClearance: data.securityClearance || "APPROVED",
            registeredBy: officerName,
        })

        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/vendors`)
        revalidatePath(`/programmes/${data.programmeId}/vendors`)
        return { success: true, id, applicationCode, allocationCode, licenceNumber }
    } catch (error: any) {
        console.error("Create vendor error:", error)
        return { success: false, error: error.message || "Failed to register vendor" }
    }
}

export async function updateProgrammeVendor(vendorId: string, data: Partial<{
    businessName: string
    ownerName: string
    phoneNumber: string
    whatsappNumber: string
    email: string
    category: string
    goodsToSell: string
    spaceType: string
    description: string
    stallNumber: string
    feeAmount: string
    feePaid: string
    paymentStatus: string
    securityClearance: string
    assignedOfficerName: string
    reviewNotes: string
}>) {
    try {
        await ensureVendorWorkflowColumns()
        const [existing] = await db.select().from(programmeVendors).where(eq(programmeVendors.id, vendorId)).limit(1)
        if (!existing) return { success: false, error: "Vendor not found" }

        const updateData: any = {}
        if (data.businessName !== undefined) updateData.businessName = data.businessName.trim()
        if (data.ownerName !== undefined) updateData.ownerName = data.ownerName.trim()
        if (data.phoneNumber !== undefined) updateData.phoneNumber = data.phoneNumber.trim()
        if (data.whatsappNumber !== undefined) updateData.whatsappNumber = data.whatsappNumber.trim()
        if (data.email !== undefined) updateData.email = data.email?.trim() || null
        if (data.category !== undefined) updateData.category = data.category.toUpperCase()
        if (data.goodsToSell !== undefined) updateData.goodsToSell = data.goodsToSell?.trim() || null
        if (data.spaceType !== undefined) updateData.spaceType = data.spaceType?.trim() || null
        if (data.description !== undefined) updateData.description = data.description?.trim() || null
        if (data.stallNumber !== undefined) updateData.stallNumber = data.stallNumber?.trim() || null
        if (data.feeAmount !== undefined) updateData.feeAmount = data.feeAmount
        if (data.feePaid !== undefined) updateData.feePaid = data.feePaid
        if (data.paymentStatus !== undefined) updateData.paymentStatus = data.paymentStatus
        if (data.securityClearance !== undefined) updateData.securityClearance = data.securityClearance
        if (data.assignedOfficerName !== undefined) updateData.assignedOfficerName = data.assignedOfficerName?.trim() || null
        if (data.reviewNotes !== undefined) updateData.reviewNotes = data.reviewNotes?.trim() || null

        await db.update(programmeVendors).set(updateData).where(eq(programmeVendors.id, vendorId))

        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/vendors`)
        revalidatePath(`/programmes/${existing.programmeId}/vendors`)
        return { success: true }
    } catch (error: any) {
        console.error("Update vendor error:", error)
        return { success: false, error: error.message || "Failed to update vendor" }
    }
}

export async function deleteProgrammeVendor(vendorId: string) {
    try {
        const [existing] = await db.select().from(programmeVendors).where(eq(programmeVendors.id, vendorId)).limit(1)
        if (!existing) return { success: false, error: "Vendor not found" }

        await db.delete(programmeVendors).where(eq(programmeVendors.id, vendorId))
        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/vendors`)
        revalidatePath(`/programmes/${existing.programmeId}/vendors`)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 7. DEPARTMENTAL KPI ASSESSMENT & ACTIVITY DOCUMENTATION
// ============================================================================

const DEFAULT_DEPARTMENTS = [
    { code: "DAWAH", name: "Dawah & Lectures Directorate", desc: "Sermons, spiritual guidance, lecture moderation, and tahajjud coordination" },
    { code: "WELFARE", name: "Welfare & Feeding Directorate", desc: "Meal preparation, dining hall management, water, and camper nourishment" },
    { code: "ACCOMMODATION", name: "Accommodation & Bedding Committee", desc: "Hostel room allocation, bedding, light, and sanitation" },
    { code: "SECURITY", name: "Security & Safety Directorate", desc: "Camp perimeter guarding, gate passes, visitor vetting, and patrols" },
    { code: "MEDICAL", name: "Medical & Health Services Team", desc: "Camp clinic, first aid, emergency treatment, and hygiene monitoring" },
    { code: "LOGISTICS", name: "Logistics, Sound & Venue Setup", desc: "Public address systems, power generators, seating, and stage arrangement" },
    { code: "MEDIA_IT", name: "Media, Broadcast & IT Directorate", desc: "Live streaming, photography, projection, and portal operations" },
    { code: "FINANCE", name: "Registration & Finance Desk", desc: "Camp registration verification, collections, and financial clearance" },
    { code: "BAZAAR", name: "Business & Commercial Stalls Committee", desc: "Camp business organization, vendor space applications, licensing, and commercial regulation" },
    { code: "DISCIPLINE", name: "Discipline & Camp Marshals", desc: "Punctuality, dress code adherence, order, and silence during lights-out" },
]

export async function ensureDefaultProgrammeDepartments(programmeId: string, campZoneId?: string | null) {
    try {
        const whereClause = campZoneId
            ? and(eq(programmeDepartments.programmeId, programmeId), eq(programmeDepartments.campZoneId, campZoneId))
            : and(eq(programmeDepartments.programmeId, programmeId), isNull(programmeDepartments.campZoneId))

        const existing = await db.select({ id: programmeDepartments.id })
            .from(programmeDepartments)
            .where(whereClause)

        if (existing.length === 0) {
            for (let i = 0; i < DEFAULT_DEPARTMENTS.length; i++) {
                const dept = DEFAULT_DEPARTMENTS[i]
                await db.insert(programmeDepartments).values({
                    id: uuidv4(),
                    programmeId,
                    campZoneId: campZoneId || null,
                    name: dept.name,
                    code: dept.code,
                    description: dept.desc,
                    displayOrder: i + 1,
                    status: "ACTIVE",
                })
            }
        }
        return { success: true }
    } catch (error: any) {
        console.error("Error seeding default departments:", error)
        return { success: false, error: error.message }
    }
}

export async function getProgrammeDepartments(programmeId: string, campZoneId?: string | null) {
    try {
        await ensureDefaultProgrammeDepartments(programmeId, campZoneId)
        const whereClause = campZoneId
            ? and(eq(programmeDepartments.programmeId, programmeId), eq(programmeDepartments.campZoneId, campZoneId))
            : eq(programmeDepartments.programmeId, programmeId)

        const depts = await db.select()
            .from(programmeDepartments)
            .where(whereClause)
            .orderBy(asc(programmeDepartments.displayOrder), asc(programmeDepartments.name))

        return { success: true, data: depts }
    } catch (error: any) {
        console.error("Error fetching departments:", error)
        return { success: false, error: error.message, data: [] }
    }
}

export async function createProgrammeDepartment(data: {
    programmeId: string
    campZoneId?: string | null
    name: string
    code: string
    description?: string
    leadOfficerName?: string
    leadOfficerPhone?: string
    leadOfficerEmail?: string
    kpiCriteria?: DepartmentKpiCriterion[]
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }
    const perm = await checkZoneWritePermission(data.programmeId, data.campZoneId)
    if (!perm.allowed) return { success: false, error: perm.error || "Forbidden" }

    try {
        const id = uuidv4()
        const normalizedKpis = data.kpiCriteria && data.kpiCriteria.length > 0
            ? normalizeKpiCriteria(data.kpiCriteria)
            : null

        await db.insert(programmeDepartments).values({
            id,
            programmeId: data.programmeId,
            campZoneId: data.campZoneId || null,
            name: data.name.trim(),
            code: data.code.toUpperCase().replace(/\s+/g, '_'),
            description: data.description?.trim() || null,
            leadOfficerName: data.leadOfficerName?.trim() || null,
            leadOfficerPhone: data.leadOfficerPhone?.trim() || null,
            leadOfficerEmail: data.leadOfficerEmail?.trim() || null,
            kpiCriteria: normalizedKpis,
            status: "ACTIVE",
        })

        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/departments`)
        revalidatePath(`/programmes/${data.programmeId}/departments/assess`)
        return { success: true, id }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function updateProgrammeDepartment(
    departmentId: string,
    programmeId: string,
    data: {
        name: string
        code: string
        description?: string
        leadOfficerName?: string
        leadOfficerPhone?: string
        leadOfficerEmail?: string
        kpiCriteria?: DepartmentKpiCriterion[]
        status?: string
    }
) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const normalizedKpis = data.kpiCriteria && data.kpiCriteria.length > 0
            ? normalizeKpiCriteria(data.kpiCriteria)
            : null

        await db.update(programmeDepartments).set({
            name: data.name.trim(),
            code: data.code.toUpperCase().replace(/\s+/g, '_'),
            description: data.description?.trim() || null,
            leadOfficerName: data.leadOfficerName?.trim() || null,
            leadOfficerPhone: data.leadOfficerPhone?.trim() || null,
            leadOfficerEmail: data.leadOfficerEmail?.trim() || null,
            kpiCriteria: normalizedKpis,
            status: data.status || "ACTIVE",
        }).where(and(
            eq(programmeDepartments.id, departmentId),
            eq(programmeDepartments.programmeId, programmeId)
        ))

        revalidatePath(`/dashboard/admin/programmes/${programmeId}/departments`)
        revalidatePath(`/programmes/${programmeId}/departments/assess`)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to update department" }
    }
}

export async function deleteProgrammeDepartment(departmentId: string, programmeId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        await db.delete(programmeDepartments).where(and(
            eq(programmeDepartments.id, departmentId),
            eq(programmeDepartments.programmeId, programmeId)
        ))

        revalidatePath(`/dashboard/admin/programmes/${programmeId}/departments`)
        revalidatePath(`/programmes/${programmeId}/departments/assess`)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to delete department" }
    }
}

export async function submitDepartmentAssessment(data: {
    programmeId: string
    campZoneId?: string | null
    departmentId: string
    registrationId?: string
    evaluatorName?: string
    overallRating?: number
    efficiencyRating?: number
    serviceRating?: number
    conductRating?: number
    impactRating?: number
    kpiScores?: Record<string, number>
    commendation?: string
    areasOfImprovement?: string
}) {
    const session = await getServerSession()
    const scoreValues = data.kpiScores ? Object.values(data.kpiScores).filter(v => typeof v === "number" && v >= 1 && v <= 5) : []
    const computedOverall = data.overallRating
        ? Math.min(5, Math.max(1, Math.round(data.overallRating)))
        : scoreValues.length > 0
            ? Math.min(5, Math.max(1, Math.round(scoreValues.reduce((a, b) => a + b, 0) / scoreValues.length)))
            : 0

    if (!data.programmeId || !data.departmentId || !computedOverall) {
        return { success: false, error: "Please provide a valid rating" }
    }

    try {
        const id = uuidv4()
        const cleanedKpiScores: Record<string, number> | null = data.kpiScores
            ? Object.fromEntries(
                Object.entries(data.kpiScores).map(([k, v]) => [k, Math.min(5, Math.max(1, Math.round(Number(v) || 1)))])
            )
            : null

        await db.insert(programmeDepartmentAssessments).values({
            id,
            programmeId: data.programmeId,
            campZoneId: data.campZoneId || null,
            departmentId: data.departmentId,
            registrationId: data.registrationId || null,
            userId: session?.user?.id || null,
            evaluatorName: data.evaluatorName?.trim() || session?.user?.name || "Anonymous Delegate",
            overallRating: computedOverall,
            efficiencyRating: data.efficiencyRating ? Math.min(5, Math.max(1, data.efficiencyRating)) : (cleanedKpiScores?.efficiency ?? null),
            serviceRating: data.serviceRating ? Math.min(5, Math.max(1, data.serviceRating)) : (cleanedKpiScores?.service ?? null),
            conductRating: data.conductRating ? Math.min(5, Math.max(1, data.conductRating)) : (cleanedKpiScores?.conduct ?? null),
            impactRating: data.impactRating ? Math.min(5, Math.max(1, data.impactRating)) : (cleanedKpiScores?.impact ?? null),
            kpiScores: cleanedKpiScores,
            commendation: data.commendation?.trim() || null,
            areasOfImprovement: data.areasOfImprovement?.trim() || null,
        })

        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/departments`)
        revalidatePath(`/programmes/${data.programmeId}/departments/assess`)
        return { success: true, id }
    } catch (error: any) {
        console.error("Submit department assessment error:", error)
        return { success: false, error: error.message || "Failed to submit assessment" }
    }
}

export async function getProgrammeDepartmentKPIOverview(programmeId: string, campZoneId?: string | null) {
    try {
        await ensureDefaultProgrammeDepartments(programmeId, campZoneId)
        const deptWhere = campZoneId
            ? and(eq(programmeDepartments.programmeId, programmeId), eq(programmeDepartments.campZoneId, campZoneId))
            : eq(programmeDepartments.programmeId, programmeId)

        const depts = await db.select()
            .from(programmeDepartments)
            .where(deptWhere)
            .orderBy(asc(programmeDepartments.displayOrder))

        const allAssessments = await db.select()
            .from(programmeDepartmentAssessments)
            .where(eq(programmeDepartmentAssessments.programmeId, programmeId))

        const allReviews = await db.select()
            .from(programmeDepartmentReviews)
            .where(eq(programmeDepartmentReviews.programmeId, programmeId))

        const allLogs = await db.select({
            id: programmeDepartmentActivityLogs.id,
            departmentId: programmeDepartmentActivityLogs.departmentId,
        }).from(programmeDepartmentActivityLogs).where(eq(programmeDepartmentActivityLogs.programmeId, programmeId))

        const results = depts.map(dept => {
            const assessments = allAssessments.filter(a => a.departmentId === dept.id)
            const count = assessments.length
            const criteria = normalizeKpiCriteria(dept.kpiCriteria)

            const avgOverall = count > 0
                ? (assessments.reduce((sum, a) => sum + a.overallRating, 0) / count).toFixed(2)
                : "0.00"
            const avgEfficiency = count > 0
                ? (assessments.reduce((sum, a) => sum + (a.efficiencyRating || a.overallRating), 0) / count).toFixed(2)
                : "0.00"
            const avgService = count > 0
                ? (assessments.reduce((sum, a) => sum + (a.serviceRating || a.overallRating), 0) / count).toFixed(2)
                : "0.00"
            const avgConduct = count > 0
                ? (assessments.reduce((sum, a) => sum + (a.conductRating || a.overallRating), 0) / count).toFixed(2)
                : "0.00"

            const kpiAverages = criteria.map((crit) => {
                const values: number[] = []
                for (const a of assessments) {
                    const scores = (a.kpiScores && typeof a.kpiScores === "object") ? (a.kpiScores as Record<string, number>) : null
                    if (scores && typeof scores[crit.key] === "number") {
                        values.push(scores[crit.key])
                    } else if (crit.key === "efficiency" && a.efficiencyRating) {
                        values.push(a.efficiencyRating)
                    } else if (crit.key === "service" && a.serviceRating) {
                        values.push(a.serviceRating)
                    } else if (crit.key === "conduct" && a.conductRating) {
                        values.push(a.conductRating)
                    } else if (crit.key === "impact") {
                        values.push(a.impactRating || a.overallRating)
                    }
                }
                const avg = values.length > 0
                    ? parseFloat((values.reduce((s, v) => s + v, 0) / values.length).toFixed(2))
                    : 0
                return {
                    key: crit.key,
                    label: crit.label,
                    description: crit.description || "",
                    avg,
                    count: values.length,
                }
            })

            const review = allReviews.find(r => r.departmentId === dept.id) || null
            const logCount = allLogs.filter(l => l.departmentId === dept.id).length

            return {
                department: dept,
                kpiCriteria: criteria,
                kpiAverages,
                assessmentCount: count,
                avgOverall: parseFloat(avgOverall),
                avgEfficiency: parseFloat(avgEfficiency),
                avgService: parseFloat(avgService),
                avgConduct: parseFloat(avgConduct),
                review,
                activityLogCount: logCount,
            }
        })

        return { success: true, data: results }
    } catch (error: any) {
        console.error("Error computing departmental KPI overview:", error)
        return { success: false, error: error.message, data: [] }
    }
}

export async function saveDepartmentReview(data: {
    programmeId: string
    departmentId: string
    reviewingCommitteeName: string
    committeeScore: number
    finalWeightedScore?: number
    performanceTier: string
    strengths?: string
    weaknesses?: string
    actionableRecommendations?: string
    status: string
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const [existing] = await db.select()
            .from(programmeDepartmentReviews)
            .where(and(
                eq(programmeDepartmentReviews.programmeId, data.programmeId),
                eq(programmeDepartmentReviews.departmentId, data.departmentId)
            )).limit(1)

        // Calculate current delegate score
        const assessments = await db.select({ rating: programmeDepartmentAssessments.overallRating })
            .from(programmeDepartmentAssessments)
            .where(eq(programmeDepartmentAssessments.departmentId, data.departmentId))
        const delAvg = assessments.length > 0 
            ? assessments.reduce((acc, a) => acc + a.rating, 0) / assessments.length
            : 0

        // Delegate is on 1-5 scale, normalise to percentage: (delAvg / 5) * 100
        const delPercentage = (delAvg / 5) * 100
        const commScore = data.committeeScore || 0
        // Weighted: 40% Delegates + 60% Committee
        const finalWeighted = ((delPercentage * 0.4) + (commScore * 0.6)).toFixed(2)

        const finalizedAt = data.status === "FINALIZED" ? new Date() : null

        if (existing) {
            await db.update(programmeDepartmentReviews).set({
                reviewingCommitteeName: data.reviewingCommitteeName.trim(),
                reviewerUserId: session.user.id,
                delegateAverageScore: delAvg.toFixed(2),
                committeeScore: commScore.toFixed(2),
                finalWeightedScore: finalWeighted,
                performanceTier: data.performanceTier,
                strengths: data.strengths?.trim() || null,
                weaknesses: data.weaknesses?.trim() || null,
                actionableRecommendations: data.actionableRecommendations?.trim() || null,
                status: data.status,
                finalizedAt: finalizedAt || existing.finalizedAt,
            }).where(eq(programmeDepartmentReviews.id, existing.id))
        } else {
            const id = uuidv4()
            await db.insert(programmeDepartmentReviews).values({
                id,
                programmeId: data.programmeId,
                departmentId: data.departmentId,
                reviewingCommitteeName: data.reviewingCommitteeName.trim(),
                reviewerUserId: session.user.id,
                delegateAverageScore: delAvg.toFixed(2),
                committeeScore: commScore.toFixed(2),
                finalWeightedScore: finalWeighted,
                performanceTier: data.performanceTier,
                strengths: data.strengths?.trim() || null,
                weaknesses: data.weaknesses?.trim() || null,
                actionableRecommendations: data.actionableRecommendations?.trim() || null,
                status: data.status,
                finalizedAt,
            })
        }

        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/departments`)
        return { success: true }
    } catch (error: any) {
        console.error("Save department review error:", error)
        return { success: false, error: error.message || "Failed to save review" }
    }
}

export async function getDepartmentActivityLogs(programmeId: string, departmentId?: string) {
    try {
        let query = db.select({
            id: programmeDepartmentActivityLogs.id,
            programmeId: programmeDepartmentActivityLogs.programmeId,
            departmentId: programmeDepartmentActivityLogs.departmentId,
            departmentName: programmeDepartments.name,
            departmentCode: programmeDepartments.code,
            activityDate: programmeDepartmentActivityLogs.activityDate,
            title: programmeDepartmentActivityLogs.title,
            activityType: programmeDepartmentActivityLogs.activityType,
            officerInCharge: programmeDepartmentActivityLogs.officerInCharge,
            summary: programmeDepartmentActivityLogs.summary,
            actionItems: programmeDepartmentActivityLogs.actionItems,
            challengesEncountered: programmeDepartmentActivityLogs.challengesEncountered,
            attachmentsUrl: programmeDepartmentActivityLogs.attachmentsUrl,
            createdAt: programmeDepartmentActivityLogs.createdAt,
        }).from(programmeDepartmentActivityLogs)
        .leftJoin(programmeDepartments, eq(programmeDepartmentActivityLogs.departmentId, programmeDepartments.id))
        .where(
            departmentId 
                ? and(eq(programmeDepartmentActivityLogs.programmeId, programmeId), eq(programmeDepartmentActivityLogs.departmentId, departmentId))
                : eq(programmeDepartmentActivityLogs.programmeId, programmeId)
        )
        .orderBy(desc(programmeDepartmentActivityLogs.activityDate))

        const logs = await query
        return { success: true, data: logs }
    } catch (error: any) {
        console.error("Error fetching activity logs:", error)
        return { success: false, error: error.message, data: [] }
    }
}

export async function createDepartmentActivityLog(data: {
    programmeId: string
    departmentId: string
    title: string
    activityType: string
    officerInCharge?: string
    summary: string
    actionItems?: string
    challengesEncountered?: string
    attachmentsUrl?: string
}) {
    const session = await getServerSession()
    if (!data.programmeId || !data.departmentId || !data.title || !data.summary) {
        return { success: false, error: "Please fill out all required fields" }
    }

    try {
        const id = uuidv4()
        await db.insert(programmeDepartmentActivityLogs).values({
            id,
            programmeId: data.programmeId,
            departmentId: data.departmentId,
            title: data.title.trim(),
            activityType: data.activityType || "DAILY_LOG",
            officerInCharge: data.officerInCharge?.trim() || session?.user?.name || "Duty Officer",
            summary: data.summary.trim(),
            actionItems: data.actionItems?.trim() || null,
            challengesEncountered: data.challengesEncountered?.trim() || null,
            attachmentsUrl: data.attachmentsUrl?.trim() || null,
        })

        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/departments`)
        return { success: true, id }
    } catch (error: any) {
        console.error("Create activity log error:", error)
        return { success: false, error: error.message || "Failed to save activity note" }
    }
}

// ============================================================================
// 8. INFORMATION DISSEMINATION & BROADCAST NOTICEBOARD (ITEM 7)
// ============================================================================

export async function getProgrammeAnnouncements(programmeId: string, campZoneId?: string | null) {
    try {
        const whereClause = campZoneId
            ? and(
                eq(programmeAnnouncements.programmeId, programmeId),
                or(eq(programmeAnnouncements.campZoneId, campZoneId), isNull(programmeAnnouncements.campZoneId))
            )
            : eq(programmeAnnouncements.programmeId, programmeId)

        const items = await db.select()
            .from(programmeAnnouncements)
            .where(whereClause)
            .orderBy(desc(programmeAnnouncements.isPinned), desc(programmeAnnouncements.createdAt))

        return { success: true, data: items }
    } catch (error: any) {
        console.error("Error fetching announcements:", error)
        return { success: false, error: error.message || "Failed to load announcements", data: [] }
    }
}

export async function createProgrammeAnnouncement(data: {
    programmeId: string
    campZoneId?: string | null
    title: string
    content: string
    category?: string
    priority?: string
    targetAudience?: string
    attachmentUrl?: string
    isPinned?: boolean
    alsoUpdateTicker?: boolean
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }
    const perm = await checkZoneWritePermission(data.programmeId, data.campZoneId)
    if (!perm.allowed) return { success: false, error: perm.error || "Forbidden" }

    if (!data.programmeId || !data.title.trim() || !data.content.trim()) {
        return { success: false, error: "Title and message content are required" }
    }

    try {
        const id = uuidv4()
        await db.insert(programmeAnnouncements).values({
            id,
            programmeId: data.programmeId,
            campZoneId: data.campZoneId || null,
            title: data.title.trim(),
            content: data.content.trim(),
            category: data.category || "GENERAL",
            priority: data.priority || "NORMAL",
            targetAudience: data.targetAudience || "ALL_DELEGATES",
            attachmentUrl: data.attachmentUrl?.trim() || null,
            authorName: session.user.name || "Camp Secretariat",
            isPinned: !!data.isPinned,
        })

        if (data.alsoUpdateTicker) {
            const tickerSnippet = `${data.title.trim()}: ${data.content.trim().slice(0, 180)}`
            if (data.campZoneId) {
                await db.update(programmeCampZones).set({
                    nextActionTicker: tickerSnippet,
                    updatedAt: new Date(),
                }).where(and(eq(programmeCampZones.id, data.campZoneId), eq(programmeCampZones.programmeId, data.programmeId)))
            } else {
                await db.update(programmes).set({
                    nextActionTicker: tickerSnippet,
                }).where(eq(programmes.id, data.programmeId))
            }
        }

        revalidatePath(`/programmes/${data.programmeId}/announcements`)
        revalidatePath(`/programmes/${data.programmeId}/live-camps`)
        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/announcements`)
        revalidatePath(`/programmes/${data.programmeId}/schedule`)
        revalidatePath(`/programmes/${data.programmeId}/meals`)
        return { success: true, id }
    } catch (error: any) {
        console.error("Create announcement error:", error)
        return { success: false, error: error.message || "Failed to publish announcement" }
    }
}

export async function togglePinAnnouncement(id: string, isPinned: boolean) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const [existing] = await db.select().from(programmeAnnouncements).where(eq(programmeAnnouncements.id, id)).limit(1)
        if (!existing) return { success: false, error: "Announcement not found" }

        await db.update(programmeAnnouncements).set({ isPinned }).where(eq(programmeAnnouncements.id, id))
        revalidatePath(`/programmes/${existing.programmeId}/announcements`)
        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/announcements`)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function deleteProgrammeAnnouncement(id: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const [existing] = await db.select().from(programmeAnnouncements).where(eq(programmeAnnouncements.id, id)).limit(1)
        if (!existing) return { success: false, error: "Announcement not found" }

        await db.delete(programmeAnnouncements).where(eq(programmeAnnouncements.id, id))
        revalidatePath(`/programmes/${existing.programmeId}/announcements`)
        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/announcements`)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 9. DEPARTMENTAL & ZONAL OFFICER INTERACTION CHANNELS (ITEM 9)
// ============================================================================

export async function getProgrammeChannelMessages(programmeId: string, channelKey: string, campZoneId?: string | null) {
    try {
        const whereClause = campZoneId && channelKey !== "national-command"
            ? and(
                eq(programmeChannelMessages.programmeId, programmeId),
                eq(programmeChannelMessages.channelKey, channelKey),
                eq(programmeChannelMessages.campZoneId, campZoneId)
            )
            : and(
                eq(programmeChannelMessages.programmeId, programmeId),
                eq(programmeChannelMessages.channelKey, channelKey)
            )

        const messages = await db.select()
            .from(programmeChannelMessages)
            .where(whereClause)
            .orderBy(asc(programmeChannelMessages.createdAt))

        return { success: true, data: messages }
    } catch (error: any) {
        console.error("Error fetching channel messages:", error)
        return { success: false, error: error.message || "Failed to fetch channel messages", data: [] }
    }
}

export async function postProgrammeChannelMessage(data: {
    programmeId: string
    campZoneId?: string | null
    channelType: string
    channelKey: string
    channelLabel: string
    senderName: string
    senderRole?: string
    content: string
    attachmentUrl?: string
    isPinned?: boolean
}) {
    const session = await getServerSession()
    if (!data.programmeId || !data.channelKey || !data.content.trim()) {
        return { success: false, error: "Message content is required" }
    }

    try {
        const id = uuidv4()
        const finalSenderName = data.senderName?.trim() || session?.user?.name || "Camp Officer"

        await db.insert(programmeChannelMessages).values({
            id,
            programmeId: data.programmeId,
            campZoneId: data.channelKey === "national-command" ? null : (data.campZoneId || null),
            channelType: data.channelType,
            channelKey: data.channelKey,
            channelLabel: data.channelLabel,
            senderId: session?.user?.id || null,
            senderName: finalSenderName,
            senderRole: data.senderRole?.trim() || "Officer / Member",
            content: data.content.trim(),
            attachmentUrl: data.attachmentUrl?.trim() || null,
            isPinned: !!data.isPinned,
        })

        revalidatePath(`/programmes/${data.programmeId}/channels`)
        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/channels`)
        return { success: true, id }
    } catch (error: any) {
        console.error("Post channel message error:", error)
        return { success: false, error: error.message || "Failed to post message" }
    }
}

export async function togglePinChannelMessage(id: string, isPinned: boolean) {
    try {
        const [existing] = await db.select().from(programmeChannelMessages).where(eq(programmeChannelMessages.id, id)).limit(1)
        if (!existing) return { success: false, error: "Message not found" }

        await db.update(programmeChannelMessages).set({ isPinned }).where(eq(programmeChannelMessages.id, id))
        revalidatePath(`/programmes/${existing.programmeId}/channels`)
        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/channels`)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 10. VIRTUAL PARTICIPANTS HUB (ITEM 10)
// ============================================================================

export async function getVirtualHubData(programmeId: string, campZoneId?: string | null) {
    try {
        const configWhere = campZoneId
            ? and(eq(programmeVirtualConfigs.programmeId, programmeId), eq(programmeVirtualConfigs.campZoneId, campZoneId))
            : and(eq(programmeVirtualConfigs.programmeId, programmeId), isNull(programmeVirtualConfigs.campZoneId))

        const checkinWhere = campZoneId
            ? and(eq(programmeVirtualCheckins.programmeId, programmeId), eq(programmeVirtualCheckins.campZoneId, campZoneId))
            : eq(programmeVirtualCheckins.programmeId, programmeId)

        const questionWhere = campZoneId
            ? and(eq(programmeVirtualQuestions.programmeId, programmeId), eq(programmeVirtualQuestions.campZoneId, campZoneId))
            : eq(programmeVirtualQuestions.programmeId, programmeId)

        const [prog, configRows, fallbackConfigRows, checkins, questions, materials] = await Promise.all([
            getProgrammeCampDetails(programmeId),
            db.select().from(programmeVirtualConfigs).where(configWhere).limit(1),
            campZoneId
                ? db.select().from(programmeVirtualConfigs).where(and(eq(programmeVirtualConfigs.programmeId, programmeId), isNull(programmeVirtualConfigs.campZoneId))).limit(1)
                : Promise.resolve([]),
            db.select().from(programmeVirtualCheckins).where(checkinWhere).orderBy(desc(programmeVirtualCheckins.checkedInAt)),
            db.select().from(programmeVirtualQuestions).where(questionWhere).orderBy(desc(programmeVirtualQuestions.createdAt)),
            db.select().from(programmeMaterials).where(eq(programmeMaterials.programmeId, programmeId)).orderBy(desc(programmeMaterials.createdAt)),
        ])

        return {
            success: true,
            programme: prog,
            config: configRows[0] || fallbackConfigRows[0] || null,
            checkins,
            questions,
            materials,
        }
    } catch (error: any) {
        console.error("Error fetching virtual hub data:", error)
        return {
            success: false,
            error: error.message || "Failed to load virtual hub",
            programme: null,
            config: null,
            checkins: [],
            questions: [],
            materials: [],
        }
    }
}

export async function saveVirtualConfig(data: {
    programmeId: string
    campZoneId?: string | null
    streamStatus: string
    videoStreamUrl?: string
    audioStreamUrl?: string
    zoomOrMeetUrl?: string
    currentSessionTitle?: string
    currentSpeaker?: string
    welcomeNote?: string
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }
    const perm = await checkZoneWritePermission(data.programmeId, data.campZoneId)
    if (!perm.allowed) return { success: false, error: perm.error || "Forbidden" }

    try {
        const whereClause = data.campZoneId
            ? and(eq(programmeVirtualConfigs.programmeId, data.programmeId), eq(programmeVirtualConfigs.campZoneId, data.campZoneId))
            : and(eq(programmeVirtualConfigs.programmeId, data.programmeId), isNull(programmeVirtualConfigs.campZoneId))

        const [existing] = await db.select()
            .from(programmeVirtualConfigs)
            .where(whereClause)
            .limit(1)

        if (existing) {
            await db.update(programmeVirtualConfigs).set({
                streamStatus: data.streamStatus || "LIVE",
                videoStreamUrl: data.videoStreamUrl?.trim() || null,
                audioStreamUrl: data.audioStreamUrl?.trim() || null,
                zoomOrMeetUrl: data.zoomOrMeetUrl?.trim() || null,
                currentSessionTitle: data.currentSessionTitle?.trim() || null,
                currentSpeaker: data.currentSpeaker?.trim() || null,
                welcomeNote: data.welcomeNote?.trim() || null,
            }).where(eq(programmeVirtualConfigs.id, existing.id))
        } else {
            await db.insert(programmeVirtualConfigs).values({
                id: uuidv4(),
                programmeId: data.programmeId,
                campZoneId: data.campZoneId || null,
                streamStatus: data.streamStatus || "LIVE",
                videoStreamUrl: data.videoStreamUrl?.trim() || null,
                audioStreamUrl: data.audioStreamUrl?.trim() || null,
                zoomOrMeetUrl: data.zoomOrMeetUrl?.trim() || null,
                currentSessionTitle: data.currentSessionTitle?.trim() || null,
                currentSpeaker: data.currentSpeaker?.trim() || null,
                welcomeNote: data.welcomeNote?.trim() || null,
            })
        }

        revalidatePath(`/programmes/${data.programmeId}/virtual`)
        revalidatePath(`/programmes/${data.programmeId}/live-camps`)
        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/virtual`)
        return { success: true }
    } catch (error: any) {
        console.error("Save virtual config error:", error)
        return { success: false, error: error.message || "Failed to save virtual stream config" }
    }
}

export async function submitVirtualCheckin(data: {
    programmeId: string
    campZoneId?: string | null
    registrationId?: string
    delegateName: string
    emailOrPhone?: string
    stateOrBranch?: string
    sessionTitle: string
    dayNumber?: number
}) {
    if (!data.programmeId || !data.delegateName.trim() || !data.sessionTitle.trim()) {
        return { success: false, error: "Please provide your name and session title" }
    }

    try {
        const id = uuidv4()
        await db.insert(programmeVirtualCheckins).values({
            id,
            programmeId: data.programmeId,
            campZoneId: data.campZoneId || null,
            registrationId: data.registrationId || null,
            delegateName: data.delegateName.trim(),
            emailOrPhone: data.emailOrPhone?.trim() || null,
            stateOrBranch: data.stateOrBranch?.trim() || null,
            sessionTitle: data.sessionTitle.trim(),
            dayNumber: data.dayNumber || 1,
        })

        revalidatePath(`/programmes/${data.programmeId}/virtual`)
        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/virtual`)
        return { success: true, id }
    } catch (error: any) {
        console.error("Submit virtual checkin error:", error)
        return { success: false, error: error.message || "Failed to record virtual attendance" }
    }
}

export async function submitVirtualQuestion(data: {
    programmeId: string
    campZoneId?: string | null
    sessionTitle?: string
    askerName: string
    stateOrBranch?: string
    question: string
}) {
    if (!data.programmeId || !data.askerName.trim() || !data.question.trim()) {
        return { success: false, error: "Your name and question are required" }
    }

    try {
        const id = uuidv4()
        await db.insert(programmeVirtualQuestions).values({
            id,
            programmeId: data.programmeId,
            campZoneId: data.campZoneId || null,
            sessionTitle: data.sessionTitle?.trim() || "Live Session",
            askerName: data.askerName.trim(),
            stateOrBranch: data.stateOrBranch?.trim() || null,
            question: data.question.trim(),
            status: "PENDING",
        })

        revalidatePath(`/programmes/${data.programmeId}/virtual`)
        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/virtual`)
        return { success: true, id }
    } catch (error: any) {
        console.error("Submit virtual question error:", error)
        return { success: false, error: error.message || "Failed to submit question" }
    }
}

export async function answerVirtualQuestion(id: string, status: string, answerText?: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const [existing] = await db.select().from(programmeVirtualQuestions).where(eq(programmeVirtualQuestions.id, id)).limit(1)
        if (!existing) return { success: false, error: "Question not found" }

        await db.update(programmeVirtualQuestions).set({
            status,
            answerText: answerText?.trim() || existing.answerText,
        }).where(eq(programmeVirtualQuestions.id, id))

        revalidatePath(`/programmes/${existing.programmeId}/virtual`)
        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/virtual`)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}
