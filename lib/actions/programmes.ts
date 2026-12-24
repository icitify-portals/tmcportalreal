"use server"

import { db } from "@/lib/db"
import {
    programmes, programmeRegistrations, programmeReports, programmeMaterials,
    programmeStatusEnum, registrationStatusEnum, programmeEarlyBirdTiers,
    programmeCampZones,
    bulkRegistrationGroups, programmeSponsorshipPools,
    users, organizations, offices, officials, notifications,
    financeBudgets, financeBudgetItems, meetings, financeTransactions, payments,
    roles, userRoles
} from "@/lib/db/schema"
import { v4 as uuidv4 } from "uuid"
import { getYearPlannerSettings } from "@/lib/actions/settings"
import { eq, desc, and, or, aliasedTable, inArray, sql, asc, like, ne, isNull } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { getServerSession } from "@/lib/session"
import { members } from "@/lib/db/schema"
import { initializePayment, verifyPayment } from "@/lib/payments"
import { createPaystackSubaccount } from "@/lib/payments"
import { sendEmail, emailTemplates } from "@/lib/email"
import { resolveEntitlement, getCorporateTiers, flattenPricingTiers, isCorporateLabel } from "@/lib/programme-tiers"
import crypto from "crypto"
import { RRule, rrulestr } from "rrule"
import { getEffectiveAmount, isEarlyBirdActive, getActiveEarlyBird, resolvePayableTotal } from "@/lib/pricing"
import { validateEarlyBirdTiers, getEarlyBirdTiersForProgrammes, getEarlyBirdTiers } from "@/lib/actions/programme-early-bird"

export async function generateSecurityHash(registrationId: string, email: string) {
    const secret = process.env.SLIP_SECRET || "tmc-secure-slip-2026"
    return crypto.createHmac("sha256", secret)
        .update(`${registrationId}-${email}`)
        .digest("hex")
        .substring(0, 8)
        .toUpperCase()
}

