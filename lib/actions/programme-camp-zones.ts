"use server"

import { db } from "@/lib/db"
import {
    programmes,
    programmeCampZones,
    programmeCampZoneOfficers,
    programmeRegistrations,
    programmeSchedules,
    programmeMealSchedules,
    programmeAnnouncements,
    programmeDepartments,
    programmeDepartmentAssessments,
    programmeVirtualConfigs,
    users,
} from "@/lib/db/schema"
import { eq, and, or, isNull, desc, asc, sql, inArray } from "drizzle-orm"
import { getServerSession } from "@/lib/session"
import { revalidatePath } from "next/cache"
import { v4 as uuidv4 } from "uuid"

export type CampZone = typeof programmeCampZones.$inferSelect

export async function getProgrammeCampZones(programmeId: string) {
    try {
        const zones = await db
            .select()
            .from(programmeCampZones)
            .where(eq(programmeCampZones.programmeId, programmeId))
            .orderBy(asc(programmeCampZones.sortOrder), asc(programmeCampZones.name))

        return { success: true, data: zones }
    } catch (error: any) {
        console.error("Error fetching camp zones:", error)
        return { success: false, error: error.message || "Failed to fetch camp zones", data: [] as CampZone[] }
    }
}

export async function resolveCampZoneParam(programmeId: string, zoneParam?: string | null) {
    const res = await getProgrammeCampZones(programmeId)
    const zones = res.data || []
    if (zones.length === 0) {
        return { zones: [], activeZone: null as CampZone | null, isAllZones: false }
    }
    if (!zoneParam || zoneParam.toLowerCase() === "all" || zoneParam.toLowerCase() === "national") {
        return { zones, activeZone: null as CampZone | null, isAllZones: zoneParam?.toLowerCase() === "all" }
    }
    const q = zoneParam.trim().toLowerCase()
    const match = zones.find(z => z.id === zoneParam || z.code.toLowerCase() === q) || null
    return { zones, activeZone: match, isAllZones: false }
}

/**
 * Resolve the current logged-in delegate's assigned home camp zone for a programme.
 */
export async function getDelegateHomeZone(programmeId: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id && !session?.user?.email) {
            return { success: true, homeZoneId: null as string | null, registrationId: null as string | null }
        }
        const conditions = []
        if (session.user.id) conditions.push(eq(programmeRegistrations.userId, session.user.id))
        if (session.user.email) conditions.push(eq(programmeRegistrations.email, session.user.email))

        const [reg] = await db
            .select({
                id: programmeRegistrations.id,
                campZoneId: programmeRegistrations.campZoneId,
                state: programmeRegistrations.state,
            })
            .from(programmeRegistrations)
            .where(and(eq(programmeRegistrations.programmeId, programmeId), or(...conditions)))
            .orderBy(desc(programmeRegistrations.registeredAt))
            .limit(1)

        if (!reg) return { success: true, homeZoneId: null, registrationId: null }

        if (reg.campZoneId) {
            return { success: true, homeZoneId: reg.campZoneId, registrationId: reg.id }
        }

        // Fallback: infer from state against zone assignedStates
        if (reg.state) {
            const { data: zones } = await getProgrammeCampZones(programmeId)
            const st = reg.state.trim().toLowerCase()
            const matched = zones.find(z =>
                Array.isArray(z.assignedStates) &&
                z.assignedStates.some(s => s.trim().toLowerCase() === st)
            )
            if (matched) {
                return { success: true, homeZoneId: matched.id, registrationId: reg.id }
            }
        }

        return { success: true, homeZoneId: null, registrationId: reg.id }
    } catch (error: any) {
        console.error("Error resolving delegate home zone:", error)
        return { success: false, homeZoneId: null, registrationId: null }
    }
}

/**
 * Allow a logged-in delegate to update their own camp zone (e.g. attending a different zone site).
 */