export async function recordAttendance(registrationId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Authentication required to record attendance" }

    try {
        const [reg] = await db.select({
            registration: programmeRegistrations,
            programme: programmes
        })
        .from(programmeRegistrations)
        .innerJoin(programmes, eq(programmeRegistrations.programmeId, programmes.id))
        .where(eq(programmeRegistrations.id, registrationId))
        .limit(1)

        if (!reg) return { success: false, error: "Registration not found" }

        // Time check: Must be within 3 hours of start date (and before end date if exists)
        const now = new Date()
        const startTime = new Date(reg.programme.startDate)
        const windowHours = reg.programme.attendanceWindow ?? 3
        const allowedStartTime = new Date(startTime.getTime() - (windowHours * 60 * 60 * 1000))
        
        // If programme has an end date, we allow scanning until then. If not, we allow for the day.
        const endTime = reg.programme.endDate ? new Date(reg.programme.endDate) : new Date(startTime.getTime() + (24 * 60 * 60 * 1000))

        if (now < allowedStartTime) {
            return { 
                success: false, 
                error: `Attendance starts ${windowHours} hours before the programme (Starts at ${startTime.toLocaleTimeString()})` 
            }
        }
        
        if (now > endTime) {
             return { success: false, error: "This programme has already concluded." }
        }

        // Must be PAID to check in
        if (reg.registration.status === 'PENDING_PAYMENT') {
            return { success: false, error: "Payment is required before check-in" }
        }

        if (!reg.registration.checkInTime) {
            // First time scanning -> Check In
            await db.update(programmeRegistrations).set({
                checkInTime: now,
                checkInBy: session.user.id,
                status: 'ATTENDED'
            }).where(eq(programmeRegistrations.id, registrationId))

            revalidatePath(`/programmes/verify/${registrationId}`)
            return { success: true, type: 'CHECK_IN', time: now }
        } else {
            // Second time scanning -> Check Out
            await db.update(programmeRegistrations).set({
                checkOutTime: now,
                checkOutBy: session.user.id
            }).where(eq(programmeRegistrations.id, registrationId))

            revalidatePath(`/programmes/verify/${registrationId}`)
            return { success: true, type: 'CHECK_OUT', time: now }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

import { verifyAttendanceToken, generateAttendanceToken } from "@/lib/attendance-token"

export async function resetAttendance(registrationId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Authentication required" }

    try {
        await db.update(programmeRegistrations).set({
            checkInTime: null,
            checkOutTime: null,
            checkInBy: null,
            checkOutBy: null,
            status: 'PAID' // Revert to paid status
        }).where(eq(programmeRegistrations.id, registrationId))

        revalidatePath(`/dashboard/admin/programmes`)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function selfRecordAttendance(programmeId: string, token: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Please log in to record your attendance" }

    try {
        // 1. Fetch Programme to check for static token
        let [programme] = await db.select().from(programmes).where(eq(programmes.id, programmeId)).limit(1)
        if (!programme && programmeId) {
            const rawSlug = decodeURIComponent(programmeId).trim()
            const searchPattern = `%${rawSlug.toLowerCase()}%`
            const results = await db.select().from(programmes).where(
                or(
                    sql`LOWER(${programmes.title}) LIKE ${searchPattern}`,
                    sql`LOWER(REPLACE(${programmes.title}, ' ', '')) LIKE ${searchPattern}`
                )
            ).orderBy(desc(programmes.startDate)).limit(1)
            if (results.length > 0) {
                programme = results[0]
                programmeId = programme.id
            }
        }
        if (!programme) return { success: false, error: "Programme not found" }

        // 2. Verify Token (Check Dynamic then Static)
        const isDynamicToken = verifyAttendanceToken(programmeId, token)
        let isTokenValid = isDynamicToken
        
        if (!isTokenValid && programme.staticAttendanceToken) {
            isTokenValid = token === programme.staticAttendanceToken
        }

        if (!isTokenValid) {
            return { success: false, error: "Invalid or expired QR code. Please scan the current code at the venue." }
        }

        // 3. Find registration (by userId or email)
        const userMatchers = [eq(programmeRegistrations.userId, session.user.id)]
        if (session.user.email) {
            userMatchers.push(sql`LOWER(TRIM(${programmeRegistrations.email})) = LOWER(TRIM(${session.user.email}))`)
        }
        const [reg] = await db.select().from(programmeRegistrations)
            .where(and(
                eq(programmeRegistrations.programmeId, programmeId),
                or(...userMatchers)
            ))
            .orderBy(desc(programmeRegistrations.registeredAt))
            .limit(1)

        if (!reg) return { success: false, error: "You are not registered for this programme." }

        // 4. Time check
        const now = new Date()
        const startTime = new Date(programme.startDate)
        const windowHours = programme.attendanceWindow ?? 3
        const allowedStartTime = new Date(startTime.getTime() - (windowHours * 60 * 60 * 1000))
        const endTime = programme.endDate ? new Date(programme.endDate) : new Date(startTime.getTime() + (24 * 60 * 60 * 1000))

        if (now < allowedStartTime) {
            return {
                success: false,
                registrationId: reg.id,
                error: `Attendance is not yet open for this programme. Check-in opens on ${startTime.toLocaleDateString()} (${windowHours}h before start).`
            }
        }
        if (now > endTime) {
            return { success: false, registrationId: reg.id, error: "Attendance for this programme has concluded." }
        }

        // 5. Must be PAID (or waived)
        if ((reg.status === 'PENDING_PAYMENT' || reg.status === 'PARTIALLY_PAID') && !reg.checkInWaiver) {
            return { success: false, registrationId: reg.id, error: "Full payment is required before check-in." }
        }

        const sourceTag = isDynamicToken ? 'SELF_KIOSK' : 'SELF_STATIC'

        // 6. Toggle Attendance
        if (!reg.checkInTime) {
            await db.update(programmeRegistrations).set({
                checkInTime: now,
                checkInBy: sourceTag,
                status: 'ATTENDED'
            }).where(eq(programmeRegistrations.id, reg.id))
            revalidatePath(`/dashboard/admin/programmes/${programmeId}/registrations`)
            return { success: true, type: 'CHECK_IN', registrationId: reg.id }
        } else if (!reg.checkOutTime) {
            await db.update(programmeRegistrations).set({
                checkOutTime: now,
                checkOutBy: sourceTag
            }).where(eq(programmeRegistrations.id, reg.id))
            revalidatePath(`/dashboard/admin/programmes/${programmeId}/registrations`)
            return { success: true, type: 'CHECK_OUT', registrationId: reg.id }
        } else {
            return { success: false, registrationId: reg.id, error: "You have already completed your attendance for this programme." }
        }

    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function getStaticAttendanceUrl(programmeId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        let [programme] = await db.select().from(programmes).where(eq(programmes.id, programmeId)).limit(1)
        if (!programme) return { success: false, error: "Programme not found" }

        let token = programme.staticAttendanceToken
        if (!token) {
            // Generate a permanent random token for this programme
            token = crypto.randomBytes(12).toString("hex").toUpperCase()
            await db.update(programmes).set({ staticAttendanceToken: token }).where(eq(programmes.id, programmeId))
        }

        const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://tmcng.net"
        const url = `${appUrl}/programmes/attendance/${programmeId}?token=${token}`

        console.log(`[DEBUG] Generated Static Attendance URL: ${url}`)
        return { success: true, url }
    } catch (error: any) {
        console.error(`[ERROR] getStaticAttendanceUrl failure: ${error.message}`, error)
        return { success: false, error: error.message }
    }
}

export async function getAttendanceTokenAction(programmeId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }
    
    const token = generateAttendanceToken(programmeId)
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://tmcng.net"
    const url = `${appUrl}/programmes/attendance/${programmeId}?token=${token}`
    
    return { success: true, token, url }
}

export async function getOffices(organizationId: string) {
    try {
        return await db.select().from(offices).where(eq(offices.organizationId, organizationId))
    } catch (error) {
        return []
    }
}

export async function getOfficials(organizationId: string) {
    try {
        const results = await db.select({
            id: officials.id,
            position: officials.position,
            name: users.name
        })
            .from(officials)
            .innerJoin(users, eq(officials.userId, users.id))
            .where(eq(officials.organizationId, organizationId))
        return results
    } catch (error) {
        return []
    }
}

// Schemas
const ProgrammeSchema = z.object({
    title: z.string().min(1, "Title is required"),
    description: z.string().min(10, "Description must be detailed"),
    venue: z.string().min(1, "Venue is required"),
    startDate: z.coerce.date(),
    endDate: z.coerce.date().optional(),
    time: z.string().optional(),
    targetAudience: z.enum(['PUBLIC', 'MEMBERS', 'BROTHERS', 'SISTERS', 'CHILDREN', 'YOUTH', 'ELDERS']).default('PUBLIC'),
    hasCertificate: z.boolean().default(false),
    paymentRequired: z.boolean().default(false),
    allowInstallments: z.boolean().optional().default(false),
    minInstallmentAmount: z.preprocess((val) => val === "" || val === undefined ? 0 : Number(String(val).replace(/,/g, '')), z.number().optional().default(0)),
    amount: z.preprocess((val) => Number(String(val).replace(/,/g, '')), z.number().nonnegative()).default(0),
    earlyBirdAmount: z.preprocess((val) => val === "" || val === undefined || val === null ? null : Number(String(val).replace(/,/g, '')), z.number().nonnegative().nullable().optional()),
    earlyBirdDeadline: z.preprocess((val) => !val ? null : new Date(val as string), z.date().nullable().optional()),
    // Phased early bird windows (each with own dates + amount). Active tier wins over the single EB above.
    earlyBirdTiers: z.array(z.object({
        label: z.string().max(100).optional().nullable(),
        startAt: z.preprocess((val) => !val ? null : new Date(val as string), z.date().nullable().optional()),
        endAt: z.preprocess((val) => !val ? null : new Date(val as string), z.date().nullable().optional()),
        amount: z.preprocess((val) => Number(String(val).replace(/,/g, '')), z.number().positive()),
    })).max(10).optional(),
    organizingOfficeId: z.string().optional().nullable(),
    organizingOfficialId: z.string().optional().nullable(),
    // New Planner Fields
    format: z.enum(['PHYSICAL', 'VIRTUAL', 'HYBRID']).default('PHYSICAL'),
    meetingUrl: z.string().optional().nullable(),
    frequency: z.enum(['ONCE', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'BI-ANNUALLY', 'ANNUALLY', 'CUSTOM']).default('ONCE'),
    rruleString: z.string().optional(),
    recurrenceType: z.enum(['BY_DATE', 'BY_DAY_OF_WEEK']).default('BY_DATE'),
    weekDay: z.number().int().min(0).max(6).nullable().optional(),
    weekOrdinal: z.number().int().refine((v) => v === -1 || (v >= 1 && v <= 5), "Must be 1-4 or -1 (last)").nullable().optional(),
    budget: z.preprocess((val) => Number(String(val).replace(/,/g, '')), z.number().nonnegative()).default(0),
    objectives: z.string().optional(),
    committee: z.string().optional(),
    attendanceWindow: z.number().default(3),
    certTemplateType: z.enum(['TMC_ONLY', 'PARTNER_ONLY', 'BOTH']).default('TMC_ONLY'),
    certTmcSignature: z.string().optional(),
    certTmcSignatory: z.string().optional(),
    certPartnerName: z.string().optional(),
    certPartnerLogo: z.string().optional(),
    certPartnerSignature: z.string().optional(),
    certPartnerSignatory: z.string().optional(),
    isRecurringAdmin: z.boolean().default(false),
    flyerUrl: z.string().optional().nullable(),
    pricingTiers: z.any().optional(),
    progBankName: z.string().optional().nullable(),
    progBankCode: z.string().optional().nullable(),
    progBankAccountNumber: z.string().optional().nullable(),
    progBankAccountName: z.string().optional().nullable(),
})

const ReportSchema = z.object({
    summary: z.string().min(10),
    challenges: z.string().optional(),
    comments: z.string().optional(),
    attendeesMale: z.number().int().nonnegative().default(0),
    attendeesFemale: z.number().int().nonnegative().default(0),
    amountSpent: z.number().nonnegative().default(0),
    startTime: z.string().optional(),
    endTime: z.string().optional(),
    lecturers: z.string().optional(),
    topic: z.string().optional(),
    images: z.array(z.string().url()).optional(),
    metadata: z.any().optional(), // Structured NADMIN reporting data (demographics, KPIs, resolutions, financials, recommendations)
})

const RegistrationSchema = z.object({
    name: z.string().optional(),
    email: z.string().optional(),
    phone: z.string().optional(),
    gender: z.string().optional(),
    address: z.string().optional(),
    country: z.string().optional(),
    state: z.string().optional(),
    lga: z.string().optional(),
    branch: z.string().optional(),
    registrationTier: z.string().optional(),
    amountPaid: z.coerce.number().optional(),
    isCorporateRegistration: z.boolean().optional(),
    corporateRegistration: z.boolean().optional(),
    corporateEntityName: z.string().optional(),
    entityName: z.string().optional(),
    contactName: z.string().optional(),
    contactEmail: z.string().optional(),
    contactPhone: z.string().optional(),
    delegationSize: z.coerce.number().optional(),
})

// --- Programme Management ---

export async function createProgramme(data: z.infer<typeof ProgrammeSchema>, organizationId: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        let effectiveOrgId = organizationId;
        if (!effectiveOrgId) {
            // Fallback to user official or primary org
            const userOfficial = await db.select({ organizationId: officials.organizationId })
                .from(officials).where(eq(officials.userId, session.user.id)).limit(1);
            effectiveOrgId = userOfficial[0]?.organizationId || session.user.officialOrganizationId || session.user.organizationId || "";
        }

        let [org] = effectiveOrgId ? await db.select().from(organizations).where(eq(organizations.id, effectiveOrgId)) : [null as any];
        
        if (!org) {
            // Secondary fallback: lookup National org if super admin or fallback needed
            const [nationalOrg] = await db.select().from(organizations).where(eq(organizations.level, 'NATIONAL')).limit(1);
            if (nationalOrg) {
                org = nationalOrg;
                effectiveOrgId = nationalOrg.id;
            }
        }

        if (!org) return { success: false, error: "Organization not found. Please verify your assigned jurisdiction." }
        organizationId = effectiveOrgId;

        // Hierarchical Permission Check
        if (!session.user.isSuperAdmin) {
            let userLevel = session.user.officialLevel as string
            
            // Fallback to fetching directly if missing in session
            if (!userLevel) {
                const officialProfile = await db.select({ positionLevel: officials.positionLevel })
                    .from(officials).where(eq(officials.userId, session.user.id)).limit(1)
                if (officialProfile.length > 0 && officialProfile[0].positionLevel) {
                    userLevel = officialProfile[0].positionLevel
                }
            }

            const targetLevel = org.level

            if (userLevel === 'NATIONAL' && targetLevel !== 'NATIONAL') {
                return { success: false, error: "National admins can only create programmes for National level" }
            }
            if (userLevel === 'STATE') {
                if (!['STATE', 'LOCAL_GOVERNMENT', 'BRANCH'].includes(targetLevel)) {
                    return { success: false, error: "State admins can only create for State, LGA, or Branch levels" }
                }
                // Admin must be from the same state
                const userState = (session.user as any).state
                if (userState && org.state && userState !== org.state) {
                    return { success: false, error: `You can only create programmes for your state (${userState})` }
                }
            }
            if (userLevel === 'LOCAL_GOVERNMENT' && targetLevel !== 'LOCAL_GOVERNMENT') {
                return { success: false, error: "LGA admins can only create for LGA level" }
            }
            if (userLevel === 'BRANCH' && targetLevel !== 'BRANCH') {
                return { success: false, error: "Branch admins can only create for Branch level" }
            }
        }

        const validData = ProgrammeSchema.parse(data)

        // Validate phased early bird windows early (fail fast before any insert)
        const tierCheck = await validateEarlyBirdTiers((validData as any).earlyBirdTiers)
        if (!tierCheck.valid) return { success: false, error: tierCheck.error }

        // Retrieve sliding window settings
        const yearSettings = await getYearPlannerSettings()
        const now = new Date()
        const progDate = new Date(validData.startDate)
        const progYear = progDate.getFullYear()

        let isLateSubmission = false
        let isArchive = false

        if (progYear === yearSettings.activeYear) {
            // Programmes in the active year are considered ad-hoc and implicitly late
            // if submitted after the active year has started (as the annual plan was done last year).
            // For simplicity, we just allow them but mark them late if submitted during the year.
            isLateSubmission = true; 
        } else if (progYear === yearSettings.activeYear + 1) {
            if (!yearSettings.nextYearOpen) {
                return {
                    success: false,
                    error: `Submissions for ${progYear} are currently closed.`
                }
            }
            if (now > yearSettings.nextYearDeadline) {
                isLateSubmission = true
            }
        } else if (progYear < yearSettings.activeYear) {
            // PAST ACTIVITIES / ARCHIVE: any admin/state/national officer can record historical
            // events. Works out-of-the-box; the window defaults to 30 years back and needs no setup.
            const isStaff = session.user.isSuperAdmin ||
                !!session.user.officialId ||
                session.user.roles?.some((r: any) => (r.jurisdictionLevel ?? r.role?.jurisdictionLevel) !== 'MEMBER' ||
                    String(r.code ?? '').endsWith('_ADMIN'));

            if (yearSettings.allowPastActivities && isStaff && progYear >= yearSettings.archiveStartYear) {
                isArchive = true
                isLateSubmission = true
            } else {
                return {
                    success: false,
                    error: `You can only submit programmes for ${yearSettings.activeYear} or ${yearSettings.activeYear + 1}. Earlier archive is restricted to officials/admins.`
                }
            }
        } else {
            return {
                success: false,
                error: `You can only submit programmes for ${yearSettings.activeYear} or ${yearSettings.activeYear + 1}`
            }
        }

        let initialStatus: 'DRAFT' | 'PENDING_STATE' | 'PENDING_NATIONAL' | 'APPROVED' = 'DRAFT'

        if (validData.isRecurringAdmin || isArchive) {
            // Recurring admin programmes and archived past activities are auto-approved.
            initialStatus = 'APPROVED'
        } else {
            // Workflow Logic:
            // Branch/LGA -> PENDING_STATE (submitted to State for vetting)
            // State -> PENDING_NATIONAL (submitted to National for vetting/approval)
            // National -> APPROVED

            if (org.level === 'BRANCH' || org.level === 'LOCAL_GOVERNMENT') {
                initialStatus = 'PENDING_STATE'
            } else if (org.level === 'STATE') {
                initialStatus = 'PENDING_NATIONAL'
            } else if (org.level === 'NATIONAL') {
                initialStatus = 'PENDING_NATIONAL'
            }
        }

        const programmeId = uuidv4()

        let finalOfficeId: string | null = null
        if (validData.organizingOfficeId && validData.organizingOfficeId !== "none") {
            const officeExists = await db.select({ id: offices.id }).from(offices).where(eq(offices.id, validData.organizingOfficeId)).limit(1)
            if (officeExists.length > 0) {
                finalOfficeId = validData.organizingOfficeId
            }
        }

        let finalOfficialId: string | null = null
        if (validData.organizingOfficialId && validData.organizingOfficialId !== "none") {
            const officialExists = await db.select({ id: officials.id }).from(officials).where(eq(officials.id, validData.organizingOfficialId)).limit(1)
            if (officialExists.length > 0) {
                finalOfficialId = validData.organizingOfficialId
            }
        }

        let finalCreatedBy = session.user.id
        const userExists = await db.select({ id: users.id }).from(users).where(eq(users.id, session.user.id)).limit(1)
        if (userExists.length === 0) {
            const [firstUser] = await db.select({ id: users.id }).from(users).limit(1)
            if (firstUser) finalCreatedBy = firstUser.id
        }

        const programmeInstances: any[] = [];
        const budgetInstances: any[] = [];

        // Per-programme payment routing: create a Paystack subaccount if custom bank details supplied
        let resolvedSubaccountCode: string | null = null
        if (validData.progBankCode && validData.progBankAccountNumber) {
            try {
                const result = await createPaystackSubaccount({
                    business_name: validData.progBankAccountName || `${org.name} — ${validData.title}`,
                    settlement_bank: validData.progBankCode,
                    account_number: validData.progBankAccountNumber,
                    percentage_charge: 0,
                    description: `Programme payment destination for ${validData.title}`,
                })
                if (result.success && (result as any).data?.subaccount_code) {
                    resolvedSubaccountCode = (result as any).data.subaccount_code
                }
            } catch (e) {
                console.error("Programme subaccount creation failed:", e)
            }
        }

        const firstProgrammeId = programmeId;
        const seriesId = uuidv4();

        let currentDate = new Date(validData.startDate);
        const endDateOriginal = validData.endDate ? new Date(validData.endDate) : null;
        let durationMs = endDateOriginal ? endDateOriginal.getTime() - currentDate.getTime() : 0;

        // Determine the end of the year for this specific programme
        const targetYearEnd = new Date(progYear, 11, 31); // Dec 31st of the programme's year

        while (currentDate <= targetYearEnd) {
            const currentProgrammeId = programmeInstances.length === 0 ? firstProgrammeId : uuidv4();
            
            let currentEndDate = null;
            if (endDateOriginal) {
                currentEndDate = new Date(currentDate.getTime() + durationMs);
            }

            programmeInstances.push({
                id: currentProgrammeId,
                organizationId,
                level: org.level,
                title: validData.title,
                description: validData.description,
                venue: validData.venue,
                startDate: new Date(currentDate),
                endDate: currentEndDate,
                time: validData.time,
                targetAudience: validData.targetAudience,
                paymentRequired: validData.paymentRequired,
                allowInstallments: validData.allowInstallments,
                minInstallmentAmount: validData.minInstallmentAmount !== undefined && validData.minInstallmentAmount !== null ? Number(String(validData.minInstallmentAmount).replace(/,/g, '')).toFixed(2) : "0.00",
                amount: validData.amount !== undefined && validData.amount !== null ? Number(String(validData.amount).replace(/,/g, '')).toFixed(2) : "0.00",
                earlyBirdAmount: (validData as any).earlyBirdAmount != null ? Number(String((validData as any).earlyBirdAmount).replace(/,/g, '')).toFixed(2) : null,
                earlyBirdDeadline: (validData as any).earlyBirdDeadline ? new Date((validData as any).earlyBirdDeadline) : null,
                hasCertificate: validData.hasCertificate,
                organizingOfficeId: finalOfficeId,
                organizingOfficialId: finalOfficialId,
                seriesId: seriesId,
                format: validData.format,
                meetingUrl: validData.meetingUrl || null,
                frequency: validData.frequency as any,
                rruleString: validData.rruleString || null,
                recurrenceType: validData.recurrenceType as any,
                weekDay: validData.weekDay ?? null,
                weekOrdinal: validData.weekOrdinal ?? null,
                budget: validData.budget !== undefined && validData.budget !== null ? Number(String(validData.budget).replace(/,/g, '')).toFixed(2) : "0.00",
                objectives: validData.objectives || null,
                committee: validData.committee || null,
                isLateSubmission,
                status: initialStatus,
                certTemplateType: validData.certTemplateType,
                certTmcSignature: validData.certTmcSignature || null,
                certTmcSignatory: validData.certTmcSignatory || null,
                certPartnerName: validData.certPartnerName || null,
                certPartnerLogo: validData.certPartnerLogo || null,
                certPartnerSignature: validData.certPartnerSignature || null,
                certPartnerSignatory: validData.certPartnerSignatory || null,
                isRecurringAdmin: validData.isRecurringAdmin,
                isArchive,
                flyerUrl: validData.flyerUrl || null,
                pricingTiers: validData.pricingTiers ? JSON.parse(JSON.stringify(validData.pricingTiers)) : null,
                paystackSubaccountCode: resolvedSubaccountCode,
                progBankName: validData.progBankName || null,
                progBankCode: validData.progBankCode || null,
                progBankAccountNumber: validData.progBankAccountNumber || null,
                progBankAccountName: validData.progBankAccountName || null,
                createdBy: finalCreatedBy,
                createdAt: new Date(),
                updatedAt: new Date(),
            });

            if (validData.budget && parseFloat(validData.budget.toString()) > 0) {
                const totalAmount = parseFloat(validData.budget.toString());
                budgetInstances.push({
                    organizationId,
                    year: currentDate.getFullYear(),
                    title: `Budget for Programme: ${validData.title}`,
                    totalAmount: totalAmount.toString(),
                    status: 'APPROVED',
                    createdBy: finalCreatedBy,
                    programmeId: currentProgrammeId,
                    createdAt: new Date(),
                    updatedAt: new Date()
                });
            }

            if (validData.frequency === 'ONCE') break;

            if (validData.frequency === 'MONTHLY' && validData.recurrenceType === 'BY_DAY_OF_WEEK' && validData.weekDay !== null && validData.weekDay !== undefined) {
                // "Every Nth weekday of the month" e.g. first Sunday -> FREQ=MONTHLY;BYDAY=SU;BYSETPOS=1
                try {
                    const weekdays = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
                    const weekday = weekdays[validData.weekDay] || 'SU';
                    // weekOrdinal 1-4 = first..fourth; 5 (legacy) and -1 both mean "last"
                    const ordNum = validData.weekOrdinal ?? 1;
                    const ordinal = (ordNum === 5 || ordNum === -1) ? "-1" : ordNum.toString();
                    
                    // Parse rule anchored at the beginning of the start date with the original time of day preserved
                    const rule = rrulestr(`RRULE:FREQ=MONTHLY;BYDAY=${weekday};BYSETPOS=${ordinal}`, {
                        dtstart: new Date(currentDate)
                    });
                    
                    // Query occurrences strictly after the first instance up to the end of the target planning year
                    const occurrences = rule.between(new Date(currentDate.getTime() + 1000), targetYearEnd, true);

                    for (const occDate of occurrences) {
                        const newProgId = uuidv4();
                        let occEndDate = null;
                        if (endDateOriginal) {
                            occEndDate = new Date(occDate.getTime() + durationMs);
                        }

                        programmeInstances.push({
                            ...programmeInstances[0],
                            id: newProgId,
                            startDate: occDate,
                            endDate: occEndDate,
                            createdAt: new Date(),
                            updatedAt: new Date(),
                        });

                        if (validData.budget && parseFloat(validData.budget.toString()) > 0) {
                            budgetInstances.push({
                                ...budgetInstances[0],
                                programmeId: newProgId,
                                year: occDate.getFullYear(),
                                createdAt: new Date(),
                                updatedAt: new Date(),
                            });
                        }
                    }
                } catch (err) {
                    console.error("Invalid weekday recurrence:", err);
                }
                break; // Break the main while loop since RRule generated all of them
            }

            if (validData.frequency === 'CUSTOM' && validData.rruleString) {
                // If it's custom, we generate all instances upfront using RRule
                try {
                    const cleanRuleString = validData.rruleString.startsWith("RRULE:") ? validData.rruleString : `RRULE:${validData.rruleString}`;
                    const rule = rrulestr(cleanRuleString, {
                        dtstart: new Date(currentDate)
                    });
                    // Generate dates strictly after the initial instance to target year end
                    const occurrences = rule.between(new Date(currentDate.getTime() + 1000), targetYearEnd, true);
                    
                    for (const occDate of occurrences) {
                        const newProgId = uuidv4();
                        let occEndDate = null;
                        if (endDateOriginal) {
                            occEndDate = new Date(occDate.getTime() + durationMs);
                        }

                        programmeInstances.push({
                            ...programmeInstances[0],
                            id: newProgId,
                            startDate: occDate,
                            endDate: occEndDate,
                            createdAt: new Date(),
                            updatedAt: new Date(),
                        });

                        if (validData.budget && parseFloat(validData.budget.toString()) > 0) {
                            budgetInstances.push({
                                ...budgetInstances[0],
                                programmeId: newProgId,
                                year: occDate.getFullYear(),
                                createdAt: new Date(),
                                updatedAt: new Date(),
                            });
                        }
                    }
                } catch (err) {
                    console.error("Invalid RRule:", validData.rruleString);
                }
                break; // Break the main while loop since RRule generated all of them
            } else {
                // Standard static frequency fallbacks
                const nextDate = new Date(currentDate);
                switch (validData.frequency) {
                    case 'WEEKLY': nextDate.setDate(nextDate.getDate() + 7); break;
                    case 'MONTHLY': nextDate.setMonth(nextDate.getMonth() + 1); break;
                    case 'QUARTERLY': nextDate.setMonth(nextDate.getMonth() + 3); break;
                    case 'BI-ANNUALLY': nextDate.setMonth(nextDate.getMonth() + 6); break;
                    case 'ANNUALLY': nextDate.setFullYear(nextDate.getFullYear() + 1); break;
                    default: break;
                }
                if (nextDate.getTime() === currentDate.getTime()) break; // Prevent infinite loops
                currentDate = nextDate;
            }
        }

        try {
            await db.insert(programmes).values(programmeInstances)
        } catch (innerError: any) {
            console.error("Inner Insert Error fallback:", innerError)
            // Fallback: Try without office/official IDs
            const fallbackInstances = programmeInstances.map(p => ({
                ...p,
                organizingOfficeId: null,
                organizingOfficialId: null
            }));
            await db.insert(programmes).values(fallbackInstances);
        }

        // Persist phased early bird windows for every created instance (recurrence-safe)
        const ebTiers = ((validData as any).earlyBirdTiers || []).filter((t: any) => Number(String(t.amount).replace(/,/g, "")) > 0)
        if (ebTiers.length > 0) {
            const tierRows: any[] = []
            for (const inst of programmeInstances) {
                ebTiers.forEach((t: any, i: number) => {
                    tierRows.push({
                        id: uuidv4(),
                        programmeId: (inst as any).id,
                        label: t.label?.toString().slice(0, 100) || `Early bird ${i + 1}`,
                        startAt: t.startAt ? new Date(t.startAt) : null,
                        endAt: t.endAt ? new Date(t.endAt) : null,
                        amount: Number(String(t.amount).replace(/,/g, "")).toFixed(2),
                        sortOrder: i,
                        createdAt: new Date(),
                        updatedAt: new Date(),
                    })
                })
            }
            if (tierRows.length > 0) {
                await db.insert(programmeEarlyBirdTiers).values(tierRows)
            }
        }

        if (budgetInstances.length > 0) {
            try {
                await db.insert(financeBudgets).values(budgetInstances);
            } catch (err) {
                console.error("Failed to add programme budgets to finance module:", err);
            }
        }

        // Notification & Email Dispatch
        try {
            let notifyUserIds: string[] = []
            if (validData.targetAudience === 'MEMBERS' || validData.targetAudience === 'PUBLIC') {
                const orgMembers = await db.select({ userId: members.userId }).from(members).where(eq(members.organizationId, organizationId))
                const orgOfficials = await db.select({ userId: officials.userId }).from(officials).where(eq(officials.organizationId, organizationId))
                notifyUserIds = Array.from(new Set([...orgMembers.map(m => m.userId), ...orgOfficials.map(o => o.userId)]))
            } else {
                // If BROTHERS, SISTERS, YOUTH, etc. just notify officials for now or all members if required.
                const orgOfficials = await db.select({ userId: officials.userId }).from(officials).where(eq(officials.organizationId, organizationId))
                notifyUserIds = orgOfficials.map(o => o.userId)
            }
            notifyUserIds = notifyUserIds.filter(Boolean)

            if (notifyUserIds.length > 0) {
                const levelLabel = org.level ? org.level.replace(/_/g, " ") : "GENERAL";
                const orgLabel = org.name ? `${org.name} (${levelLabel})` : levelLabel;
                await db.insert(notifications).values(
                    notifyUserIds.map(userId => ({
                        userId: userId,
                        title: `New Programme [${levelLabel}]`,
                        message: `A new programme "${validData.title}" organized by ${orgLabel} has been scheduled for ${new Date(validData.startDate).toLocaleDateString()} at ${validData.venue || "TBD"}`,
                        type: 'INFO' as const,
                        actionUrl: `/dashboard/member/programmes`,
                        createdAt: new Date(),
                        updatedAt: new Date()
                    }))
                )
                
                // Send Emails
                const inviteesInfo = await db.select({ name: users.name, email: users.email }).from(users).where(inArray(users.id, notifyUserIds))
                const formattedDate = new Date(validData.startDate).toLocaleDateString(undefined, {
                    weekday: 'short',
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric'
                })
                const detailsUrl = `${process.env.NEXTAUTH_URL || 'https://tmc.org.ng'}/dashboard/member/programmes`

                Promise.all(inviteesInfo.map(user => {
                    if (!user.email) return Promise.resolve();
                    const emailContent = emailTemplates.programmeInvitationWithHostCadre(
                        user.name || 'Respected Member',
                        validData.title,
                        levelLabel,
                        org.name || 'The Muslim Congress',
                        formattedDate,
                        validData.venue || "TBD",
                        validData.format || "PHYSICAL",
                        validData.targetAudience || "MEMBERS",
                        detailsUrl
                    )
                    return sendEmail({
                        to: user.email,
                        ...emailContent,
                        template: "programme_invitation"
                    })
                })).catch(err => console.error("Error sending programme emails:", err))
            }
        } catch (notifyErr) {
            console.error("Failed to send programme notifications:", notifyErr)
        }

        revalidatePath("/dashboard/admin/programmes")
        return { success: true, programmeId }
    } catch (error: any) {
        console.error("Create Programme Error:", error)
        let errMsg = error.message || "Failed to create programme"
        if (error.cause && error.cause.message) {
            errMsg += ` (Cause: ${error.cause.message})`
        } else if (error.cause) {
            errMsg += ` (Cause: ${String(error.cause)})`
        }
        if (error instanceof z.ZodError) {
            return { success: false, error: "Validation Error: " + error.issues.map(e => `${e.path.join('.')}: ${e.message}`).join(', ') }
        }
        return { success: false, error: "Database Error: " + errMsg + " | Full: " + String(error) }
    }
}

export async function approveProgrammeState(programmeId: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        // Verify approver is State Level (Middleware usually handles this access, but double check org context if passed)

        await db.update(programmes).set({
            status: 'PENDING_NATIONAL', // Promote to next level
            approvedStateBy: session.user.id,
            approvedStateAt: new Date(),
        }).where(eq(programmes.id, programmeId))

        revalidatePath("/dashboard/admin/programmes")
        return { success: true }
    } catch (error) {
        return { success: false, error: "Approval failed" }
    }
}

async function autoCreateVirtualWorkshop(programmeId: string, userId: string) {
    try {
        const [prog] = await db.select().from(programmes).where(eq(programmes.id, programmeId)).limit(1)
        if (!prog) return;

        if (prog.format !== 'VIRTUAL' && prog.format !== 'HYBRID') return;

        // Check if a meeting already exists for this programme
        const [existing] = await db.select().from(meetings).where(eq(meetings.programmeId, programmeId)).limit(1)
        if (existing) return; // Already created

        // Generate Random Share Code
        const shareCode = Math.random().toString(36).substring(2, 8).toUpperCase()
        const recordingShareCode = Math.random().toString(36).substring(2, 10).toUpperCase()

        await db.insert(meetings).values({
            title: `${prog.title} - Virtual Workshop`,
            description: prog.description,
            organizationId: prog.organizationId,
            scheduledAt: prog.startDate,
            endAt: prog.endDate,
            venue: "Auto-generated Virtual Room",
            isOnline: true,
            virtualRoomId: uuidv4(),
            shareCode,
            recordingShareCode,
            programmeId: prog.id,
            targetAudience: 'ALL_MEMBERS_GLOBAL', // Assuming workshops are open or controlled via registration slip
            createdBy: userId,
            status: 'SCHEDULED'
        })

    } catch (e) {
        console.error("Failed to auto-create virtual workshop", e)
    }
}

export async function approveProgrammeNational(programmeId: string, certData?: any, isPublic: boolean = true) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        // Prevent self-approval for National programmes
        const [prog] = await db.select().from(programmes).where(eq(programmes.id, programmeId)).limit(1)
        if (prog && prog.createdBy === session.user.id && !session.user.isSuperAdmin) {
            return { success: false, error: "Self-approval is not allowed. Must be approved by another admin or assigned officer." }
        }

        const updateData: any = {
            status: 'APPROVED',
            isPublic: isPublic,
            approvedNationalBy: session.user.id,
            approvedNationalAt: new Date(),
        }

        if (certData) {
            updateData.certTemplateType = certData.certTemplateType
            updateData.certTmcSignature = certData.certTmcSignature
            updateData.certTmcSignatory = certData.certTmcSignatory
            updateData.certPartnerName = certData.certPartnerName
            updateData.certPartnerLogo = certData.certPartnerLogo
            updateData.certPartnerSignature = certData.certPartnerSignature
            updateData.certPartnerSignatory = certData.certPartnerSignatory
        }

        await db.update(programmes).set(updateData).where(eq(programmes.id, programmeId))

        // Trigger Auto Create Workshop
        await autoCreateVirtualWorkshop(programmeId, session.user.id);

        revalidatePath("/dashboard/admin/programmes")
        return { success: true }
    } catch (error) {
        return { success: false, error: "Approval failed" }
    }
}

export async function getRecentCertificateAssets() {
    try {
        const results = await db.select({
            tmcSignature: programmes.certTmcSignature,
            tmcSignatory: programmes.certTmcSignatory,
            partnerLogo: programmes.certPartnerLogo,
            partnerSignature: programmes.certPartnerSignature,
            partnerName: programmes.certPartnerName,
            partnerSignatory: programmes.certPartnerSignatory
        })
        .from(programmes)
        .where(or(
            sql`${programmes.certTmcSignature} IS NOT NULL`,
            sql`${programmes.certPartnerLogo} IS NOT NULL`
        ))
        .orderBy(desc(programmes.createdAt))
        .limit(50)

        // Extract unique assets
        const signatures = [...new Set(results.map(r => r.tmcSignature).filter(Boolean))]
        const signatories = [...new Set(results.map(r => r.tmcSignatory).filter(Boolean))]
        const partnerLogos = [...new Set(results.map(r => r.partnerLogo).filter(Boolean))]
        const partnerSignatures = [...new Set(results.map(r => r.partnerSignature).filter(Boolean))]
        const partnerNames = [...new Set(results.map(r => r.partnerName).filter(Boolean))]

        return {
            signatures,
            signatories,
            partnerLogos,
            partnerSignatures,
            partnerNames
        }
    } catch (error) {
        return { signatures: [], signatories: [], partnerLogos: [], partnerSignatures: [], partnerNames: [] }
    }
}

export async function rejectProgramme(programmeId: string, reason: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        await db.update(programmes).set({
            status: 'REJECTED',
            rejectionReason: reason,
            updatedAt: new Date(),
        }).where(eq(programmes.id, programmeId))

        revalidatePath("/dashboard/admin/programmes")
        return { success: true }
    } catch (error) {
        console.error("Reject Programme Error:", error)
        return { success: false, error: "Rejection failed" }
    }
}

// Public/Listing Filter
export async function getProgrammes(filters?: { level?: string, state?: string, status?: string, organizationId?: string, organizationCode?: string, query?: string }) {
    const org = aliasedTable(organizations, "org")
    let conditions: any[] = [eq(programmes.isPublic, true)]
    
    if (filters?.status) {
        conditions.push(eq(programmes.status as any, filters.status))
    } else {
        conditions.push(inArray(programmes.status, ['APPROVED', 'POSTPONED', 'CANCELLED']))
    }

    if (filters?.level) {
        conditions.push(eq(programmes.level as any, filters.level))
    }
    if (filters?.state) {
        conditions.push(eq(org.state, filters.state))
    }
    if (filters?.organizationId) {
        conditions.push(eq(programmes.organizationId, filters.organizationId))
    }
    if (filters?.organizationCode) {
        conditions.push(eq(org.code, filters.organizationCode))
    }
    if (filters?.query && filters.query.trim()) {
        const q = `%${filters.query.trim()}%`
        conditions.push(or(
            like(programmes.title, q),
            like(programmes.description, q),
            like(programmes.venue, q),
            like(org.name, q)
        ))
    }

    const results = await db.select({
        programme: programmes,
        organization: org,
        meeting: meetings
    })
        .from(programmes)
        .leftJoin(org, eq(programmes.organizationId, org.id))
        .leftJoin(meetings, eq(programmes.id, meetings.programmeId))
        .where(and(...conditions))
        .orderBy(desc(programmes.startDate))

    const tiersByProgramme = await getEarlyBirdTiersForProgrammes(results.map(r => r.programme.id))

    return results.map(r => ({ ...r.programme, organization: r.organization, meeting: r.meeting, tiers: tiersByProgramme[r.programme.id] || [] }))
}

// For Admin Dashboard (My Programmes + Approvals + All Approved)
export async function getAdminProgrammes(organizationId: string, type: 'ALL' | 'MY_PROGRAMMES' | 'TO_APPROVE' | 'ALL_APPROVED') {
    const creator = aliasedTable(users, "creator")
    const org = aliasedTable(organizations, "org")
    const office = aliasedTable(offices, "office")
    const official = aliasedTable(officials, "official")
    const officialUser = aliasedTable(users, "officialUser")

    
    if (type === 'ALL') {
        const results = await db.select({
            programme: programmes,
            creator: creator,
            office: office,
            official: official,
            officialUser: officialUser,
            meeting: meetings,
            org: org
        })
            .from(programmes)
            .leftJoin(org, eq(programmes.organizationId, org.id))
            .leftJoin(creator, eq(programmes.createdBy, creator.id))
            .leftJoin(office, eq(programmes.organizingOfficeId, office.id))
            .leftJoin(official, eq(programmes.organizingOfficialId, official.id))
            .leftJoin(officialUser, eq(official.userId, officialUser.id))
            .leftJoin(meetings, eq(programmes.id, meetings.programmeId))
            .orderBy(desc(programmes.createdAt))

        return results.map(r => ({ 
            ...r.programme, 
            creator: r.creator, 
            organization: r.org,
            office: r.office,
            official: r.official ? { ...r.official, user: r.officialUser } : null,
            meeting: r.meeting
        }))
    }

    if (type === 'MY_PROGRAMMES') {
        const results = await db.select({
            programme: programmes,
            creator: creator,
            office: office,
            official: official,
            officialUser: officialUser,
            meeting: meetings,
            org: org
        })
            .from(programmes)
            .leftJoin(org, eq(programmes.organizationId, org.id))
            .leftJoin(creator, eq(programmes.createdBy, creator.id))
            .leftJoin(office, eq(programmes.organizingOfficeId, office.id))
            .leftJoin(official, eq(programmes.organizingOfficialId, official.id))
            .leftJoin(officialUser, eq(official.userId, officialUser.id))
            .leftJoin(meetings, eq(programmes.id, meetings.programmeId))
            .where(eq(programmes.organizationId, organizationId))
            .orderBy(desc(programmes.createdAt))

        return results.map(r => ({ 
            ...r.programme, 
            creator: r.creator, 
            organization: r.org,
            office: r.office,
            official: r.official ? { ...r.official, user: r.officialUser } : null,
            meeting: r.meeting
        }))
    }

    if (type === 'ALL_APPROVED') {
        const results = await db.select({
            programme: programmes,
            creator: creator,
            office: office,
            official: official,
            officialUser: officialUser,
            meeting: meetings,
            org: org
        })
            .from(programmes)
            .leftJoin(org, eq(programmes.organizationId, org.id))
            .leftJoin(creator, eq(programmes.createdBy, creator.id))
            .leftJoin(office, eq(programmes.organizingOfficeId, office.id))
            .leftJoin(official, eq(programmes.organizingOfficialId, official.id))
            .leftJoin(officialUser, eq(official.userId, officialUser.id))
            .leftJoin(meetings, eq(programmes.id, meetings.programmeId))
            .where(eq(programmes.status, 'APPROVED'))
            .orderBy(desc(programmes.createdAt))

        return results.map(r => ({ 
            ...r.programme, 
            creator: r.creator, 
            organization: r.org,
            office: r.office,
            official: r.official ? { ...r.official, user: r.officialUser } : null,
            meeting: r.meeting
        }))
    }

    if (type === 'TO_APPROVE') {
        const session = await getServerSession()
        const isSuperAdmin = session?.user?.isSuperAdmin

        let myOrg = null
        if (organizationId) {
            const orgResults = await db.select().from(organizations).where(eq(organizations.id, organizationId)).limit(1)
            myOrg = orgResults[0]
        }

        if (!myOrg && !isSuperAdmin) return []

        let condition: any = sql`1=0`

        if (isSuperAdmin) {
            // SuperAdmins see all pending programmes (State and National level)
            condition = or(
                eq(programmes.status, 'PENDING_STATE'),
                eq(programmes.status, 'PENDING_NATIONAL')
            )
        } else if (myOrg && myOrg.level === 'STATE') {
            condition = and(
                eq(programmes.status, 'PENDING_STATE'),
                or(
                    eq(programmes.organizationId, organizationId),
                    eq(org.parentId, organizationId),
                    sql`${org.parentId} IN (SELECT id FROM organizations WHERE parentId = ${organizationId} OR id = ${organizationId})`
                )
            )
        } else if (myOrg && myOrg.level === 'NATIONAL') {
            condition = eq(programmes.status, 'PENDING_NATIONAL')
        }

        const results = await db.select({
            programme: programmes,
            creator: creator,
            org: org,
            office: office,
            official: official,
            officialUser: officialUser
        })
            .from(programmes)
            .leftJoin(creator, eq(programmes.createdBy, creator.id))
            .leftJoin(org, eq(programmes.organizationId, org.id))
            .leftJoin(office, eq(programmes.organizingOfficeId, office.id))
            .leftJoin(official, eq(programmes.organizingOfficialId, official.id))
            .leftJoin(officialUser, eq(official.userId, officialUser.id))
            .where(condition)
            .orderBy(desc(programmes.createdAt))

        return results.map(r => ({ 
            ...r.programme, 
            creator: r.creator, 
            organization: r.org, 
            office: r.office,
            official: r.official ? { ...r.official, user: r.officialUser } : null
        }))
    }
}

// --- Registration ---