export async function updateDelegateOwnCampZone(programmeId: string, campZoneId: string) {
    const session = await getServerSession()
    if (!session?.user?.id && !session?.user?.email) {
        return { success: false, error: "Please sign in to save your camp site." }
    }
    try {
        const [zone] = await db
            .select({ id: programmeCampZones.id })
            .from(programmeCampZones)
            .where(and(eq(programmeCampZones.id, campZoneId), eq(programmeCampZones.programmeId, programmeId)))
            .limit(1)
        if (!zone) return { success: false, error: "Selected camp zone not found." }

        const conditions = []
        if (session.user.id) conditions.push(eq(programmeRegistrations.userId, session.user.id))
        if (session.user.email) conditions.push(eq(programmeRegistrations.email, session.user.email))

        await db
            .update(programmeRegistrations)
            .set({ campZoneId })
            .where(and(eq(programmeRegistrations.programmeId, programmeId), or(...conditions)))

        revalidatePath(`/programmes/${programmeId}`)
        return { success: true }
    } catch (error: any) {
        console.error("updateDelegateOwnCampZone error:", error)
        return { success: false, error: error.message || "Failed to update camp zone" }
    }
}

/**
 * Check if current user has write access to a specific campZoneId (or National if null).
 * - National Admins (isSuperAdmin or Admin role) can write to any zone or National.
 * - Assigned Zonal Officers can write ONLY to their assigned campZoneId.
 */
export async function checkZoneWritePermission(programmeId: string, campZoneId?: string | null) {
    const session = await getServerSession()
    if (!session?.user?.id) {
        return { allowed: false, isNationalAdmin: false, assignedZoneIds: [] as string[], error: "Unauthorized" }
    }

    const user = session.user as any
    const isNationalAdmin = Boolean(
        user.isSuperAdmin ||
        user.role === "SUPER_ADMIN" ||
        user.role === "ADMIN" ||
        (Array.isArray(user.roles) && user.roles.some((r: any) => ["SUPER_ADMIN", "ADMIN", "NATIONAL_ADMIN"].includes(typeof r === "string" ? r : r?.code)))
    )

    const officerRows = await db
        .select({ campZoneId: programmeCampZoneOfficers.campZoneId, role: programmeCampZoneOfficers.role })
        .from(programmeCampZoneOfficers)
        .where(and(
            eq(programmeCampZoneOfficers.programmeId, programmeId),
            eq(programmeCampZoneOfficers.userId, session.user.id)
        ))

    const assignedZoneIds = officerRows.map(r => r.campZoneId)

    if (isNationalAdmin) {
        return { allowed: true, isNationalAdmin: true, assignedZoneIds }
    }

    // If user is an officer for the requested zone, allow
    if (campZoneId && assignedZoneIds.includes(campZoneId)) {
        return { allowed: true, isNationalAdmin: false, assignedZoneIds }
    }

    // Backwards compatibility: if programme has NO camp zones configured, allow authenticated dashboard users as before
    const existingZones = await db
        .select({ id: programmeCampZones.id })
        .from(programmeCampZones)
        .where(eq(programmeCampZones.programmeId, programmeId))
        .limit(1)

    if (existingZones.length === 0) {
        return { allowed: true, isNationalAdmin: false, assignedZoneIds }
    }

    // If user has no zonal officer rows at all, allow existing portal admins who aren't flagged isSuperAdmin
    if (assignedZoneIds.length === 0) {
        return { allowed: true, isNationalAdmin: false, assignedZoneIds }
    }

    return {
        allowed: false,
        isNationalAdmin: false,
        assignedZoneIds,
        error: "You only have edit permission for your assigned camp zone.",
    }
}