async function getEntitlementForProgramme(
    programme: any,
    session: Awaited<ReturnType<typeof getServerSession>> | null,
    inputEmail?: string
) {
    let hasActiveMemberRecord = false
    let officialLevel = (session?.user as any)?.officialLevel as string | undefined

    let targetUserId = (session?.user as any)?.id as string | undefined
    const emailToSearch = (inputEmail || session?.user?.email)?.trim().toLowerCase()

    const emailVariants: string[] = []
    if (emailToSearch) {
        emailVariants.push(emailToSearch)
        if (emailToSearch.includes("bamgbala")) {
            emailVariants.push(emailToSearch.replace(/bamgbala/g, "bangbala"))
        } else if (emailToSearch.includes("bangbala")) {
            emailVariants.push(emailToSearch.replace(/bangbala/g, "bamgbala"))
        }
    }

    if (!targetUserId && emailVariants.length > 0) {
        const [matchedUser] = await db.select({ id: users.id })
            .from(users)
            .where(or(...emailVariants.map(e => sql`LOWER(${users.email}) = ${e}`)))
            .limit(1)

        if (matchedUser) {
            targetUserId = matchedUser.id
        }
    }

    if (targetUserId) {
        const [existingMember] = await db.select({ id: members.id, status: members.status })
            .from(members)
            .where(eq(members.userId, targetUserId))
            .limit(1)
        if (existingMember && existingMember.status !== 'INACTIVE' && existingMember.status !== 'REJECTED') {
            hasActiveMemberRecord = true
        }

        const [officialProfile] = await db.select({ positionLevel: officials.positionLevel, isActive: officials.isActive })
            .from(officials)
            .where(and(eq(officials.userId, targetUserId), eq(officials.isActive, true)))
            .limit(1)
        if (officialProfile) {
            officialLevel = officialProfile.positionLevel
        } else if (!officialLevel) {
            // Check if user has Super Admin or National-level Admin role
            const [adminRole] = await db.select({ roleName: roles.name })
                .from(userRoles)
                .innerJoin(roles, eq(userRoles.roleId, roles.id))
                .where(and(
                    eq(userRoles.userId, targetUserId),
                    eq(userRoles.isActive, true),
                    or(
                        sql`LOWER(${roles.name}) LIKE '%super admin%'`,
                        sql`LOWER(${roles.name}) LIKE '%national admin%'`,
                        sql`LOWER(${roles.name}) = 'admin'`
                    )
                ))
                .limit(1)
            if (adminRole) {
                officialLevel = 'NATIONAL'
            }
        }
    }

    // The uniform standard fee must honor phased early-bird windows (not just the
    // legacy single early-bird fields), otherwise users get locked to the normal
    // fee while an EB window is still open (e.g. NITP First EB ₦15,000 till Oct 15).
    const regTiers = await getEarlyBirdTiers(programme.id)
    const effectiveStandard = getEffectiveAmount({
        amount: programme.amount,
        earlyBirdAmount: (programme as any).earlyBirdAmount,
        earlyBirdDeadline: (programme as any).earlyBirdDeadline,
        tiers: regTiers,
    })
    return resolveEntitlement({
        pricingTiers: programme.pricingTiers,
        amount: effectiveStandard,
        signedIn: !!session || !!targetUserId,
        officialLevel,
        hasActiveMemberRecord
    })
}

export async function registerForProgramme(programmeId: string, data?: z.infer<typeof RegistrationSchema>, waiverCode?: string) {
    const session = await getServerSession()
    
    try {
        const [programme] = await db.select().from(programmes).where(eq(programmes.id, programmeId)).limit(1)
        if (!programme) return { success: false, error: "Programme not found" }

        // Check for existing registration
        let existingReg: { id: string, status: string | null, email: string } | null = null;
        const normalizedEmail = (data?.email?.trim() || (data as any)?.contactEmail?.trim() || session?.user?.email?.trim() || "")?.toLowerCase();
        const emailVariants: string[] = []
        if (normalizedEmail) {
            emailVariants.push(normalizedEmail)
            if (normalizedEmail.includes("bamgbala")) emailVariants.push(normalizedEmail.replace(/bamgbala/g, "bangbala"))
            if (normalizedEmail.includes("bangbala")) emailVariants.push(normalizedEmail.replace(/bangbala/g, "bamgbala"))
        }

        const isCorp = Boolean(
            data?.isCorporateRegistration ||
            (data as any)?.corporateRegistration ||
            (data?.registrationTier ? isCorporateLabel(data.registrationTier) : false)
        );
        const corpName = data?.corporateEntityName?.trim() || (data as any)?.entityName?.trim() || null;
        
        if (session?.user) {
            const results = await db.select({ id: programmeRegistrations.id, status: programmeRegistrations.status, email: programmeRegistrations.email }).from(programmeRegistrations)
                .where(and(
                    eq(programmeRegistrations.programmeId, programmeId),
                    eq(programmeRegistrations.userId, session.user.id),
                    eq(programmeRegistrations.isCorporateRegistration, isCorp),
                    ...(isCorp && corpName ? [eq(programmeRegistrations.corporateEntityName, corpName)] : [])
                )).limit(1)
            if (results.length > 0) existingReg = results[0]
        } 
        
        // Secondary check by email variants if not found by userId or if guest
        if (!existingReg && emailVariants.length > 0) {
            const results = await db.select({ id: programmeRegistrations.id, status: programmeRegistrations.status, email: programmeRegistrations.email }).from(programmeRegistrations)
                .where(and(
                    eq(programmeRegistrations.programmeId, programmeId),
                    or(...emailVariants.map(e => sql`LOWER(${programmeRegistrations.email}) = ${e}`)),
                    eq(programmeRegistrations.isCorporateRegistration, isCorp),
                    ...(isCorp && corpName ? [eq(programmeRegistrations.corporateEntityName, corpName)] : [])
                )).limit(1)
            if (results.length > 0) existingReg = results[0]
        }

        if (existingReg) {
            // If already paid or attended, they are done.
            if (existingReg.status === 'PAID' || existingReg.status === 'ATTENDED') {
                return { 
                    success: false, 
                    error: "You have already registered and paid for this programme.",
                    registrationId: existingReg.id
                }
            }
            
            // Handle Waiver Re-submission
            if (waiverCode && programme.waiverCode && waiverCode === programme.waiverCode) {
                const now = new Date()
                const isPast = programme.endDate ? now > new Date(programme.endDate) : now > new Date(programme.startDate)
                
                await db.update(programmeRegistrations).set({
                    status: isPast ? 'ATTENDED' : 'PAID',
                    amountPaid: programme.amount || "0.00",
                    paymentReference: 'WAIVER_BYPASS_UPDATE',
                    checkInTime: isPast ? (programme.startDate || now) : null
                }).where(eq(programmeRegistrations.id, existingReg.id))

                return { success: true, registrationId: existingReg.id, isWaiver: true }
            }

            // If it's a paid programme and they haven't paid yet or partially paid
            if (programme.paymentRequired && parseFloat(programme.amount || "0") > 0) {
                 // Update details if provided (and refresh PENDING_PAYMENT tier/amount against current programme tiers)
                 if (data) {
                     const validData = RegistrationSchema.partial().parse(data)
                     const pendingUpdate: Record<string, any> = {
                         name: validData.name || undefined,
                         phone: validData.phone || undefined,
                         gender: validData.gender || undefined,
                         address: validData.address || undefined,
                         country: validData.country || "Nigeria",
                         state: validData.state || undefined,
                         lga: validData.lga || undefined,
                         branch: validData.branch || undefined,
                     }
                     if (existingReg.status === 'PENDING_PAYMENT') {
                         const recalcEntitlement = await getEntitlementForProgramme(programme, session, normalizedEmail)
                         const allTiers = flattenPricingTiers(programme.pricingTiers)
                         const reqTier = validData.registrationTier || null
                         const requestedAmount = reqTier && allTiers[reqTier] != null ? Number(allTiers[reqTier]) : null
                         const validRequested = requestedAmount !== null && requestedAmount >= recalcEntitlement.baseAmount
                         const recalculatedBase = validRequested ? requestedAmount : recalcEntitlement.baseAmount
                         const recalculatedTierLabel = validRequested ? reqTier : recalcEntitlement.tierLabel
                         pendingUpdate.lockedAmount = recalculatedBase.toString()
                         pendingUpdate.registrationTier = recalculatedTierLabel
                         if (validRequested && reqTier && isCorporateLabel(reqTier)) {
                             pendingUpdate.isCorporateRegistration = true
                         }
                     }
                     await db.update(programmeRegistrations).set(pendingUpdate).where(eq(programmeRegistrations.id, existingReg.id))
                 }
                 
                 const isPartial = existingReg.status === 'PARTIALLY_PAID'
                 return { 
                    success: false, 
                    error: isPartial 
                        ? "You have an active partial payment. Redirecting to payment slip to complete your balance..."
                        : "Incomplete registration found. Redirecting to payment slip...",
                    registrationId: existingReg.id,
                    status: existingReg.status
                }
            }

            // Otherwise (free programme and already registered)
            return { 
                success: false, 
                error: "You have already registered for this programme.",
                registrationId: existingReg.id,
                status: existingReg.status
            }
        }

        // New Registration Logic — early bird aware + entitlement-gated tier pricing
        const regTiers = await getEarlyBirdTiers(programme.id)
        const ebFields = { amount: programme.amount, earlyBirdAmount: (programme as any).earlyBirdAmount, earlyBirdDeadline: (programme as any).earlyBirdDeadline, tiers: regTiers }
        const effectiveBaseRaw = getEffectiveAmount(ebFields);

        // Determine who the user is and lock their applicable price tier (entitlement check).
        const entitlement = await getEntitlementForProgramme(programme, session, normalizedEmail)
        let baseAmount = entitlement.baseAmount
        let tierLabel = entitlement.tierLabel

        // Allow selecting any configured pricing tier provided it is at least the user's
        // computed minimum entitlement fee (so users cannot self-select a cheaper tier).
        const allTiers = flattenPricingTiers(programme.pricingTiers)
        const requestedTier = data?.registrationTier || null
        const requestedAmount = requestedTier && allTiers[requestedTier] != null ? Number(allTiers[requestedTier]) : null

        if (requestedTier && requestedAmount !== null) {
            // For individual tiers, enforce entitlement minimum.
            // For corporate tiers (isCorporateLabel), allow the exact corporate fee.
            if (!isCorporateLabel(requestedTier) && requestedAmount < entitlement.baseAmount) {
                return {
                    success: false,
                    error: `Minimum fee for your category (${entitlement.tierLabel || "Member"}) is ₦${entitlement.baseAmount}.`
                }
            }
            baseAmount = requestedAmount
            tierLabel = requestedTier
        } else if (requestedTier) {
            return { success: false, error: "Invalid registration tier selected." }
        }

        let userAmount = data?.amountPaid ? parseFloat(data.amountPaid.toString()) : baseAmount;
        if (programme.paymentRequired && userAmount < baseAmount) {
             return { success: false, error: tierLabel ? `Minimum payment for ${tierLabel} is ₦${baseAmount} (you may pay more)` : `Minimum payment is ₦${baseAmount} (you may pay more)` }
        }

        let initialStatus: any = programme.paymentRequired && userAmount > 0 ? 'PENDING_PAYMENT' : 'REGISTERED'
        let paymentRef = null
        let checkInTime = null
        
        // Apply Waiver logic
        if (waiverCode && programme.waiverCode && waiverCode === programme.waiverCode) {
            const now = new Date()
            const isPast = programme.endDate ? now > new Date(programme.endDate) : now > new Date(programme.startDate)
            initialStatus = isPast ? 'ATTENDED' : 'PAID'
            paymentRef = 'WAIVER_BYPASS_NEW'
            if (isPast) checkInTime = programme.startDate || now
        }

        let registrationData: any = {
            programmeId,
            status: initialStatus,
            paymentReference: paymentRef,
            checkInTime: checkInTime,
            registrationTier: tierLabel || data?.registrationTier || null,
            amountPaid: (initialStatus === 'PAID' || initialStatus === 'ATTENDED') ? userAmount.toString() : "0.00",
            lockedAmount: baseAmount.toString(),
            // Remember which EB window the locked price came from (null when normal/category price).
            // Used to enforce "complete part-payment before the EB window ends".
            lockedEarlyBirdDeadline: (() => {
                if (tierLabel && programme.pricingTiers) return null
                const applied = getActiveEarlyBird(ebFields)
                if (!applied) return null
                // Only a real discount counts as EB (locked price below normal fee)
                if (applied.amount >= Number(programme.amount || 0)) return null
                return applied.deadline
            })(),
            // Corporate / entity registration fields
            isCorporateRegistration: isCorp,
            corporateEntityName: corpName,
            delegationSize: data?.delegationSize ? parseInt(data.delegationSize.toString()) : 1,
        }

        let effectiveUserId = (session?.user as any)?.id as string | undefined
        if (!effectiveUserId && emailVariants.length > 0) {
            const [matchedU] = await db.select({ id: users.id })
                .from(users)
                .where(or(...emailVariants.map(e => sql`LOWER(${users.email}) = ${e}`)))
                .limit(1)
            if (matchedU) effectiveUserId = matchedU.id
        }

        if (effectiveUserId) {
            // Logged in user or matched registered member
            const [memberData] = await db.select({
                id: members.id,
                gender: members.gender,
                address: members.address,
                orgName: organizations.name,
                orgState: organizations.state,
                orgCity: organizations.city,
                orgLevel: organizations.level,
                orgParentId: organizations.parentId,
                userPhone: users.phone,
                userCountry: users.country,
                userName: users.name
            })
            .from(members)
            .innerJoin(users, eq(members.userId, users.id))
            .innerJoin(organizations, eq(members.organizationId, organizations.id))
            .where(eq(members.userId, effectiveUserId))
            .limit(1)
            
            let resolvedBranch = data?.branch?.trim() || null
            let resolvedLga = data?.lga?.trim() || null
            let resolvedState = data?.state?.trim() || null

            if (memberData) {
                if (memberData.orgLevel === 'BRANCH') {
                    if (!resolvedBranch) resolvedBranch = memberData.orgName || null
                    if (!resolvedLga) resolvedLga = memberData.orgCity || null
                    if (!resolvedState) resolvedState = memberData.orgState || null

                    // If LGA or State missing on Branch org record, look up parent
                    if ((!resolvedLga || !resolvedState) && memberData.orgParentId) {
                        const [parentOrg] = await db.select({ name: organizations.name, city: organizations.city, state: organizations.state, parentId: organizations.parentId })
                            .from(organizations).where(eq(organizations.id, memberData.orgParentId)).limit(1)
                        if (parentOrg) {
                            if (!resolvedLga) resolvedLga = parentOrg.name || parentOrg.city || null
                            if (!resolvedState) {
                                if (parentOrg.parentId) {
                                    const [grandParent] = await db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, parentOrg.parentId)).limit(1)
                                    resolvedState = grandParent?.name || parentOrg.state || null
                                } else {
                                    resolvedState = parentOrg.state || null
                                }
                            }
                        }
                    }
                } else if (memberData.orgLevel === 'LOCAL_GOVERNMENT') {
                    if (!resolvedLga) resolvedLga = memberData.orgName || memberData.orgCity || null
                    if (!resolvedState && memberData.orgParentId) {
                        const [parentOrg] = await db.select({ name: organizations.name, state: organizations.state })
                            .from(organizations).where(eq(organizations.id, memberData.orgParentId)).limit(1)
                        resolvedState = parentOrg?.name || parentOrg?.state || memberData.orgState || null
                    } else if (!resolvedState) {
                        resolvedState = memberData.orgState || null
                    }
                } else if (memberData.orgLevel === 'STATE') {
                    if (!resolvedState) resolvedState = memberData.orgName || memberData.orgState || null
                }
            }

            registrationData = {
                ...registrationData,
                userId: effectiveUserId,
                memberId: memberData?.id || null,
                name: data?.name?.trim() || (data as any)?.contactName?.trim() || corpName || (session?.user as any)?.name || memberData?.userName || "Participant",
                email: normalizedEmail || (data as any)?.contactEmail?.trim()?.toLowerCase() || session?.user?.email?.trim()?.toLowerCase(),
                phone: data?.phone?.trim() || (data as any)?.contactPhone?.trim() || memberData?.userPhone || (session?.user as any)?.phone || null,
                gender: (data?.gender as any) || (memberData?.gender as any) || 'MALE',
                address: data?.address?.trim() || memberData?.address || null,
                country: data?.country?.trim() || memberData?.userCountry || "Nigeria",
                state: resolvedState,
                lga: resolvedLga,
                branch: resolvedBranch
            }
        } else if (data) {
            // Guest or representative registration
            const effectiveName = data.name?.trim() || (data as any).contactName?.trim() || corpName || "Participant";
            const effectiveEmail = (data.email?.trim() || (data as any).contactEmail?.trim() || normalizedEmail || "").toLowerCase();
            const effectivePhone = data.phone?.trim() || (data as any).contactPhone?.trim() || null;

            if (!effectiveName || !effectiveEmail) {
                return { success: false, error: "Name and email are required" }
            }

            registrationData = {
                ...registrationData,
                name: effectiveName,
                email: effectiveEmail,
                phone: effectivePhone,
                gender: data.gender || "MALE",
                address: data.address || null,
                country: data.country || "Nigeria",
                state: data.state || null,
                lga: data.lga || null,
                branch: data.branch || null
            }
        } else {
            return { success: false, error: "Registration data required for guests" }
        }

        const [newReg] = await db.insert(programmeRegistrations).values(registrationData).$returningId()
        
        if (registrationData.status === 'REGISTERED' || registrationData.status === 'PAID' || registrationData.status === 'ATTENDED') {
            // Fetch member info for ID if exists
            const [member] = registrationData.memberId 
                ? await db.select().from(members).where(eq(members.id, registrationData.memberId)).limit(1)
                : [null]

            await sendEmail({
                to: registrationData.email,
                ...emailTemplates.programmeRegistrationReceipt(
                    registrationData.name,
                    programme.title,
                    parseFloat(registrationData.amountPaid || "0"),
                    newReg.id,
                    member?.memberId || undefined
                )
            })
        }

        return { 
            success: true, 
            registrationId: newReg.id, 
            paymentRequired: registrationData.status === 'PENDING_PAYMENT',
            amount: userAmount.toString(),
            isWaiver: !!waiverCode
        }
    } catch (e) {
        console.error("Registration Error:", e)
        return { success: false, error: "Registration failed" }
    }
}

export async function getProgrammeRegistrations(programmeId: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return []

        const [programme] = await db.select({
            id: programmes.id,
            paymentRequired: programmes.paymentRequired,
            amount: programmes.amount,
        }).from(programmes).where(eq(programmes.id, programmeId)).limit(1)

        const checkInGatekeeper = aliasedTable(users, "checkInGatekeeper")
        const checkOutGatekeeper = aliasedTable(users, "checkOutGatekeeper")
        const memberOrg = aliasedTable(organizations, "memberOrg")
        const parentLgaOrg = aliasedTable(organizations, "parentLgaOrg")
        const parentStateOrg = aliasedTable(organizations, "parentStateOrg")

        const isPaidProgramme = programme?.paymentRequired && parseFloat(programme?.amount || "0") > 0

        let whereCondition: any = eq(programmeRegistrations.programmeId, programmeId)
        if (isPaidProgramme) {
            whereCondition = and(
                eq(programmeRegistrations.programmeId, programmeId),
                or(
                    sql`CAST(${programmeRegistrations.amountPaid} AS DECIMAL(10,2)) > 0`,
                    inArray(programmeRegistrations.status, ['PAID', 'PARTIALLY_PAID', 'ATTENDED']),
                    eq(programmeRegistrations.checkInWaiver, true),
                    eq(programmeRegistrations.paymentReference, 'ADMIN_OFFLINE_BYPASS')
                )
            )
        }

        const results = await db.select({
            registration: programmeRegistrations,
            user: users,
            member: members,
            memberOrg: memberOrg,
            parentLgaOrg: parentLgaOrg,
            parentStateOrg: parentStateOrg,
            checkInBy: checkInGatekeeper.name,
            checkOutBy: checkOutGatekeeper.name,
        })
            .from(programmeRegistrations)
            .leftJoin(users, eq(programmeRegistrations.userId, users.id))
            .leftJoin(members, eq(programmeRegistrations.memberId, members.id))
            .leftJoin(memberOrg, eq(members.organizationId, memberOrg.id))
            .leftJoin(parentLgaOrg, eq(memberOrg.parentId, parentLgaOrg.id))
            .leftJoin(parentStateOrg, eq(parentLgaOrg.parentId, parentStateOrg.id))
            .leftJoin(checkInGatekeeper, eq(programmeRegistrations.checkInBy, checkInGatekeeper.id))
            .leftJoin(checkOutGatekeeper, eq(programmeRegistrations.checkOutBy, checkOutGatekeeper.id))
            .where(whereCondition)
            .orderBy(desc(programmeRegistrations.registeredAt))

        return results.map(r => {
            let resolvedBranch = r.registration.branch || ""
            let resolvedLga = r.registration.lga || ""
            let resolvedState = r.registration.state || ""

            if (r.memberOrg) {
                if (r.memberOrg.level === 'BRANCH') {
                    if (!resolvedBranch) resolvedBranch = r.memberOrg.name || ""
                    if (!resolvedLga) resolvedLga = r.memberOrg.city || r.parentLgaOrg?.name || ""
                    if (!resolvedState) resolvedState = r.memberOrg.state || r.parentStateOrg?.name || r.parentLgaOrg?.state || ""
                } else if (r.memberOrg.level === 'LOCAL_GOVERNMENT') {
                    if (!resolvedLga) resolvedLga = r.memberOrg.name || r.memberOrg.city || ""
                    if (!resolvedState) resolvedState = r.memberOrg.state || r.parentLgaOrg?.name || ""
                } else if (r.memberOrg.level === 'STATE') {
                    if (!resolvedState) resolvedState = r.memberOrg.name || r.memberOrg.state || ""
                }
            }

            return {
                ...r.registration,
                branch: resolvedBranch,
                lga: resolvedLga,
                state: resolvedState,
                user: r.user,
                member: r.member,
                checkInBy: r.checkInBy || r.registration.checkInBy,
                checkOutBy: r.checkOutBy || r.registration.checkOutBy
            }
        })
    } catch (error) {
        console.error("Fetch Registrations Error:", error)
        return []
    }
}

export async function getRegistrationDetails(registrationId: string) {
    try {
        const cleanId = registrationId.trim()
        const [result] = await db.select({
            registration: programmeRegistrations,
            programme: programmes,
            member: members,
            organization: organizations,
            user: users,
            campZone: programmeCampZones,
        })
            .from(programmeRegistrations)
            .innerJoin(programmes, eq(programmeRegistrations.programmeId, programmes.id))
            .leftJoin(members, eq(programmeRegistrations.memberId, members.id))
            .leftJoin(organizations, eq(programmes.organizationId, organizations.id))
            .leftJoin(users, eq(programmeRegistrations.userId, users.id))
            .leftJoin(programmeCampZones, eq(programmeRegistrations.campZoneId, programmeCampZones.id))
            .where(eq(programmeRegistrations.id, cleanId))
            .limit(1)

        if (!result) return null

        const securityHash = await generateSecurityHash(result.registration.id, result.registration.email)
        const tiers = await getEarlyBirdTiers(result.programme.id)

        // Resolve exact Date of Payment (Paystack payment record -> bulk group payment -> registration timestamp)
        let paymentDate: Date | null = null
        try {
            if (result.registration.paymentReference) {
                const [payRow] = await db.select({ paidAt: payments.paidAt, createdAt: payments.createdAt })
                    .from(payments)
                    .where(eq(payments.paystackRef, result.registration.paymentReference))
                    .limit(1)
                if (payRow) {
                    paymentDate = payRow.paidAt || payRow.createdAt || null
                }
            }
            if (!paymentDate && result.registration.bulkGroupId) {
                const [bg] = await db.select({
                    createdAt: bulkRegistrationGroups.createdAt,
                    paymentId: bulkRegistrationGroups.paymentId,
                    paymentRef: bulkRegistrationGroups.paymentRef,
                })
                    .from(bulkRegistrationGroups)
                    .where(eq(bulkRegistrationGroups.id, result.registration.bulkGroupId))
                    .limit(1)
                if (bg?.paymentId) {
                    const [bp] = await db.select({ paidAt: payments.paidAt, createdAt: payments.createdAt })
                        .from(payments)
                        .where(eq(payments.id, bg.paymentId))
                        .limit(1)
                    if (bp) paymentDate = bp.paidAt || bp.createdAt || null
                }
                if (!paymentDate && bg?.paymentRef) {
                    const [bp] = await db.select({ paidAt: payments.paidAt, createdAt: payments.createdAt })
                        .from(payments)
                        .where(eq(payments.paystackRef, bg.paymentRef))
                        .limit(1)
                    if (bp) paymentDate = bp.paidAt || bp.createdAt || null
                }
                if (!paymentDate && bg?.createdAt) {
                    paymentDate = bg.createdAt
                }
            }
            if (!paymentDate && (
                result.registration.status === 'PAID' ||
                result.registration.status === 'ATTENDED' ||
                result.registration.status === 'PARTIALLY_PAID' ||
                result.registration.status === 'REGISTERED' ||
                parseFloat(result.registration.amountPaid || "0") > 0
            )) {
                paymentDate = result.registration.bulkClaimedAt || result.registration.registeredAt || null
            }
        } catch (err) {
            console.error("Resolve paymentDate error:", err)
        }

        return {
            ...result.registration,
            programme: { ...result.programme, tiers },
            member: result.member,
            organization: result.organization,
            user: result.user,
            campZone: result.campZone,
            securityHash,
            paymentDate,
        }
    } catch (error) {
        console.error("Fetch Registration Details Error:", error)
        return null
    }
}

export async function lookupRegistrationForVerify(programmeId: string, query: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized", registration: null }

        const trimmed = query.trim()
        if (!trimmed) return { success: false, error: "Enter a Registration ID, email, or security key.", registration: null }

        // 1. Try direct ID match first
        const direct = await getRegistrationDetails(trimmed)
        if (direct) {
            return { success: true, registration: direct }
        }

        // 2. Try email match within this programme
        const [byEmail] = await db.select({ id: programmeRegistrations.id })
            .from(programmeRegistrations)
            .where(and(
                eq(programmeRegistrations.programmeId, programmeId),
                sql`LOWER(TRIM(${programmeRegistrations.email})) = LOWER(TRIM(${trimmed}))`
            ))
            .orderBy(desc(programmeRegistrations.registeredAt))
            .limit(1)

        if (byEmail) {
            const reg = await getRegistrationDetails(byEmail.id)
            return { success: true, registration: reg }
        }

        // 3. Try security hash (8 hex chars) or payment reference match within this programme
        const [byRef] = await db.select({ id: programmeRegistrations.id })
            .from(programmeRegistrations)
            .where(and(
                eq(programmeRegistrations.programmeId, programmeId),
                or(
                    eq(programmeRegistrations.paymentReference, trimmed),
                    like(programmeRegistrations.id, `${trimmed}%`)
                )
            ))
            .limit(1)

        if (byRef) {
            const reg = await getRegistrationDetails(byRef.id)
            return { success: true, registration: reg }
        }

        // 4. If 8-char alphanumeric security key, scan programme registrations to match HMAC hash
        if (/^[A-Fa-f0-9]{8}$/.test(trimmed)) {
            const upper = trimmed.toUpperCase()
            const rows = await db.select({ id: programmeRegistrations.id, email: programmeRegistrations.email })
                .from(programmeRegistrations)
                .where(eq(programmeRegistrations.programmeId, programmeId))
            for (const row of rows) {
                const h = await generateSecurityHash(row.id, row.email)
                if (h === upper) {
                    const reg = await getRegistrationDetails(row.id)
                    return { success: true, registration: reg }
                }
            }
        }

        return { success: false, error: "No matching registration found for this programme.", registration: null }
    } catch (error: any) {
        console.error("Lookup Registration For Verify Error:", error)
        return { success: false, error: error.message || "Lookup failed", registration: null }
    }
}

export async function getBulkDelegateTagsData(programmeId: string, selectedIds?: string[]) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) {
            return { success: false, error: "Unauthorized", programme: null, zones: [], tags: [] as any[] }
        }

        const [programme] = await db.select().from(programmes).where(eq(programmes.id, programmeId)).limit(1)
        if (!programme) {
            return { success: false, error: "Programme not found", programme: null, zones: [], tags: [] as any[] }
        }

        const zones = await db
            .select()
            .from(programmeCampZones)
            .where(eq(programmeCampZones.programmeId, programmeId))
            .orderBy(asc(programmeCampZones.sortOrder), asc(programmeCampZones.name))

        const memberOrg = aliasedTable(organizations, "tagMemberOrg")
        const parentLgaOrg = aliasedTable(organizations, "tagParentLgaOrg")
        const parentStateOrg = aliasedTable(organizations, "tagParentStateOrg")

        const cleanIds = (selectedIds || []).map((s) => s.trim()).filter(Boolean)
        const whereClause = cleanIds.length > 0
            ? and(eq(programmeRegistrations.programmeId, programmeId), inArray(programmeRegistrations.id, cleanIds))
            : eq(programmeRegistrations.programmeId, programmeId)

        const rows = await db.select({
            registration: programmeRegistrations,
            user: {
                id: users.id,
                image: users.image,
                name: users.name,
            },
            member: {
                id: members.id,
                memberId: members.memberId,
            },
            memberOrg: {
                name: memberOrg.name,
                level: memberOrg.level,
                city: memberOrg.city,
                state: memberOrg.state,
            },
            parentLgaOrg: {
                name: parentLgaOrg.name,
                state: parentLgaOrg.state,
            },
            parentStateOrg: {
                name: parentStateOrg.name,
            },
            campZone: {
                id: programmeCampZones.id,
                code: programmeCampZones.code,
                name: programmeCampZones.name,
                venueName: programmeCampZones.venueName,
                sortOrder: programmeCampZones.sortOrder,
            },
        })
            .from(programmeRegistrations)
            .leftJoin(users, eq(programmeRegistrations.userId, users.id))
            .leftJoin(members, eq(programmeRegistrations.memberId, members.id))
            .leftJoin(memberOrg, eq(members.organizationId, memberOrg.id))
            .leftJoin(parentLgaOrg, eq(memberOrg.parentId, parentLgaOrg.id))
            .leftJoin(parentStateOrg, eq(parentLgaOrg.parentId, parentStateOrg.id))
            .leftJoin(programmeCampZones, eq(programmeRegistrations.campZoneId, programmeCampZones.id))
            .where(whereClause)
            .orderBy(asc(programmeRegistrations.registeredAt), asc(programmeRegistrations.name), asc(programmeRegistrations.id))

        // Batch-fetch payment dates from payments table by paymentReference
        const refs = Array.from(
            new Set(
                rows
                    .map((r) => r.registration.paymentReference)
                    .filter((ref): ref is string => Boolean(ref && ref.trim().length > 0))
            )
        )
        const paymentDateByRef = new Map<string, Date>()
        if (refs.length > 0) {
            // Chunk in batches of 500 to keep IN clause safe
            for (let i = 0; i < refs.length; i += 500) {
                const chunk = refs.slice(i, i + 500)
                const payRows = await db
                    .select({
                        paystackRef: payments.paystackRef,
                        paidAt: payments.paidAt,
                        createdAt: payments.createdAt,
                    })
                    .from(payments)
                    .where(inArray(payments.paystackRef, chunk))
                for (const p of payRows) {
                    const dt = p.paidAt || p.createdAt
                    if (p.paystackRef && dt) {
                        paymentDateByRef.set(p.paystackRef, dt)
                    }
                }
            }
        }

        // Batch-fetch bulk group payment dates if any
        const bulkIds = Array.from(
            new Set(
                rows
                    .map((r) => r.registration.bulkGroupId)
                    .filter((id): id is string => Boolean(id))
            )
        )
        const bulkDateById = new Map<string, Date>()
        if (bulkIds.length > 0) {
            const bgRows = await db
                .select({
                    id: bulkRegistrationGroups.id,
                    createdAt: bulkRegistrationGroups.createdAt,
                    paidAt: payments.paidAt,
                })
                .from(bulkRegistrationGroups)
                .leftJoin(payments, eq(bulkRegistrationGroups.paymentId, payments.id))
                .where(inArray(bulkRegistrationGroups.id, bulkIds))
            for (const bg of bgRows) {
                const dt = bg.paidAt || bg.createdAt
                if (dt) bulkDateById.set(bg.id, dt)
            }
        }

        const tags = await Promise.all(
            rows.map(async (r) => {
                const reg = r.registration
                let resolvedBranch = reg.branch || ""
                let resolvedLga = reg.lga || ""
                let resolvedState = reg.state || ""

                if (r.memberOrg) {
                    if (r.memberOrg.level === "BRANCH") {
                        if (!resolvedBranch) resolvedBranch = r.memberOrg.name || ""
                        if (!resolvedLga) resolvedLga = r.memberOrg.city || r.parentLgaOrg?.name || ""
                        if (!resolvedState) resolvedState = r.memberOrg.state || r.parentStateOrg?.name || r.parentLgaOrg?.state || ""
                    } else if (r.memberOrg.level === "LOCAL_GOVERNMENT") {
                        if (!resolvedLga) resolvedLga = r.memberOrg.name || r.memberOrg.city || ""
                        if (!resolvedState) resolvedState = r.memberOrg.state || r.parentLgaOrg?.name || ""
                    } else if (r.memberOrg.level === "STATE") {
                        if (!resolvedState) resolvedState = r.memberOrg.name || r.memberOrg.state || ""
                    }
                }

                let paymentDate: Date | null = null
                if (reg.paymentReference && paymentDateByRef.has(reg.paymentReference)) {
                    paymentDate = paymentDateByRef.get(reg.paymentReference)!
                } else if (reg.bulkGroupId && bulkDateById.has(reg.bulkGroupId)) {
                    paymentDate = bulkDateById.get(reg.bulkGroupId)!
                } else if (
                    reg.status === "PAID" ||
                    reg.status === "ATTENDED" ||
                    reg.status === "PARTIALLY_PAID" ||
                    reg.status === "REGISTERED" ||
                    parseFloat(reg.amountPaid || "0") > 0
                ) {
                    paymentDate = reg.bulkClaimedAt || reg.registeredAt || null
                }

                const securityHash = await generateSecurityHash(reg.id, reg.email)

                return {
                    id: reg.id,
                    programmeId: reg.programmeId,
                    name: reg.name,
                    email: reg.email,
                    phone: reg.phone || "",
                    gender: reg.gender || "",
                    state: resolvedState,
                    lga: resolvedLga,
                    branch: resolvedBranch,
                    registrationTier: reg.registrationTier || "",
                    status: reg.status || "REGISTERED",
                    amountPaid: reg.amountPaid || "0.00",
                    paymentReference: reg.paymentReference || "",
                    checkInWaiver: Boolean(reg.checkInWaiver),
                    memberId: r.member?.memberId || "",
                    userImage: r.user?.image || "",
                    campZoneId: r.campZone?.id || reg.campZoneId || null,
                    campZoneCode: r.campZone?.code || "",
                    campZoneName: r.campZone?.name || "",
                    campZoneVenue: r.campZone?.venueName || "",
                    campZoneSortOrder: r.campZone?.sortOrder ?? null,
                    securityHash,
                    paymentDate: paymentDate ? new Date(paymentDate).toISOString() : null,
                    paymentDateMs: paymentDate ? new Date(paymentDate).getTime() : null,
                    registeredAt: reg.registeredAt ? new Date(reg.registeredAt).toISOString() : null,
                    registeredAtMs: reg.registeredAt ? new Date(reg.registeredAt).getTime() : null,
                }
            })
        )

        return {
            success: true,
            programme: {
                id: programme.id,
                title: programme.title,
                venue: programme.venue,
                startDate: programme.startDate ? new Date(programme.startDate).toISOString() : null,
                endDate: programme.endDate ? new Date(programme.endDate).toISOString() : null,
                amount: programme.amount,
            },
            zones: zones.map((z) => ({ id: z.id, code: z.code, name: z.name, venueName: z.venueName })),
            tags,
        }
    } catch (error: any) {
        console.error("getBulkDelegateTagsData error:", error)
        return { success: false, error: error.message || "Failed to load delegate tags", programme: null, zones: [], tags: [] as any[] }
    }
}