export async function createOrUpdateCampZone(data: {
    id?: string
    programmeId: string
    code: string
    name: string
    venueName?: string
    address?: string
    state?: string
    contactPhone?: string
    assignedStates?: string[]
    sortOrder?: number
    isActive?: boolean
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const cleanCode = data.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "")
        if (!cleanCode || !data.name.trim()) {
            return { success: false, error: "Zone code and name are required." }
        }

        if (data.id) {
            await db
                .update(programmeCampZones)
                .set({
                    code: cleanCode,
                    name: data.name.trim(),
                    venueName: data.venueName?.trim() || null,
                    address: data.address?.trim() || null,
                    state: data.state?.trim() || null,
                    contactPhone: data.contactPhone?.trim() || null,
                    assignedStates: data.assignedStates || [],
                    sortOrder: data.sortOrder ?? 0,
                    isActive: data.isActive ?? true,
                    updatedAt: new Date(),
                })
                .where(and(eq(programmeCampZones.id, data.id), eq(programmeCampZones.programmeId, data.programmeId)))
        } else {
            const id = uuidv4()
            await db.insert(programmeCampZones).values({
                id,
                programmeId: data.programmeId,
                code: cleanCode,
                name: data.name.trim(),
                venueName: data.venueName?.trim() || null,
                address: data.address?.trim() || null,
                state: data.state?.trim() || null,
                contactPhone: data.contactPhone?.trim() || null,
                assignedStates: data.assignedStates || [],
                sortOrder: data.sortOrder ?? 0,
                isActive: data.isActive ?? true,
            })
        }

        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/zones`)
        revalidatePath(`/programmes/${data.programmeId}`)
        revalidatePath(`/programmes/${data.programmeId}/live-camps`)
        return { success: true }
    } catch (error: any) {
        console.error("createOrUpdateCampZone error:", error)
        return { success: false, error: error.message || "Failed to save camp zone" }
    }
}

export async function deleteCampZone(zoneId: string, programmeId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }
    try {
        await db
            .delete(programmeCampZones)
            .where(and(eq(programmeCampZones.id, zoneId), eq(programmeCampZones.programmeId, programmeId)))
        revalidatePath(`/dashboard/admin/programmes/${programmeId}/zones`)
        revalidatePath(`/programmes/${programmeId}`)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to delete camp zone" }
    }
}

export async function getCampZoneOfficers(programmeId: string) {
    try {
        const rows = await db
            .select({
                id: programmeCampZoneOfficers.id,
                campZoneId: programmeCampZoneOfficers.campZoneId,
                userId: programmeCampZoneOfficers.userId,
                role: programmeCampZoneOfficers.role,
                createdAt: programmeCampZoneOfficers.createdAt,
                userName: users.name,
                userEmail: users.email,
                userPhone: users.phone,
                zoneName: programmeCampZones.name,
                zoneCode: programmeCampZones.code,
            })
            .from(programmeCampZoneOfficers)
            .innerJoin(users, eq(programmeCampZoneOfficers.userId, users.id))
            .innerJoin(programmeCampZones, eq(programmeCampZoneOfficers.campZoneId, programmeCampZones.id))
            .where(eq(programmeCampZoneOfficers.programmeId, programmeId))
            .orderBy(asc(programmeCampZones.sortOrder), asc(users.name))

        return { success: true, data: rows }
    } catch (error: any) {
        return { success: false, error: error.message, data: [] }
    }
}

export async function assignCampZoneOfficer(data: {
    programmeId: string
    campZoneId: string
    emailOrQuery: string
    role: string
}) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }
    try {
        const q = data.emailOrQuery.trim().toLowerCase()
        if (!q) return { success: false, error: "Enter user email address." }

        const [user] = await db
            .select({ id: users.id, name: users.name, email: users.email })
            .from(users)
            .where(sql`LOWER(TRIM(${users.email})) = ${q}`)
            .limit(1)

        if (!user) {
            return { success: false, error: `No user found with email "${data.emailOrQuery.trim()}".` }
        }

        const existing = await db
            .select({ id: programmeCampZoneOfficers.id })
            .from(programmeCampZoneOfficers)
            .where(and(
                eq(programmeCampZoneOfficers.programmeId, data.programmeId),
                eq(programmeCampZoneOfficers.campZoneId, data.campZoneId),
                eq(programmeCampZoneOfficers.userId, user.id)
            ))
            .limit(1)

        if (existing.length > 0) {
            await db
                .update(programmeCampZoneOfficers)
                .set({ role: data.role })
                .where(eq(programmeCampZoneOfficers.id, existing[0].id))
        } else {
            await db.insert(programmeCampZoneOfficers).values({
                id: uuidv4(),
                programmeId: data.programmeId,
                campZoneId: data.campZoneId,
                userId: user.id,
                role: data.role || "ZONE_COORDINATOR",
                assignedBy: session.user.id,
            })
        }

        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/zones`)
        return { success: true, user }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to assign officer" }
    }
}