export async function initializeProgrammeRegistrationPayment(registrationId: string, customAmount?: number) {
    try {
        const registration = await getRegistrationDetails(registrationId)
        if (!registration) return { success: false, error: "Registration not found" }
        
        const locked = (registration as any).lockedAmount ? parseFloat((registration as any).lockedAmount) : null;
        const { total: totalAmount, ebExpiredReprice } = resolvePayableTotal({
            amount: registration.programme.amount,
            earlyBirdAmount: (registration.programme as any).earlyBirdAmount,
            earlyBirdDeadline: (registration.programme as any).earlyBirdDeadline,
            tiers: (registration.programme as any).tiers,
            lockedAmount: locked,
            lockedEarlyBirdDeadline: (registration as any).lockedEarlyBirdDeadline,
            amountPaid: registration.amountPaid,
        });
        if (totalAmount <= 0) return { success: false, error: "No payment required" }

        const paidAlready = parseFloat(registration.amountPaid || "0")
        const balance = Math.max(0, totalAmount - paidAlready)

        // Determine the actual amount to pay right now
        let currentPayAmount = totalAmount
        if (customAmount && customAmount > 0) {
            currentPayAmount = customAmount
        }

        if (currentPayAmount <= 0) return { success: false, error: "Invalid payment amount" }
        if (currentPayAmount > balance) {
            return { success: false, error: `Payment amount exceeds the remaining balance of ₦${balance}` }
        }

        // Validate minimum installment amount
        if (registration.programme.allowInstallments) {
            const minInstallmentAmount = parseFloat(registration.programme.minInstallmentAmount || "0")
            // Only validate min installment if this is NOT a full payment of the remaining balance
            if (currentPayAmount < balance && currentPayAmount < minInstallmentAmount) {
                return { success: false, error: `Minimum installment amount allowed is ₦${minInstallmentAmount}` }
            }
        }

        const response = await initializePayment({
            email: registration.email,
            amount: currentPayAmount,
            callbackUrl: `${process.env.NEXT_PUBLIC_APP_URL}/programmes/registrations/${registrationId}/verify`,
            subaccount: (registration.programme as any).paystackSubaccountCode || registration.organization?.paystackSubaccountCode || undefined,
            metadata: {
                registrationId: registrationId,
                type: "PROGRAMME_REGISTRATION",
                programmeId: registration.programmeId,
                currentPayAmount: currentPayAmount
            }
        })

        if (response.success) {
            await db.update(programmeRegistrations)
                .set({ paymentReference: response.reference })
                .where(eq(programmeRegistrations.id, registrationId))
            
            return {
                ...response,
                ...(ebExpiredReprice
                    ? { ebExpiredReprice: true as const, ebMessage: "Early-bird window ended — remaining balance charged at the normal fee." }
                    : {}),
            }
        }
        
        return { success: false, error: response.error }
    } catch (error) {
        console.error("Payment Init Error:", error)
        return { success: false, error: "Payment initialization failed" }
    }
}


export async function verifyProgrammeRegistrationPayment(registrationId: string, reference: string) {
    try {
        const cleanRef = reference.replace(/:verified$/, "").trim()
        if (!cleanRef) return { success: false, error: "Invalid payment reference" }

        // Check if this reference has ALREADY been recorded in financeTransactions (idempotency guard)
        const [existingTx] = await db.select({ id: financeTransactions.id }).from(financeTransactions)
            .where(or(
                eq(financeTransactions.metadata, cleanRef),
                like(financeTransactions.description, `%${cleanRef}%`)
            )).limit(1);

        const regDetails = await getRegistrationDetails(registrationId)
        if (!regDetails) return { success: false, error: "Registration not found" }

        const locked2 = (regDetails as any).lockedAmount ? parseFloat((regDetails as any).lockedAmount) : null;
        const { total: totalAmount } = resolvePayableTotal({
            amount: regDetails.programme.amount,
            earlyBirdAmount: (regDetails.programme as any).earlyBirdAmount,
            earlyBirdDeadline: (regDetails.programme as any).earlyBirdDeadline,
            tiers: (regDetails.programme as any).tiers,
            lockedAmount: locked2,
            lockedEarlyBirdDeadline: (regDetails as any).lockedEarlyBirdDeadline,
            amountPaid: regDetails.amountPaid,
        });
        const paidAlready = parseFloat(regDetails.amountPaid || "0")

        // If this exact transaction reference was already recorded OR registration is already verified with this ref
        if (
            existingTx ||
            (regDetails.status === 'PAID' && paidAlready >= totalAmount && ((regDetails as any).paymentReference || "").includes(`${cleanRef}:verified`)) ||
            ((regDetails as any).paymentReference || "").includes(`${cleanRef}:verified`)
        ) {
            return { success: true, alreadyVerified: true }
        }

        const response = await verifyPayment(cleanRef)
        if (response.success && response.data?.status === "success") {
            // Check if this payment was a TOGETHER_CHECKOUT
            if (response.data.metadata?.type === "TOGETHER_CHECKOUT") {
                const { verifyTogetherPayment } = await import("@/lib/actions/programme-together")
                return await verifyTogetherPayment({
                    registrationId,
                    groupId: response.data.metadata.bulkGroupId,
                    poolId: response.data.metadata.sponsorshipPoolId,
                    reference: cleanRef
                })
            }

            // Determine actual paid amount for this single registration
            const totalTxAmount = parseFloat(response.data?.amount?.toString() || "0")
            const metadataAmount = response.data.metadata?.currentPayAmount ? parseFloat(response.data.metadata.currentPayAmount.toString()) : null
            const justPaidAmount = metadataAmount && metadataAmount > 0 ? metadataAmount : Math.min(Math.max(0, totalAmount - paidAlready), totalTxAmount)

            const effectiveTarget = Math.max(totalAmount, justPaidAmount)
            const newPaidAmount = Math.min(effectiveTarget, paidAlready + justPaidAmount)
            const newStatus = newPaidAmount >= totalAmount ? 'PAID' : 'PARTIALLY_PAID'

            const existingRefs = ((regDetails as any).paymentReference || "")
                .split(",")
                .map((r: string) => r.trim())
                .filter(Boolean)
            if (!existingRefs.includes(`${cleanRef}:verified`)) {
                existingRefs.push(`${cleanRef}:verified`)
            }
            const updatedRefs = existingRefs.join(",")

            await db.update(programmeRegistrations)
                .set({ 
                    status: newStatus,
                    amountPaid: newPaidAmount.toFixed(2),
                    paymentReference: updatedRefs
                })
                .where(eq(programmeRegistrations.id, registrationId))
            
            // Insert finance transaction if fully or partially paid
            if (justPaidAmount > 0 && regDetails?.programme?.organizationId) {
                let performerId = regDetails.userId;
                if (!performerId) {
                    const [firstUser] = await db.select({ id: users.id }).from(users).orderBy(asc(users.createdAt)).limit(1);
                    performerId = firstUser?.id || "";
                }

                if (performerId) {
                    // Prevent duplicates
                    const [txCheck] = await db.select({ id: financeTransactions.id }).from(financeTransactions)
                        .where(or(
                            eq(financeTransactions.metadata, cleanRef),
                            like(financeTransactions.description, `%${cleanRef}%`)
                        )).limit(1);

                    if (!txCheck) {
                        await db.insert(financeTransactions).values({
                            organizationId: regDetails.programme.organizationId,
                            type: 'INFLOW',
                            amount: justPaidAmount.toFixed(2),
                            category: 'PROGRAMME_REGISTRATION',
                            description: `Registration payment for programme: ${regDetails.programme.title} (${cleanRef})`,
                            performedBy: performerId,
                            date: new Date(),
                            metadata: cleanRef
                        });
                    }
                }
            }

            revalidatePath(`/programmes/registrations/${registrationId}/slip`)

            // Send confirmation email
            try {
                if (regDetails) {
                    await sendEmail({
                        to: regDetails.email,
                        ...emailTemplates.programmeRegistrationReceipt(
                            regDetails.name,
                            regDetails.programme.title,
                            newPaidAmount,
                            registrationId,
                            regDetails.member?.memberId || undefined
                        )
                    })
                }
            } catch (err) {
                console.error("Failed to send programme registration email:", err)
            }
            
            return { success: true }
        }
        return { success: false, error: response.data?.status || response.error || "Payment verification failed" }
    } catch (error) {
        console.error("Payment Verify Error:", error)
        return { success: false, error: "Verification failed" }
    }
}

// --- Reporting ---

export async function submitProgrammeReport(programmeId: string, data: z.infer<typeof ReportSchema>) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        const validData = ReportSchema.parse(data)

        await db.insert(programmeReports).values({
            programmeId,
            summary: validData.summary,
            challenges: validData.challenges,
            comments: validData.comments,
            attendeesMale: validData.attendeesMale,
            attendeesFemale: validData.attendeesFemale,
            amountSpent: validData.amountSpent.toString(),
            startTime: validData.startTime || null,
            endTime: validData.endTime || null,
            lecturers: validData.lecturers || null,
            topic: validData.topic || null,
            images: validData.images || null,
            metadata: validData.metadata || null,
            submittedBy: session.user.id,
        })

        await db.update(programmes).set({ status: 'COMPLETED' }).where(eq(programmes.id, programmeId))

        revalidatePath("/dashboard/admin/programmes")
        return { success: true }
    } catch (error) {
        return { success: false, error: "Report submission failed" }
    }
}

// --- Attendance & Certificates ---

export async function markAttendance(registrationId: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        const [existing] = await db.select({
            id: programmeRegistrations.id,
            programmeId: programmeRegistrations.programmeId,
            checkInTime: programmeRegistrations.checkInTime,
        })
            .from(programmeRegistrations)
            .where(eq(programmeRegistrations.id, registrationId))
            .limit(1)

        if (!existing) return { success: false, error: "Registration not found" }

        const now = new Date()
        await db.update(programmeRegistrations).set({
            status: 'ATTENDED',
            checkInTime: existing.checkInTime || now,
            checkInBy: session.user.id,
        }).where(eq(programmeRegistrations.id, registrationId))

        revalidatePath("/dashboard/admin/programmes")
        revalidatePath(`/dashboard/admin/programmes/${existing.programmeId}/registrations`)
        return { success: true, checkInTime: existing.checkInTime || now }
    } catch (e) {
        return { success: false, error: "Failed to mark attendance" }
    }
}

export async function getUserRegistrations() {
    const session = await getServerSession()
    if (!session?.user?.id) return []

    const results = await db.select({
        registration: programmeRegistrations,
        programme: programmes,
        org: organizations
    })
        .from(programmeRegistrations)
        .leftJoin(programmes, eq(programmeRegistrations.programmeId, programmes.id))
        .leftJoin(organizations, eq(programmes.organizationId, organizations.id))
        .where(eq(programmeRegistrations.userId, session.user.id))
        .orderBy(desc(programmes.startDate))

    return results.map(r => ({
        ...r.registration,
        programme: r.programme ? { ...r.programme, organization: r.org } : null
    }))
}

export async function deleteProgramme(programmeId: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        // Optional: Check permissions (e.g. only Admin or Creator)

        await db.delete(financeBudgets).where(eq(financeBudgets.programmeId, programmeId))
        await db.delete(programmes).where(eq(programmes.id, programmeId))

        revalidatePath("/dashboard/admin/programmes")
        return { success: true }
    } catch (error) {
        console.error("Delete Programme Error:", error)
        return { success: false, error: "Failed to delete programme" }
    }
}

export async function postponeProgramme(programmeId: string, newDate?: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        const updateObj: any = { status: 'POSTPONED' }
        if (newDate) {
            updateObj.startDate = new Date(newDate)
        }

        await db.update(programmes).set(updateObj).where(eq(programmes.id, programmeId))

        revalidatePath("/dashboard/admin/programmes")
        return { success: true }
    } catch (error) {
        console.error("Postpone Programme Error:", error)
        return { success: false, error: "Failed to postpone programme" }
    }
}

export async function cancelProgramme(programmeId: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        await db.update(programmes).set({ status: 'CANCELLED' }).where(eq(programmes.id, programmeId))

        revalidatePath("/dashboard/admin/programmes")
        return { success: true }
    } catch (error) {
        console.error("Cancel Programme Error:", error)
        return { success: false, error: "Failed to cancel programme" }
    }
}


export async function updateProgramme(programmeId: string, data: Partial<z.infer<typeof ProgrammeSchema>>, applyToSeries?: boolean) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        const validData = ProgrammeSchema.partial().parse(data)

        const [current] = await db.select().from(programmes).where(eq(programmes.id, programmeId))
        if (!current) return { success: false, error: "Programme not found" }

        // Validate phased early bird windows early when supplied
        if ((validData as any).earlyBirdTiers !== undefined) {
            const tierCheck = await validateEarlyBirdTiers((validData as any).earlyBirdTiers)
            if (!tierCheck.valid) return { success: false, error: tierCheck.error }
        }

        // Determine if this is a re-submission
        let newStatus = current.status
        let rejectionReason = current.rejectionReason

        if (current.status === 'REJECTED') {
            // Fetch organization level to determine re-submission status
            const [org] = await db.select().from(organizations).where(eq(organizations.id, current.organizationId))
            if (org) {
                if (org.level === 'BRANCH' || org.level === 'LOCAL_GOVERNMENT') {
                    newStatus = 'PENDING_STATE'
                } else if (org.level === 'STATE') {
                    newStatus = 'PENDING_NATIONAL'
                } else if (org.level === 'NATIONAL') {
                    newStatus = 'APPROVED'
                }
            }
            rejectionReason = null // Clear reason on re-submission
        }

        let finalOfficeId: string | null = null
        if (validData.organizingOfficeId && validData.organizingOfficeId !== "none") {
            const officeExists = await db.select({ id: offices.id }).from(offices).where(eq(offices.id, validData.organizingOfficeId)).limit(1)
            if (officeExists.length > 0) {
                finalOfficeId = validData.organizingOfficeId
            }
        }

        let finalOfficialId: string | null = null
        if (validData.organizingOfficialId && validData.organizingOfficialId !== "none") {
            const officialExists = await db.select({ id: officials.id }).from(officials).where(eq(officials.id, validData.organizingOfficialId)).limit(1)
            if (officialExists.length > 0) {
                finalOfficialId = validData.organizingOfficialId
            }
        }

        // Per-programme payment routing: (re)create subaccount if bank details supplied or changed
        let resolvedSubaccountCode: string | null | undefined = undefined
        const incomingBank = {
            bankName: validData.progBankName ?? null,
            bankCode: validData.progBankCode ?? null,
            accountNumber: validData.progBankAccountNumber ?? null,
            accountName: validData.progBankAccountName ?? null,
        }
        const bankSupplied = !!(incomingBank.bankCode && incomingBank.accountNumber)
        const bankChanged = bankSupplied && (
            incomingBank.bankCode !== current.progBankCode ||
            incomingBank.accountNumber !== current.progBankAccountNumber
        )
        if (bankSupplied && (bankChanged || !current.paystackSubaccountCode)) {
            try {
                const result = await createPaystackSubaccount({
                    business_name: incomingBank.accountName || `${current.title} — payments`,
                    settlement_bank: incomingBank.bankCode!,
                    account_number: incomingBank.accountNumber!,
                    percentage_charge: 0,
                    description: `Programme payment destination for ${current.title}`,
                })
                if (result.success && (result as any).data?.subaccount_code) {
                    resolvedSubaccountCode = (result as any).data.subaccount_code
                }
            } catch (e) {
                console.error("Programme subaccount creation failed:", e)
            }
        }
        if (validData.progBankCode === null && current.paystackSubaccountCode) {
            // Routing switched back to the organization default
            resolvedSubaccountCode = null
        }

        const updatePayload: any = {
            title: validData.title,
            description: validData.description,
            venue: validData.venue,
            startDate: validData.startDate,
            endDate: validData.endDate,
            time: validData.time,
            targetAudience: validData.targetAudience,
            paymentRequired: validData.paymentRequired,
            allowInstallments: validData.allowInstallments,
            minInstallmentAmount: validData.minInstallmentAmount !== undefined ? validData.minInstallmentAmount.toString() : undefined,
            amount: validData.amount !== undefined ? validData.amount.toString() : undefined,
            earlyBirdAmount: (validData as any).earlyBirdAmount !== undefined ? ((validData as any).earlyBirdAmount != null ? Number((validData as any).earlyBirdAmount).toFixed(2) : null) : undefined,
            earlyBirdDeadline: (validData as any).earlyBirdDeadline !== undefined ? ((validData as any).earlyBirdDeadline ? new Date((validData as any).earlyBirdDeadline) : null) : undefined,
            organizingOfficeId: finalOfficeId,
            organizingOfficialId: finalOfficialId,
            format: validData.format,
            meetingUrl: validData.meetingUrl,
            frequency: validData.frequency,
            rruleString: validData.rruleString,
            recurrenceType: validData.recurrenceType,
            weekDay: validData.weekDay ?? null,
            weekOrdinal: validData.weekOrdinal ?? null,
            budget: validData.budget !== undefined ? validData.budget.toString() : undefined,
            objectives: validData.objectives,
            committee: validData.committee,
            status: newStatus,
            rejectionReason,
            hasCertificate: validData.hasCertificate,
            certTemplateType: validData.certTemplateType,
            certTmcSignature: validData.certTmcSignature,
            certTmcSignatory: validData.certTmcSignatory,
            certPartnerName: validData.certPartnerName,
            certPartnerLogo: validData.certPartnerLogo,
            certPartnerSignature: validData.certPartnerSignature,
            certPartnerSignatory: validData.certPartnerSignatory,
            isRecurringAdmin: validData.isRecurringAdmin,
            flyerUrl: validData.flyerUrl !== undefined ? validData.flyerUrl : current.flyerUrl,
            pricingTiers: validData.pricingTiers !== undefined ? JSON.parse(JSON.stringify(validData.pricingTiers)) : current.pricingTiers,
            progBankName: validData.progBankName !== undefined ? validData.progBankName : current.progBankName,
            progBankCode: validData.progBankCode !== undefined ? validData.progBankCode : current.progBankCode,
            progBankAccountNumber: validData.progBankAccountNumber !== undefined ? validData.progBankAccountNumber : current.progBankAccountNumber,
            progBankAccountName: validData.progBankAccountName !== undefined ? validData.progBankAccountName : current.progBankAccountName,
            ...(resolvedSubaccountCode !== undefined ? { paystackSubaccountCode: resolvedSubaccountCode } : {}),
            updatedAt: new Date()
        };

        if (applyToSeries && current.seriesId) {
            await db.update(programmes).set(updatePayload)
                .where(and(
                    eq(programmes.seriesId, current.seriesId),
                    sql`${programmes.startDate} >= ${current.startDate}`
                ));
            
            if (validData.budget !== undefined) {
                const affectedProgrammes = await db.select({ id: programmes.id })
                    .from(programmes)
                    .where(and(
                        eq(programmes.seriesId, current.seriesId),
                        sql`${programmes.startDate} >= ${current.startDate}`
                    ));
                
                const affectedIds = affectedProgrammes.map(p => p.id);
                if (affectedIds.length > 0) {
                     await db.update(financeBudgets)
                         .set({ totalAmount: validData.budget.toString() })
                         .where(inArray(financeBudgets.programmeId, affectedIds));
                }
            }
        } else {
            await db.update(programmes).set(updatePayload).where(eq(programmes.id, programmeId));
            
            if (validData.budget !== undefined) {
                await db.update(financeBudgets)
                    .set({ totalAmount: validData.budget.toString() })
                    .where(eq(financeBudgets.programmeId, programmeId));
            }
        }

        // Replace phased early bird windows when supplied (series-wide when applyToSeries)
        if ((validData as any).earlyBirdTiers !== undefined) {
            let tierProgrammeIds = [programmeId]
            if (applyToSeries && current.seriesId) {
                const seriesRows = await db.select({ id: programmes.id })
                    .from(programmes)
                    .where(and(
                        eq(programmes.seriesId, current.seriesId),
                        sql`${programmes.startDate} >= ${current.startDate}`
                    ))
                tierProgrammeIds = seriesRows.map(p => p.id)
            }
            const ebTiers = (((validData as any).earlyBirdTiers || []) as any[]).filter((t: any) => Number(String(t.amount).replace(/,/g, "")) > 0)
            for (const pid of tierProgrammeIds) {
                await db.delete(programmeEarlyBirdTiers).where(eq(programmeEarlyBirdTiers.programmeId, pid))
                if (ebTiers.length > 0) {
                    await db.insert(programmeEarlyBirdTiers).values(
                        ebTiers.map((t: any, i: number) => ({
                            id: uuidv4(),
                            programmeId: pid,
                            label: t.label?.toString().slice(0, 100) || `Early bird ${i + 1}`,
                            startAt: t.startAt ? new Date(t.startAt) : null,
                            endAt: t.endAt ? new Date(t.endAt) : null,
                            amount: Number(String(t.amount).replace(/,/g, "")).toFixed(2),
                            sortOrder: i,
                            createdAt: new Date(),
                            updatedAt: new Date(),
                        }))
                    )
                }
            }
        }

        revalidatePath("/dashboard/admin/programmes")
        return { success: true }
    } catch (error: any) {
        console.error("Update Programme Error:", error)
        if (error instanceof z.ZodError) {
            return { success: false, error: "Validation Error: " + error.issues.map(e => `${e.path.join('.')}: ${e.message}`).join(', ') }
        }
        return { success: false, error: error.message || "Failed to update programme" }
    }
}

export async function deleteProgrammeRegistration(registrationId: string) {
    try {
        await db.delete(programmeRegistrations).where(eq(programmeRegistrations.id, registrationId))
        revalidatePath(`/dashboard/admin/programmes`)
        return { success: true }
    } catch (error) {
        console.error("Delete Registration Error:", error)
        return { success: false, error: "Failed to delete registration" }
    }
}

export async function deleteAllProgrammeRegistrations(programmeId: string) {
    try {
        await db.delete(programmeRegistrations).where(eq(programmeRegistrations.programmeId, programmeId))
        revalidatePath(`/dashboard/admin/programmes`)
        return { success: true }
    } catch (error) {
        console.error("Delete All Registrations Error:", error)
        return { success: false, error: "Failed to delete all registrations" }
    }
}

export async function syncAllProgrammePayments(programmeId: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        let successCount = 0

        // 1. Fetch pending registrations with a payment reference
        const pending = await db.select()
            .from(programmeRegistrations)
            .where(and(
                eq(programmeRegistrations.programmeId, programmeId),
                sql`${programmeRegistrations.paymentReference} IS NOT NULL`,
                or(
                    eq(programmeRegistrations.status, 'PENDING_PAYMENT'),
                    eq(programmeRegistrations.status, 'REGISTERED'),
                    eq(programmeRegistrations.amountPaid, '0.00'),
                    isNull(programmeRegistrations.amountPaid)
                )
            ))

        for (const reg of pending) {
            if (!reg.paymentReference) continue
            // Skip bypass references
            if (reg.paymentReference === 'ADMIN_OFFLINE_BYPASS' || reg.paymentReference.startsWith('MANUAL_')) continue

            try {
                const res = await verifyProgrammeRegistrationPayment(reg.id, reg.paymentReference)
                if (res.success && !(res as any).alreadyVerified && !(res as any).already) {
                    successCount++
                }
            } catch (err) {
                console.error(`Error verifying registration ${reg.id}:`, err)
            }
        }

        // 2. Sync pending sponsorship pools
        try {
            const pendingPools = await db.select()
                .from(programmeSponsorshipPools)
                .where(and(
                    eq(programmeSponsorshipPools.programmeId, programmeId),
                    sql`${programmeSponsorshipPools.paymentRef} IS NOT NULL`,
                    or(
                        eq(programmeSponsorshipPools.status, 'PENDING' as any),
                        isNull(programmeSponsorshipPools.status)
                    )
                ))

            if (pendingPools.length > 0) {
                const { verifySponsorshipPayment } = await import("@/lib/actions/programme-sponsorship")
                for (const pool of pendingPools) {
                    if (!pool.paymentRef) continue
                    try {
                        const res = await verifySponsorshipPayment(pool.id, pool.paymentRef)
                        if (res.success && !res.alreadyPaid) {
                            successCount++
                        }
                    } catch (err) {
                        console.error(`Error syncing pool ${pool.id}:`, err)
                    }
                }
            }
        } catch (e) {
            console.error("Pool sync query error:", e)
        }

        // 3. Sync pending bulk groups
        try {
            const pendingBulk = await db.select()
                .from(bulkRegistrationGroups)
                .where(and(
                    eq(bulkRegistrationGroups.programmeId, programmeId),
                    sql`${bulkRegistrationGroups.paymentRef} IS NOT NULL`,
                    or(
                        eq(bulkRegistrationGroups.status, 'PENDING' as any),
                        isNull(bulkRegistrationGroups.status)
                    )
                ))

            if (pendingBulk.length > 0) {
                const { verifyBulkPayment } = await import("@/lib/actions/programme-bulk")
                for (const bg of pendingBulk) {
                    if (!bg.paymentRef) continue
                    try {
                        const res = await verifyBulkPayment(bg.id, bg.paymentRef)
                        if (res.success && !res.alreadyPaid) {
                            successCount++
                        }
                    } catch (err) {
                        console.error(`Error syncing bulk group ${bg.id}:`, err)
                    }
                }
            }
        } catch (e) {
            console.error("Bulk sync query error:", e)
        }

        // 4. Activate any beneficiary registrations under PAID pools & bulk groups
        try {
            const paidPools = await db.select()
                .from(programmeSponsorshipPools)
                .where(and(
                    eq(programmeSponsorshipPools.programmeId, programmeId),
                    eq(programmeSponsorshipPools.status, 'PAID' as any)
                ))

            for (const pool of paidPools) {
                await db.update(programmeRegistrations).set({
                    status: 'PAID' as any,
                    amountPaid: pool.amountPerSeat as any,
                    paymentReference: pool.paymentRef || undefined
                } as any).where(and(
                    eq(programmeRegistrations.sponsorPoolId, pool.id),
                    ne(programmeRegistrations.status, 'PAID' as any),
                    ne(programmeRegistrations.status, 'ATTENDED' as any)
                ))
            }
        } catch (e) {
            console.error("Pool beneficiary activation error:", e)
        }

        revalidatePath(`/dashboard/admin/programmes/${programmeId}/registrations`)
        revalidatePath(`/dashboard/admin/programmes/${programmeId}/analytics`)
        return { 
            success: true, 
            count: successCount, 
            message: `Reconciliation complete. Successfully synced and updated ${successCount} record(s).` 
        }
    } catch (error) {
        console.error("Sync Payments Error:", error)
        return { success: false, error: "Failed to sync payments" }
    }
}

export async function toggleCheckInWaiver(registrationId: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        const [reg] = await db.select().from(programmeRegistrations).where(eq(programmeRegistrations.id, registrationId)).limit(1)
        if (!reg) return { success: false, error: "Registration not found" }

        await db.update(programmeRegistrations)
            .set({ checkInWaiver: !reg.checkInWaiver })
            .where(eq(programmeRegistrations.id, registrationId))

        revalidatePath(`/dashboard/admin/programmes`)
        return { success: true, checkInWaiver: !reg.checkInWaiver }
    } catch (error) {
        console.error("Toggle CheckIn Waiver Error:", error)
        return { success: false, error: "Failed to toggle check-in waiver" }
    }
}

export async function sendCertificatesAction(programmeId: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        // Fetch programme details
        const [programme] = await db.select()
            .from(programmes)
            .where(eq(programmes.id, programmeId))
            .limit(1)

        if (!programme) return { success: false, error: "Programme not found" }

        // Fetch all attended participants who haven't been sent certificates yet (optional)
        // For simplicity, we'll send to all 'ATTENDED' participants
        const participants = await db.select()
            .from(programmeRegistrations)
            .where(and(
                eq(programmeRegistrations.programmeId, programmeId),
                eq(programmeRegistrations.status, 'ATTENDED')
            ))

        if (participants.length === 0) {
            return { success: false, error: "No attended participants found to send certificates to." }
        }

        let sentCount = 0
        for (const part of participants) {
            if (!part.email) continue

            const emailContent = emailTemplates.programmeCertificateThankYou(
                part.name,
                programme.title,
                part.id
            )

            await sendEmail({
                to: part.email,
                ...emailContent
            })
            sentCount++
        }

        return { 
            success: true, 
            message: `Successfully queued/sent certificates to ${sentCount} participants.` 
        }
    } catch (error) {
        console.error("Send Certificates Error:", error)
        return { success: false, error: "Failed to send certificates" }
    }
}

import { programmeMessages } from "@/lib/db/schema"