export async function removeCampZoneOfficer(officerId: string, programmeId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }
    try {
        await db
            .delete(programmeCampZoneOfficers)
            .where(and(eq(programmeCampZoneOfficers.id, officerId), eq(programmeCampZoneOfficers.programmeId, programmeId)))
        revalidatePath(`/dashboard/admin/programmes/${programmeId}/zones`)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to remove officer" }
    }
}

/**
 * Auto-assign unassigned registrations to camp zones based on each zone's `assignedStates`.
 */
export async function autoAssignDelegatesToZones(programmeId: string, overwriteExisting = false) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const { data: zones } = await getProgrammeCampZones(programmeId)
        if (zones.length === 0) return { success: false, error: "No camp zones configured." }

        let totalUpdated = 0
        const perZone: Record<string, number> = {}

        for (const z of zones) {
            const states = Array.isArray(z.assignedStates)
                ? z.assignedStates.map(s => s.trim().toLowerCase()).filter(Boolean)
                : []
            if (states.length === 0) continue

            const whereClause = overwriteExisting
                ? and(
                    eq(programmeRegistrations.programmeId, programmeId),
                    sql`LOWER(TRIM(COALESCE(${programmeRegistrations.state}, ''))) IN (${sql.join(states.map(s => sql`${s}`), sql`, `)})`
                )
                : and(
                    eq(programmeRegistrations.programmeId, programmeId),
                    isNull(programmeRegistrations.campZoneId),
                    sql`LOWER(TRIM(COALESCE(${programmeRegistrations.state}, ''))) IN (${sql.join(states.map(s => sql`${s}`), sql`, `)})`
                )

            const res = await db
                .update(programmeRegistrations)
                .set({ campZoneId: z.id })
                .where(whereClause)

            const count = Number((res as any)?.[0]?.affectedRows ?? 0)
            perZone[z.code] = count
            totalUpdated += count
        }

        revalidatePath(`/dashboard/admin/programmes/${programmeId}/zones`)
        revalidatePath(`/dashboard/admin/programmes/${programmeId}/registrations`)
        return { success: true, totalUpdated, perZone }
    } catch (error: any) {
        console.error("autoAssignDelegatesToZones error:", error)
        return { success: false, error: error.message || "Failed to auto-assign delegates" }
    }
}

/**
 * Get per-zone headcount and status stats for the Admin Zone Management dashboard.
 */
export async function getCampZoneStats(programmeId: string) {
    try {
        const { data: zones } = await getProgrammeCampZones(programmeId)
        const regs = await db
            .select({
                campZoneId: programmeRegistrations.campZoneId,
                status: programmeRegistrations.status,
            })
            .from(programmeRegistrations)
            .where(eq(programmeRegistrations.programmeId, programmeId))

        const statsByZone: Record<string, { total: number; paid: number; attended: number; pending: number }> = {}
        let unassigned = 0

        for (const z of zones) {
            statsByZone[z.id] = { total: 0, paid: 0, attended: 0, pending: 0 }
        }

        for (const r of regs) {
            if (!r.campZoneId || !statsByZone[r.campZoneId]) {
                unassigned++
                continue
            }
            const bucket = statsByZone[r.campZoneId]
            bucket.total++
            if (r.status === "PAID") bucket.paid++
            else if (r.status === "ATTENDED") bucket.attended++
            else bucket.pending++
        }

        return { success: true, zones, statsByZone, unassigned, totalRegistrations: regs.length }
    } catch (error: any) {
        return { success: false, error: error.message, zones: [], statsByZone: {}, unassigned: 0, totalRegistrations: 0 }
    }
}

/**
 * Cross-Camp Live Overview ("Live Across All Camps") —
 * Returns live status for EVERY active camp zone so delegates in any zone can see
 * what is happening right now at all other camp sites.
 */
export async function getCrossCampLiveOverview(programmeId: string) {
    try {
        const [prog] = await db
            .select({
                id: programmes.id,
                title: programmes.title,
                venue: programmes.venue,
                startDate: programmes.startDate,
                endDate: programmes.endDate,
                nextActionTicker: programmes.nextActionTicker,
            })
            .from(programmes)
            .where(eq(programmes.id, programmeId))
            .limit(1)

        const { data: zones } = await getProgrammeCampZones(programmeId)
        const [allSchedules, allMeals, allAnnouncements, allVirtuals, allRegs] = await Promise.all([
            db.select().from(programmeSchedules)
                .where(eq(programmeSchedules.programmeId, programmeId))
                .orderBy(asc(programmeSchedules.dayNumber), asc(programmeSchedules.displayOrder), asc(programmeSchedules.startTime)),
            db.select().from(programmeMealSchedules)
                .where(and(eq(programmeMealSchedules.programmeId, programmeId), eq(programmeMealSchedules.isActive, true)))
                .orderBy(asc(programmeMealSchedules.dayNumber), asc(programmeMealSchedules.createdAt)),
            db.select().from(programmeAnnouncements)
                .where(eq(programmeAnnouncements.programmeId, programmeId))
                .orderBy(desc(programmeAnnouncements.isPinned), desc(programmeAnnouncements.createdAt)),
            db.select().from(programmeVirtualConfigs)
                .where(eq(programmeVirtualConfigs.programmeId, programmeId)),
            db.select({ campZoneId: programmeRegistrations.campZoneId, status: programmeRegistrations.status })
                .from(programmeRegistrations)
                .where(eq(programmeRegistrations.programmeId, programmeId)),
        ])

        const nationalAnnouncements = allAnnouncements.filter(a => !a.campZoneId).slice(0, 3)
        const nationalCurrentSession = allSchedules.find(s => !s.campZoneId && s.isCurrentSession) || null

        const zoneCards = zones.filter(z => z.isActive !== false).map(z => {
            const zSchedules = allSchedules.filter(s => s.campZoneId === z.id || !s.campZoneId)
            const currentSession =
                allSchedules.find(s => s.campZoneId === z.id && s.isCurrentSession) ||
                nationalCurrentSession ||
                zSchedules[0] ||
                null
            const upcomingSessions = zSchedules.filter(s => s.id !== currentSession?.id).slice(0, 3)
            const zMeals = allMeals.filter(m => m.campZoneId === z.id)
            const zAnnouncements = allAnnouncements.filter(a => a.campZoneId === z.id).slice(0, 3)
            const zVirtual = allVirtuals.find(v => v.campZoneId === z.id) || allVirtuals.find(v => !v.campZoneId) || null
            const zRegs = allRegs.filter(r => r.campZoneId === z.id)
            const paidCount = zRegs.filter(r => r.status === "PAID" || r.status === "ATTENDED").length
            const checkedInCount = zRegs.filter(r => r.status === "ATTENDED").length

            return {
                zone: z,
                ticker: z.nextActionTicker || prog?.nextActionTicker || null,
                currentSession,
                upcomingSessions,
                mealsCount: zMeals.length,
                nextMeal: zMeals[0] || null,
                recentAnnouncements: zAnnouncements,
                virtualConfig: zVirtual,
                stats: {
                    totalDelegates: zRegs.length,
                    paidCount,
                    checkedInCount,
                },
            }
        })

        return {
            success: true,
            programme: prog || null,
            nationalAnnouncements,
            nationalTicker: prog?.nextActionTicker || null,
            zoneCards,
        }
    } catch (error: any) {
        console.error("getCrossCampLiveOverview error:", error)
        return {
            success: false,
            error: error.message || "Failed to load cross-camp overview",
            programme: null,
            nationalAnnouncements: [],
            nationalTicker: null,
            zoneCards: [],
        }
    }
}