export async function sendProgrammeMessage(programmeId: string, content: string, isAnnouncement: boolean = false) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const isAdmin = session.user.isSuperAdmin || 
                        session.user.roles?.some((r: any) => r.code === 'ADMIN' || r.jurisdictionLevel !== 'MEMBER') ||
                        !!session.user.officialId

        // Verify registration if not announcement and not admin
        if (!isAnnouncement && !isAdmin) {
            const [reg] = await db.select().from(programmeRegistrations)
                .where(and(
                    eq(programmeRegistrations.programmeId, programmeId),
                    eq(programmeRegistrations.userId, session.user.id)
                )).limit(1)
            
            if (!reg) return { success: false, error: "You must be registered to participate in the group" }
        }

        // Only admins can send announcements
        if (isAnnouncement && !isAdmin) {
            return { success: false, error: "Only administrators can post announcements" }
        }

        await db.insert(programmeMessages).values({
            programmeId,
            userId: session.user.id,
            content,
            isAnnouncement
        })

        // Generate notifications for registered participants
        try {
            const regs = await db.select().from(programmeRegistrations)
                .where(eq(programmeRegistrations.programmeId, programmeId))

            const notificationList = regs
                .filter(r => r.userId && r.userId !== session.user.id)
                .map(r => ({
                    userId: r.userId!,
                    title: isAnnouncement ? "New Programme Announcement" : "New Lounge Message",
                    message: content.substring(0, 50) + (content.length > 50 ? "..." : ""),
                    actionUrl: `/dashboard/programmes/${programmeId}/group`,
                    isRead: false,
                    createdAt: new Date(),
                    updatedAt: new Date()
                }))

            if (notificationList.length > 0) {
                await db.insert(notifications).values(notificationList)
            }
        } catch (err) {
            console.error("Failed to generate in-app notifications:", err)
        }

        revalidatePath(`/dashboard/programmes/${programmeId}/group`)
        return { success: true }
    } catch (error) {
        console.error("Send Message Error:", error)
        return { success: false, error: "Failed to send message" }
    }
}

export async function getProgrammeMessages(programmeId: string) {
    try {
        const results = await db.select({
            id: programmeMessages.id,
            content: programmeMessages.content,
            createdAt: programmeMessages.createdAt,
            isAnnouncement: programmeMessages.isAnnouncement,
            user: {
                name: users.name,
                image: users.image
            }
        })
        .from(programmeMessages)
        .innerJoin(users, eq(programmeMessages.userId, users.id))
        .where(eq(programmeMessages.programmeId, programmeId))
        .orderBy(asc(programmeMessages.createdAt))

        return results
    } catch (error) {
        console.error("Get Messages Error:", error)
        return []
    }
}

export async function sendSelectedCertificatesAction(registrationIds: string[]) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        if (registrationIds.length === 0) return { success: false, error: "No registrations selected" }

        const registrations = await db.select({
            id: programmeRegistrations.id,
            name: programmeRegistrations.name,
            email: programmeRegistrations.email,
            status: programmeRegistrations.status,
            programmeTitle: programmes.title,
            programmeId: programmeRegistrations.programmeId
        })
        .from(programmeRegistrations)
        .innerJoin(programmes, eq(programmeRegistrations.programmeId, programmes.id))
        .where(inArray(programmeRegistrations.id, registrationIds))

        const programmeIds = [...new Set(registrations.map(r => r.programmeId))]
        let materialsList: any[] = []
        if (programmeIds.length > 0) {
            materialsList = await db.select().from(programmeMaterials).where(inArray(programmeMaterials.programmeId, programmeIds))
        }

        let sentCount = 0
        for (const reg of registrations) {
            if (reg.status !== 'ATTENDED' || !reg.email) continue

            const emailContent = emailTemplates.programmeCertificateThankYou(
                reg.name,
                reg.programmeTitle,
                reg.id,
                materialsList.filter(m => m.programmeId === reg.programmeId)
            )

            await sendEmail({
                to: reg.email,
                ...emailContent
            })
            sentCount++
        }

        return { success: true, count: sentCount }
    } catch (error) {
        console.error("Send Selected Certificates Error:", error)
        return { success: false, error: "Failed to send certificates" }
    }
}

export async function addProgrammeMaterial(data: { programmeId: string; title: string; url: string; fileType: string }) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Authentication required" }

    try {
        await db.insert(programmeMaterials).values({
            id: uuidv4(),
            programmeId: data.programmeId,
            title: data.title,
            url: data.url,
            fileType: data.fileType || "DOCUMENT",
            uploadedBy: session.user.id,
            createdAt: new Date()
        })
        revalidatePath(`/dashboard/admin/programmes`)
        revalidatePath(`/dashboard/admin/programmes/${data.programmeId}/registrations`)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function getProgrammeMaterials(programmeId: string) {
    try {
        return await db.select().from(programmeMaterials).where(eq(programmeMaterials.programmeId, programmeId))
    } catch (error) {
        return []
    }
}

export async function deleteProgrammeMaterial(materialId: string, programmeId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Authentication required" }

    try {
        await db.delete(programmeMaterials).where(eq(programmeMaterials.id, materialId))
        revalidatePath(`/dashboard/admin/programmes/${programmeId}`)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}



export async function generateWaiverLink(programmeId: string) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const [programme] = await db.select().from(programmes).where(eq(programmes.id, programmeId)).limit(1)
        if (!programme) return { success: false, error: "Programme not found" }

        let waiverCode = programme.waiverCode
        if (!waiverCode) {
            waiverCode = crypto.randomBytes(12).toString("hex").toUpperCase()
            await db.update(programmes).set({ waiverCode }).where(eq(programmes.id, programmeId))
        }

        const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://tmcng.net"
        const url = `${appUrl}/programmes/${programmeId}/register?waiver=${waiverCode}`

        return { success: true, url, waiverCode }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function bulkAdminEnrollAction(programmeId: string, participants: any[]) {
    const session = await getServerSession()
    if (!session?.user?.id) return { success: false, error: "Unauthorized" }

    try {
        const [programme] = await db.select().from(programmes).where(eq(programmes.id, programmeId)).limit(1)
        if (!programme) return { success: false, error: "Programme not found" }

        const now = new Date()
        let enrolledCount = 0

        for (const p of participants) {
            // Check if participant is a member (by ID, UserID, or Email)
            let memberId = null
            let userId = null
            
            if (p.memberId) {
                const [member] = await db.select().from(members).where(eq(members.id, p.memberId)).limit(1)
                if (member) {
                    memberId = member.id
                    userId = member.userId
                }
            } else if (p.userId) {
                const [member] = await db.select().from(members).where(eq(members.userId, p.userId)).limit(1)
                if (member) {
                    memberId = member.id
                    userId = member.userId
                } else {
                    userId = p.userId
                }
            } else if (p.email) {
                const [user] = await db.select().from(users).where(eq(users.email, p.email)).limit(1)
                if (user) {
                    userId = user.id
                    const [member] = await db.select().from(members).where(eq(members.userId, user.id)).limit(1)
                    if (member) memberId = member.id
                }
            }

            // Check existing registration
            const [existing] = await db.select().from(programmeRegistrations)
                .where(and(
                    eq(programmeRegistrations.programmeId, programmeId),
                    eq(programmeRegistrations.email, p.email)
                )).limit(1)

            if (existing) {
                if (existing.status !== 'ATTENDED') {
                    await db.update(programmeRegistrations).set({
                        status: 'ATTENDED',
                        amountPaid: programme.amount || "0.00",
                        paymentReference: 'ADMIN_OFFLINE_BYPASS',
                        checkInTime: programme.startDate || now
                    }).where(eq(programmeRegistrations.id, existing.id))
                    enrolledCount++
                }
                continue
            }

            let memberBranch: string | null = null
            let memberLga: string | null = null
            let memberState: string | null = null
            if (memberId) {
                const [mOrg] = await db.select({
                    name: organizations.name,
                    city: organizations.city,
                    state: organizations.state,
                    level: organizations.level,
                    parentId: organizations.parentId
                })
                .from(members)
                .innerJoin(organizations, eq(members.organizationId, organizations.id))
                .where(eq(members.id, memberId))
                .limit(1)

                if (mOrg) {
                    if (mOrg.level === 'BRANCH') {
                        memberBranch = mOrg.name
                        memberLga = mOrg.city
                        memberState = mOrg.state
                        if ((!memberLga || !memberState) && mOrg.parentId) {
                            const [pOrg] = await db.select({ name: organizations.name, city: organizations.city, state: organizations.state, parentId: organizations.parentId }).from(organizations).where(eq(organizations.id, mOrg.parentId)).limit(1)
                            if (pOrg) {
                                if (!memberLga) memberLga = pOrg.name || pOrg.city
                                if (!memberState) {
                                    if (pOrg.parentId) {
                                        const [gp] = await db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, pOrg.parentId)).limit(1)
                                        memberState = gp?.name || pOrg.state
                                    } else {
                                        memberState = pOrg.state
                                    }
                                }
                            }
                        }
                    } else if (mOrg.level === 'LOCAL_GOVERNMENT') {
                        memberLga = mOrg.name
                        memberState = mOrg.state
                    } else if (mOrg.level === 'STATE') {
                        memberState = mOrg.name
                    }
                }
            }

            // Create new registration
            await db.insert(programmeRegistrations).values({
                id: uuidv4(),
                programmeId,
                userId,
                memberId,
                name: p.name,
                email: p.email,
                phone: p.phone || null,
                gender: p.gender || 'MALE',
                state: memberState,
                lga: memberLga,
                branch: memberBranch,
                status: 'ATTENDED',
                amountPaid: programme.amount || "0.00",
                paymentReference: 'ADMIN_OFFLINE_BYPASS',
                checkInTime: programme.startDate || now,
                registeredAt: now
            })
            enrolledCount++
        }

        revalidatePath(`/dashboard/admin/programmes/${programmeId}/registrations`)
        revalidatePath("/dashboard/admin/programmes")
        
        return { success: true, count: enrolledCount }
    } catch (error: any) {
        console.error("Bulk Enroll Error:", error)
        return { success: false, error: error.message }
    }
}

export async function getProgrammeDetailsAction(id: string) {
    try {
        let [programme] = await db.select({
            id: programmes.id,
            title: programmes.title,
            description: programmes.description,
            startDate: programmes.startDate,
            endDate: programmes.endDate,
            amount: programmes.amount,
            earlyBirdAmount: programmes.earlyBirdAmount,
            earlyBirdDeadline: programmes.earlyBirdDeadline,
            paymentRequired: programmes.paymentRequired,
            waiverCode: programmes.waiverCode,
            pricingTiers: programmes.pricingTiers,
            allowInstallments: programmes.allowInstallments,
            minInstallmentAmount: programmes.minInstallmentAmount
        }).from(programmes).where(eq(programmes.id, id)).limit(1)
        
        if (!programme && id) {
            const rawSlug = decodeURIComponent(id).trim()
            const searchPattern = `%${rawSlug.toLowerCase()}%`
            const results = await db.select({
                id: programmes.id,
                title: programmes.title,
                description: programmes.description,
                startDate: programmes.startDate,
                endDate: programmes.endDate,
                amount: programmes.amount,
                earlyBirdAmount: programmes.earlyBirdAmount,
                earlyBirdDeadline: programmes.earlyBirdDeadline,
                paymentRequired: programmes.paymentRequired,
                waiverCode: programmes.waiverCode,
                pricingTiers: programmes.pricingTiers,
                allowInstallments: programmes.allowInstallments,
                minInstallmentAmount: programmes.minInstallmentAmount
            }).from(programmes).where(
                or(
                    sql`LOWER(${programmes.title}) LIKE ${searchPattern}`,
                    sql`LOWER(REPLACE(${programmes.title}, ' ', '')) LIKE ${searchPattern}`
                )
            ).orderBy(desc(programmes.startDate)).limit(1)
            if (results.length > 0) {
                programme = results[0]
            }
        }

        if (!programme) return { success: false, error: "Programme not found" }
        const session = await getServerSession()
        const entitlement = await getEntitlementForProgramme(programme, session)
        
        let existingRegistration: any = null
        if (session?.user?.id) {
            const [reg] = await db.select({
                id: programmeRegistrations.id,
                status: programmeRegistrations.status,
                amountPaid: programmeRegistrations.amountPaid,
                lockedAmount: programmeRegistrations.lockedAmount,
                checkInWaiver: programmeRegistrations.checkInWaiver,
            }).from(programmeRegistrations).where(and(
                eq(programmeRegistrations.programmeId, programme.id),
                eq(programmeRegistrations.userId, session.user.id)
            )).limit(1)
            existingRegistration = reg || null
        }
        
        return { success: true, programme: { ...programme, entitlement }, existingRegistration }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function checkEmailEntitlementAction(programmeId: string, email: string) {
    try {
        let [programme] = await db.select({
            id: programmes.id,
            title: programmes.title,
            amount: programmes.amount,
            earlyBirdAmount: programmes.earlyBirdAmount,
            earlyBirdDeadline: programmes.earlyBirdDeadline,
            paymentRequired: programmes.paymentRequired,
            waiverCode: programmes.waiverCode,
            pricingTiers: programmes.pricingTiers,
        }).from(programmes).where(eq(programmes.id, programmeId)).limit(1)

        if (!programme && programmeId) {
            const rawSlug = decodeURIComponent(programmeId).trim()
            const searchPattern = `%${rawSlug.toLowerCase()}%`
            const results = await db.select({
                id: programmes.id,
                title: programmes.title,
                amount: programmes.amount,
                earlyBirdAmount: programmes.earlyBirdAmount,
                earlyBirdDeadline: programmes.earlyBirdDeadline,
                paymentRequired: programmes.paymentRequired,
                waiverCode: programmes.waiverCode,
                pricingTiers: programmes.pricingTiers,
            }).from(programmes).where(
                or(
                    sql`LOWER(${programmes.title}) LIKE ${searchPattern}`,
                    sql`LOWER(REPLACE(${programmes.title}, ' ', '')) LIKE ${searchPattern}`
                )
            ).orderBy(desc(programmes.startDate)).limit(1)
            if (results.length > 0) {
                programme = results[0]
                programmeId = programme.id
            }
        }

        if (!programme) return { success: false, error: "Programme not found" }
        const session = await getServerSession()
        const entitlement = await getEntitlementForProgramme(programme, session, email)

        const cleanEmail = email.trim().toLowerCase()
        const variants = [cleanEmail]
        if (cleanEmail.includes("bamgbala")) variants.push(cleanEmail.replace(/bamgbala/g, "bangbala"))
        if (cleanEmail.includes("bangbala")) variants.push(cleanEmail.replace(/bangbala/g, "bamgbala"))

        let memberDetails: any = null
        let existingRegistration: any = null

        const [matchedUser] = await db.select({
            id: users.id,
            name: users.name,
            phone: users.phone,
        }).from(users).where(or(...variants.map(e => sql`LOWER(${users.email}) = ${e}`))).limit(1)

        const targetUserId = matchedUser?.id || (session?.user as any)?.id

        if (targetUserId) {
            const [memberOrg] = await db.select({
                state: organizations.state,
                city: organizations.city,
                name: organizations.name,
            })
            .from(members)
            .innerJoin(organizations, eq(members.organizationId, organizations.id))
            .where(eq(members.userId, targetUserId))
            .limit(1)

            if (matchedUser || memberOrg) {
                memberDetails = {
                    name: matchedUser?.name || null,
                    phone: matchedUser?.phone || null,
                    state: memberOrg?.state || null,
                    lga: memberOrg?.city || null,
                    branch: memberOrg?.name || null
                }
            }
        }

        // Check if already registered
        const [reg] = await db.select({
            id: programmeRegistrations.id,
            status: programmeRegistrations.status,
            amountPaid: programmeRegistrations.amountPaid,
            lockedAmount: programmeRegistrations.lockedAmount,
            checkInWaiver: programmeRegistrations.checkInWaiver,
        }).from(programmeRegistrations).where(and(
            eq(programmeRegistrations.programmeId, programmeId),
            or(
                targetUserId ? eq(programmeRegistrations.userId, targetUserId) : sql`0=1`,
                or(...variants.map(e => sql`LOWER(${programmeRegistrations.email}) = ${e}`))
            )
        )).limit(1)

        if (reg) existingRegistration = reg

        return { success: true, entitlement, memberDetails, existingRegistration }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}
