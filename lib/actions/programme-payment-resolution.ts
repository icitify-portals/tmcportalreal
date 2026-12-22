"use server"

import axios from "axios"
import crypto from "crypto"
import { v4 as uuidv4 } from "uuid"
import { revalidatePath } from "next/cache"
import { eq, and, desc, asc, inArray, sql } from "drizzle-orm"
import { db } from "@/lib/db"
import {
    programmes,
    programmeRegistrations,
    programmeCampZones,
    bulkRegistrationGroups,
    programmeSponsorshipPools,
    programmePaymentResolutions,
    payments,
    users,
    members,
} from "@/lib/db/schema"
import { getServerSession } from "@/lib/session"
import { emailBulkClaimLinks } from "@/lib/actions/programme-bulk"
import { emailSponsorCode } from "@/lib/actions/programme-sponsorship"

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || ""

async function requirePaymentResolutionAdmin() {
    const session = await getServerSession()
    if (!session?.user?.id) {
        return { allowed: false as const, error: "Authentication required", user: null }
    }
    const u = session.user as any
    const roles: any[] = Array.isArray(u.roles) ? u.roles : []
    const allowedCodes = new Set(["SUPER_ADMIN", "NATIONAL_ADMIN", "STATE_ADMIN", "ADMIN"])
    const isAllowed =
        Boolean(u.isSuperAdmin) ||
        allowedCodes.has(String(u.role || "").toUpperCase()) ||
        roles.some((r) => allowedCodes.has(String(typeof r === "string" ? r : r?.code || "").toUpperCase()))

    if (!isAllowed) {
        return {
            allowed: false as const,
            error: "Insufficient permissions. Only National, State, or Super Admins can resolve payments.",
            user: null,
        }
    }
    return { allowed: true as const, error: null, user: session.user }
}

async function logPaymentResolution(entry: {
    programmeId: string
    adminUserId: string
    targetType: "INDIVIDUAL" | "BULK" | "SPONSOR"
    targetId: string
    action: string
    amountDelta?: number
    paymentReference?: string | null
    reason?: string | null
    beforeJson?: any
    afterJson?: any
}) {
    try {
        await db.insert(programmePaymentResolutions).values({
            id: uuidv4(),
            programmeId: entry.programmeId,
            adminUserId: entry.adminUserId,
            targetType: entry.targetType,
            targetId: entry.targetId,
            action: entry.action,
            amountDelta: (entry.amountDelta ?? 0).toFixed(2),
            paymentReference: entry.paymentReference || null,
            reason: entry.reason || null,
            beforeJson: entry.beforeJson ?? null,
            afterJson: entry.afterJson ?? null,
        })
    } catch (e) {
        console.error("Failed to write payment resolution audit log:", e)
    }
}

async function upsertPaymentLedger(params: {
    reference: string
    amount: number
    paidAt: Date
    userId?: string | null
    organizationId?: string | null
    memberId?: string | null
    description: string
    metadata: Record<string, any>
}) {
    const cleanRef = params.reference.trim()
    const [existing] = await db
        .select({ id: payments.id })
        .from(payments)
        .where(eq(payments.paystackRef, cleanRef))
        .limit(1)

    if (existing) {
        await db
            .update(payments)
            .set({
                status: "SUCCESS",
                amount: params.amount.toFixed(2),
                paidAt: params.paidAt,
                metadata: params.metadata,
                updatedAt: new Date(),
            })
            .where(eq(payments.id, existing.id))
        return existing.id
    }

    const paymentId = uuidv4()
    await db.insert(payments).values({
        id: paymentId,
        userId: params.userId || null,
        organizationId: params.organizationId || null,
        memberId: params.memberId || null,
        amount: params.amount.toFixed(2),
        currency: "NGN",
        status: "SUCCESS",
        paymentType: "EVENT_FEE",
        paystackRef: cleanRef,
        description: params.description.slice(0, 250),
        metadata: params.metadata,
        paidAt: params.paidAt,
    })
    return paymentId
}

function revalidateProgrammePaymentPaths(programmeId: string) {
    revalidatePath(`/dashboard/admin/programmes/${programmeId}/payments`)
    revalidatePath(`/dashboard/admin/programmes/${programmeId}/registrations`)
    revalidatePath(`/dashboard/admin/programmes/${programmeId}/tags`)
    revalidatePath(`/dashboard/admin/programmes/${programmeId}/analytics`)
}

// ============================================================================
// 1. OVERVIEW & ANOMALY SCANNER
// ============================================================================

export async function getPaymentResolutionOverview(programmeId: string) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) {
        return { success: false, error: auth.error }
    }

    try {
        const [programme] = await db
            .select()
            .from(programmes)
            .where(eq(programmes.id, programmeId))
            .limit(1)
        if (!programme) return { success: false, error: "Programme not found" }

        const [zones, regRows, bulkRows, poolRows, auditRows] = await Promise.all([
            db
                .select()
                .from(programmeCampZones)
                .where(eq(programmeCampZones.programmeId, programmeId))
                .orderBy(asc(programmeCampZones.sortOrder), asc(programmeCampZones.name)),
            db
                .select({
                    reg: programmeRegistrations,
                    memberIdCode: members.memberId,
                    zoneCode: programmeCampZones.code,
                    zoneName: programmeCampZones.name,
                })
                .from(programmeRegistrations)
                .leftJoin(members, eq(programmeRegistrations.memberId, members.id))
                .leftJoin(programmeCampZones, eq(programmeRegistrations.campZoneId, programmeCampZones.id))
                .where(eq(programmeRegistrations.programmeId, programmeId))
                .orderBy(desc(programmeRegistrations.registeredAt)),
            db
                .select()
                .from(bulkRegistrationGroups)
                .where(eq(bulkRegistrationGroups.programmeId, programmeId))
                .orderBy(desc(bulkRegistrationGroups.createdAt)),
            db
                .select()
                .from(programmeSponsorshipPools)
                .where(eq(programmeSponsorshipPools.programmeId, programmeId))
                .orderBy(desc(programmeSponsorshipPools.createdAt)),
            db
                .select({
                    log: programmePaymentResolutions,
                    adminName: users.name,
                    adminEmail: users.email,
                })
                .from(programmePaymentResolutions)
                .leftJoin(users, eq(programmePaymentResolutions.adminUserId, users.id))
                .where(eq(programmePaymentResolutions.programmeId, programmeId))
                .orderBy(desc(programmePaymentResolutions.createdAt))
                .limit(100),
        ])

        const defaultFee = parseFloat(programme.amount || "0")

        const individuals = regRows.map((r) => ({
            id: r.reg.id,
            name: r.reg.name,
            email: r.reg.email,
            phone: r.reg.phone || "",
            state: r.reg.state || "",
            lga: r.reg.lga || "",
            branch: r.reg.branch || "",
            status: r.reg.status || "REGISTERED",
            amountPaid: parseFloat(r.reg.amountPaid || "0"),
            lockedAmount: r.reg.lockedAmount ? parseFloat(r.reg.lockedAmount) : null,
            expectedAmount: r.reg.lockedAmount ? parseFloat(r.reg.lockedAmount) : defaultFee,
            paymentReference: r.reg.paymentReference || "",
            checkInWaiver: Boolean(r.reg.checkInWaiver),
            bulkGroupId: r.reg.bulkGroupId || null,
            bulkClaimedAt: r.reg.bulkClaimedAt ? r.reg.bulkClaimedAt.toISOString() : null,
            sponsorPoolId: r.reg.sponsorPoolId || null,
            campZoneId: r.reg.campZoneId || null,
            zoneCode: r.zoneCode || "",
            memberIdCode: r.memberIdCode || "",
            registeredAt: r.reg.registeredAt ? r.reg.registeredAt.toISOString() : null,
        }))

        const seatsByBulkId = new Map<string, typeof individuals>()
        const seatsByPoolId = new Map<string, typeof individuals>()
        for (const ind of individuals) {
            if (ind.bulkGroupId) {
                const arr = seatsByBulkId.get(ind.bulkGroupId) || []
                arr.push(ind)
                seatsByBulkId.set(ind.bulkGroupId, arr)
            }
            if (ind.sponsorPoolId) {
                const arr = seatsByPoolId.get(ind.sponsorPoolId) || []
                arr.push(ind)
                seatsByPoolId.set(ind.sponsorPoolId, arr)
            }
        }

        const bulkGroups = bulkRows.map((bg) => {
            const seats = seatsByBulkId.get(bg.id) || []
            return {
                id: bg.id,
                paymasterName: bg.paymasterName,
                paymasterEmail: bg.paymasterEmail,
                paymasterPhone: bg.paymasterPhone || "",
                attendeeCount: bg.attendeeCount,
                amountPerAttendee: parseFloat(bg.amountPerAttendee || "0"),
                totalAmount: parseFloat(bg.totalAmount || "0"),
                status: bg.status || "PENDING",
                paymentRef: bg.paymentRef || "",
                paymentId: bg.paymentId || null,
                notes: bg.notes || "",
                createdAt: bg.createdAt ? bg.createdAt.toISOString() : null,
                seats,
            }
        })

        const sponsorPools = poolRows.map((sp) => {
            const claims = seatsByPoolId.get(sp.id) || []
            return {
                id: sp.id,
                sponsorName: sp.sponsorName,
                sponsorEmail: sp.sponsorEmail,
                sponsorPhone: sp.sponsorPhone || "",
                seatCount: sp.seatCount,
                seatsClaimed: sp.seatsClaimed ?? claims.length,
                amountPerSeat: parseFloat(sp.amountPerSeat || "0"),
                totalAmount: parseFloat(sp.totalAmount || "0"),
                status: sp.status || "PENDING",
                sponsorCode: sp.sponsorCode,
                paymentRef: sp.paymentRef || "",
                paymentId: sp.paymentId || null,
                notes: sp.notes || "",
                createdAt: sp.createdAt ? sp.createdAt.toISOString() : null,
                claims,
            }
        })

        // Detect anomalies automatically
        const anomalies: Array<{
            id: string
            category: string
            severity: "HIGH" | "MEDIUM"
            targetType: "INDIVIDUAL" | "BULK" | "SPONSOR"
            targetId: string
            title: string
            detail: string
            paymentRef?: string
        }> = []

        const emailGroups = new Map<string, typeof individuals>()
        for (const ind of individuals) {
            const key = ind.email.trim().toLowerCase()
            if (key) {
                const list = emailGroups.get(key) || []
                list.push(ind)
                emailGroups.set(key, list)
            }

            if (ind.status === "PENDING_PAYMENT" && ind.amountPaid > 0) {
                anomalies.push({
                    id: `pend-paid-${ind.id}`,
                    category: "PENDING_WITH_PAID_AMOUNT",
                    severity: "HIGH",
                    targetType: "INDIVIDUAL",
                    targetId: ind.id,
                    title: `${ind.name} (${ind.email})`,
                    detail: `Marked PENDING_PAYMENT but has NGN ${ind.amountPaid.toLocaleString()} paid (expected NGN ${ind.expectedAmount.toLocaleString()}).`,
                    paymentRef: ind.paymentReference || undefined,
                })
            } else if (ind.status === "PENDING_PAYMENT" && ind.paymentReference) {
                anomalies.push({
                    id: `pend-ref-${ind.id}`,
                    category: "PENDING_WITH_REF",
                    severity: "MEDIUM",
                    targetType: "INDIVIDUAL",
                    targetId: ind.id,
                    title: `${ind.name} (${ind.email})`,
                    detail: `PENDING_PAYMENT with Paystack reference ${ind.paymentReference} — candidate for Paystack re-verification.`,
                    paymentRef: ind.paymentReference,
                })
            }

            if (ind.status === "PARTIALLY_PAID" && ind.expectedAmount > 0 && ind.amountPaid >= ind.expectedAmount) {
                anomalies.push({
                    id: `part-full-${ind.id}`,
                    category: "PARTIAL_FULLY_PAID",
                    severity: "HIGH",
                    targetType: "INDIVIDUAL",
                    targetId: ind.id,
                    title: `${ind.name} (${ind.email})`,
                    detail: `Marked PARTIALLY_PAID but amountPaid (NGN ${ind.amountPaid.toLocaleString()}) covers expected fee (NGN ${ind.expectedAmount.toLocaleString()}).`,
                    paymentRef: ind.paymentReference || undefined,
                })
            }
        }

        for (const [email, list] of emailGroups.entries()) {
            if (list.length > 1) {
                const hasPaid = list.some((r) => r.status === "PAID" || r.status === "ATTENDED")
                const pendingDupes = list.filter((r) => r.status === "PENDING_PAYMENT" && r.amountPaid === 0)
                if (hasPaid && pendingDupes.length > 0) {
                    for (const dupe of pendingDupes) {
                        anomalies.push({
                            id: `dupe-${dupe.id}`,
                            category: "DUPLICATE_PENDING",
                            severity: "MEDIUM",
                            targetType: "INDIVIDUAL",
                            targetId: dupe.id,
                            title: `${dupe.name} (${email})`,
                            detail: `Duplicate PENDING_PAYMENT registration (NGN 0) while another PAID registration exists for this email.`,
                        })
                    }
                }
            }
        }

        for (const bg of bulkGroups) {
            if (bg.status === "PENDING" && bg.paymentRef) {
                anomalies.push({
                    id: `bulk-ref-${bg.id}`,
                    category: "BULK_PENDING_WITH_REF",
                    severity: "HIGH",
                    targetType: "BULK",
                    targetId: bg.id,
                    title: `Bulk: ${bg.paymasterName} (${bg.attendeeCount} seats)`,
                    detail: `Bulk group is PENDING with ref ${bg.paymentRef} (NGN ${bg.totalAmount.toLocaleString()}).`,
                    paymentRef: bg.paymentRef,
                })
            }
        }

        for (const sp of sponsorPools) {
            if (sp.status === "PENDING" && sp.paymentRef) {
                anomalies.push({
                    id: `pool-ref-${sp.id}`,
                    category: "SPONSOR_PENDING_WITH_REF",
                    severity: "HIGH",
                    targetType: "SPONSOR",
                    targetId: sp.id,
                    title: `Sponsor: ${sp.sponsorName} (${sp.sponsorCode}, ${sp.seatCount} seats)`,
                    detail: `Sponsor pool is PENDING with ref ${sp.paymentRef} (NGN ${sp.totalAmount.toLocaleString()}).`,
                    paymentRef: sp.paymentRef,
                })
            }
        }

        const auditLogs = auditRows.map((a) => ({
            id: a.log.id,
            targetType: a.log.targetType,
            targetId: a.log.targetId,
            action: a.log.action,
            amountDelta: parseFloat(a.log.amountDelta || "0"),
            paymentReference: a.log.paymentReference || "",
            reason: a.log.reason || "",
            adminName: a.adminName || a.adminEmail || "Admin",
            createdAt: a.log.createdAt ? a.log.createdAt.toISOString() : null,
        }))

        return {
            success: true,
            programme: {
                id: programme.id,
                title: programme.title,
                amount: defaultFee,
                organizationId: programme.organizationId,
            },
            zones: zones.map((z) => ({ id: z.id, code: z.code, name: z.name })),
            individuals,
            bulkGroups,
            sponsorPools,
            anomalies,
            auditLogs,
        }
    } catch (error: any) {
        console.error("getPaymentResolutionOverview error:", error)
        return { success: false, error: error.message || "Failed to load payment resolution data" }
    }
}

// ============================================================================
// 2. LIVE PAYSTACK REFERENCE INSPECTOR
// ============================================================================

export async function inspectPaystackRefAction(programmeId: string, reference: string) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) return { success: false, error: auth.error }

    const cleanRef = reference.trim()
    if (!cleanRef) return { success: false, error: "Enter a Paystack reference to inspect." }

    try {
        let paystack: any = null
        let paystackError: string | null = null
        try {
            const resp = await axios.get(
                `https://api.paystack.co/transaction/verify/${encodeURIComponent(cleanRef)}`,
                {
                    headers: { Authorization: `Bearer ${PAYSTACK_SECRET_KEY}` },
                    timeout: 15000,
                }
            )
            if (resp.data?.data) {
                const d = resp.data.data
                paystack = {
                    reference: d.reference,
                    status: d.status,
                    amount: (d.amount || 0) / 100,
                    currency: d.currency || "NGN",
                    paidAt: d.paid_at || d.transaction_date || null,
                    channel: d.channel || "",
                    gatewayResponse: d.gateway_response || "",
                    customerEmail: d.customer?.email || "",
                    metadata: d.metadata || {},
                }
            }
        } catch (err: any) {
            paystackError = err?.response?.data?.message || err?.message || "Paystack lookup failed"
        }

        const [localPayments, localRegs, localBulks, localPools] = await Promise.all([
            db.select().from(payments).where(eq(payments.paystackRef, cleanRef)).limit(5),
            db
                .select({
                    id: programmeRegistrations.id,
                    name: programmeRegistrations.name,
                    email: programmeRegistrations.email,
                    status: programmeRegistrations.status,
                    amountPaid: programmeRegistrations.amountPaid,
                })
                .from(programmeRegistrations)
                .where(
                    and(
                        eq(programmeRegistrations.programmeId, programmeId),
                        eq(programmeRegistrations.paymentReference, cleanRef)
                    )
                )
                .limit(5),
            db
                .select({
                    id: bulkRegistrationGroups.id,
                    paymasterName: bulkRegistrationGroups.paymasterName,
                    paymasterEmail: bulkRegistrationGroups.paymasterEmail,
                    status: bulkRegistrationGroups.status,
                    totalAmount: bulkRegistrationGroups.totalAmount,
                    attendeeCount: bulkRegistrationGroups.attendeeCount,
                })
                .from(bulkRegistrationGroups)
                .where(
                    and(
                        eq(bulkRegistrationGroups.programmeId, programmeId),
                        eq(bulkRegistrationGroups.paymentRef, cleanRef)
                    )
                )
                .limit(5),
            db
                .select({
                    id: programmeSponsorshipPools.id,
                    sponsorName: programmeSponsorshipPools.sponsorName,
                    sponsorEmail: programmeSponsorshipPools.sponsorEmail,
                    sponsorCode: programmeSponsorshipPools.sponsorCode,
                    status: programmeSponsorshipPools.status,
                    totalAmount: programmeSponsorshipPools.totalAmount,
                    seatCount: programmeSponsorshipPools.seatCount,
                })
                .from(programmeSponsorshipPools)
                .where(
                    and(
                        eq(programmeSponsorshipPools.programmeId, programmeId),
                        eq(programmeSponsorshipPools.paymentRef, cleanRef)
                    )
                )
                .limit(5),
        ])

        return {
            success: true,
            paystack,
            paystackError,
            localLinks: {
                payments: localPayments,
                registrations: localRegs,
                bulkGroups: localBulks,
                sponsorPools: localPools,
            },
        }
    } catch (error: any) {
        return { success: false, error: error.message || "Inspection failed" }
    }
}

// ============================================================================
// 3. INDIVIDUAL PAYMENT RESOLUTION ACTIONS
// ============================================================================

export async function resolveIndividualReverifyPaystack(registrationId: string, customReference?: string) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) return { success: false, error: auth.error }

    try {
        const [row] = await db
            .select({ reg: programmeRegistrations, prog: programmes })
            .from(programmeRegistrations)
            .innerJoin(programmes, eq(programmeRegistrations.programmeId, programmes.id))
            .where(eq(programmeRegistrations.id, registrationId))
            .limit(1)

        if (!row) return { success: false, error: "Registration not found" }

        const ref = (customReference || row.reg.paymentReference || "").trim()
        if (!ref) return { success: false, error: "No Paystack reference provided for this registration." }

        const resp = await axios.get(
            `https://api.paystack.co/transaction/verify/${encodeURIComponent(ref)}`,
            { headers: { Authorization: `Bearer ${PAYSTACK_SECRET_KEY}` }, timeout: 15000 }
        )

        const data = resp.data?.data
        if (!resp.data?.status || !data || data.status !== "success") {
            return {
                success: false,
                error: `Paystack status for ${ref} is "${data?.status || "unknown"}" (${data?.gateway_response || "not successful"}).`,
            }
        }

        const verifiedAmt = (data.amount || 0) / 100
        const paidAt = data.paid_at ? new Date(data.paid_at) : new Date()
        const prevPaid = parseFloat(row.reg.amountPaid || "0")
        const expected = row.reg.lockedAmount
            ? parseFloat(row.reg.lockedAmount)
            : parseFloat(row.prog.amount || "0")

        // Avoid double-counting if this exact ref is already in payments as SUCCESS
        const [alreadyRecorded] = await db
            .select({ id: payments.id })
            .from(payments)
            .where(and(eq(payments.paystackRef, ref), eq(payments.status, "SUCCESS")))
            .limit(1)

        const newTotalPaid = alreadyRecorded ? Math.max(prevPaid, verifiedAmt) : prevPaid + verifiedAmt
        const newStatus =
            row.reg.status === "ATTENDED"
                ? "ATTENDED"
                : newTotalPaid >= expected && expected > 0
                ? "PAID"
                : newTotalPaid > 0
                ? "PARTIALLY_PAID"
                : "PENDING_PAYMENT"

        await upsertPaymentLedger({
            reference: ref,
            amount: verifiedAmt,
            paidAt,
            userId: row.reg.userId,
            organizationId: row.prog.organizationId,
            memberId: row.reg.memberId,
            description: `Programme Registration: ${row.prog.title} (${row.reg.name})`,
            metadata: { registrationId: row.reg.id, programmeId: row.prog.id, resolvedBy: auth.user.id },
        })

        await db
            .update(programmeRegistrations)
            .set({
                amountPaid: newTotalPaid.toFixed(2),
                status: newStatus as any,
                paymentReference: ref,
            })
            .where(eq(programmeRegistrations.id, registrationId))

        await logPaymentResolution({
            programmeId: row.prog.id,
            adminUserId: auth.user.id,
            targetType: "INDIVIDUAL",
            targetId: registrationId,
            action: "REVERIFY_PAYSTACK",
            amountDelta: newTotalPaid - prevPaid,
            paymentReference: ref,
            reason: customReference ? `Bound & verified Paystack ref ${ref}` : `Re-verified Paystack ref ${ref}`,
            beforeJson: { status: row.reg.status, amountPaid: prevPaid, paymentReference: row.reg.paymentReference },
            afterJson: { status: newStatus, amountPaid: newTotalPaid, paymentReference: ref, paidAt },
        })

        revalidateProgrammePaymentPaths(row.prog.id)
        return {
            success: true,
            message: `Verified NGN ${verifiedAmt.toLocaleString()} via Paystack (${ref}). Status is now ${newStatus}.`,
        }
    } catch (error: any) {
        return {
            success: false,
            error: error?.response?.data?.message || error?.message || "Paystack verification failed",
        }
    }
}

export async function resolveIndividualManualPayment(data: {
    registrationId: string
    amount: number
    paymentDate: string
    paymentMethod: string
    reference: string
    reason: string
    mode: "ADD" | "SET"
}) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) return { success: false, error: auth.error }

    try {
        if (!Number.isFinite(data.amount) || data.amount < 0) {
            return { success: false, error: "Enter a valid non-negative payment amount." }
        }
        if (!data.reason.trim()) {
            return { success: false, error: "Please provide a short reason / audit note." }
        }

        const [row] = await db
            .select({ reg: programmeRegistrations, prog: programmes })
            .from(programmeRegistrations)
            .innerJoin(programmes, eq(programmeRegistrations.programmeId, programmes.id))
            .where(eq(programmeRegistrations.id, data.registrationId))
            .limit(1)

        if (!row) return { success: false, error: "Registration not found" }

        const prevPaid = parseFloat(row.reg.amountPaid || "0")
        const newTotalPaid = data.mode === "SET" ? data.amount : prevPaid + data.amount
        const expected = row.reg.lockedAmount
            ? parseFloat(row.reg.lockedAmount)
            : parseFloat(row.prog.amount || "0")

        const newStatus =
            row.reg.status === "ATTENDED"
                ? "ATTENDED"
                : newTotalPaid >= expected && expected > 0
                ? "PAID"
                : newTotalPaid > 0
                ? "PARTIALLY_PAID"
                : "PENDING_PAYMENT"

        const paidAt = data.paymentDate ? new Date(data.paymentDate) : new Date()
        const cleanRef =
            data.reference.trim() ||
            `MANUAL-${data.paymentMethod.toUpperCase().replace(/[^A-Z0-9]/g, "")}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`

        if (data.amount > 0) {
            await upsertPaymentLedger({
                reference: cleanRef,
                amount: data.amount,
                paidAt,
                userId: row.reg.userId,
                organizationId: row.prog.organizationId,
                memberId: row.reg.memberId,
                description: `Manual ${data.paymentMethod}: ${row.prog.title} (${row.reg.name})`,
                metadata: {
                    registrationId: row.reg.id,
                    programmeId: row.prog.id,
                    paymentMethod: data.paymentMethod,
                    reason: data.reason.trim(),
                    resolvedBy: auth.user.id,
                },
            })
        }

        await db
            .update(programmeRegistrations)
            .set({
                amountPaid: newTotalPaid.toFixed(2),
                status: newStatus as any,
                paymentReference: cleanRef,
            })
            .where(eq(programmeRegistrations.id, data.registrationId))

        await logPaymentResolution({
            programmeId: row.prog.id,
            adminUserId: auth.user.id,
            targetType: "INDIVIDUAL",
            targetId: data.registrationId,
            action: data.mode === "SET" ? "MANUAL_SET_PAYMENT" : "MANUAL_ADD_PAYMENT",
            amountDelta: newTotalPaid - prevPaid,
            paymentReference: cleanRef,
            reason: `[${data.paymentMethod}] ${data.reason.trim()}`,
            beforeJson: { status: row.reg.status, amountPaid: prevPaid, paymentReference: row.reg.paymentReference },
            afterJson: { status: newStatus, amountPaid: newTotalPaid, paymentReference: cleanRef, paidAt },
        })

        revalidateProgrammePaymentPaths(row.prog.id)
        return {
            success: true,
            message: `Recorded NGN ${data.amount.toLocaleString()} (${data.paymentMethod}). Total paid: NGN ${newTotalPaid.toLocaleString()} (${newStatus}).`,
        }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to record manual payment" }
    }
}

export async function resolveIndividualAdjustFeeOrStatus(data: {
    registrationId: string
    lockedAmount?: number | null
    status?: "PAID" | "PARTIALLY_PAID" | "PENDING_PAYMENT" | "REGISTERED" | "ATTENDED"
    checkInWaiver?: boolean
    campZoneId?: string | null
    reason: string
}) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) return { success: false, error: auth.error }

    try {
        if (!data.reason.trim()) return { success: false, error: "Please provide a reason for this adjustment." }

        const [reg] = await db
            .select()
            .from(programmeRegistrations)
            .where(eq(programmeRegistrations.id, data.registrationId))
            .limit(1)
        if (!reg) return { success: false, error: "Registration not found" }

        const updates: Record<string, any> = {}
        if (data.lockedAmount !== undefined) {
            updates.lockedAmount = data.lockedAmount === null ? null : data.lockedAmount.toFixed(2)
        }
        if (data.status !== undefined) {
            updates.status = data.status
        }
        if (data.checkInWaiver !== undefined) {
            updates.checkInWaiver = data.checkInWaiver
        }
        if (data.campZoneId !== undefined) {
            updates.campZoneId = data.campZoneId || null
        }

        await db
            .update(programmeRegistrations)
            .set(updates)
            .where(eq(programmeRegistrations.id, data.registrationId))

        await logPaymentResolution({
            programmeId: reg.programmeId,
            adminUserId: auth.user.id,
            targetType: "INDIVIDUAL",
            targetId: data.registrationId,
            action: "ADJUST_FEE_OR_STATUS",
            reason: data.reason.trim(),
            beforeJson: {
                lockedAmount: reg.lockedAmount,
                status: reg.status,
                checkInWaiver: reg.checkInWaiver,
                campZoneId: reg.campZoneId,
            },
            afterJson: updates,
        })

        revalidateProgrammePaymentPaths(reg.programmeId)
        return { success: true, message: "Registration updated successfully." }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to update registration" }
    }
}

export async function resolveIndividualDeleteDuplicate(registrationId: string, reason: string) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) return { success: false, error: auth.error }

    try {
        const [reg] = await db
            .select()
            .from(programmeRegistrations)
            .where(eq(programmeRegistrations.id, registrationId))
            .limit(1)
        if (!reg) return { success: false, error: "Registration not found" }

        if (parseFloat(reg.amountPaid || "0") > 0 && reg.status === "PAID") {
            return {
                success: false,
                error: "Cannot delete a PAID registration with funds recorded. Adjust amount/status first if this is truly invalid.",
            }
        }

        await db.delete(programmeRegistrations).where(eq(programmeRegistrations.id, registrationId))

        await logPaymentResolution({
            programmeId: reg.programmeId,
            adminUserId: auth.user.id,
            targetType: "INDIVIDUAL",
            targetId: registrationId,
            action: "DELETE_DUPLICATE_PENDING",
            reason: reason.trim() || "Removed duplicate unpaid registration",
            beforeJson: { name: reg.name, email: reg.email, status: reg.status, amountPaid: reg.amountPaid },
            afterJson: { deleted: true },
        })

        revalidateProgrammePaymentPaths(reg.programmeId)
        return { success: true, message: `Deleted duplicate registration for ${reg.name}.` }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to delete registration" }
    }
}

// ============================================================================
// 4. BULK REGISTRATION GROUP RESOLUTION ACTIONS
// ============================================================================

export async function resolveBulkReverifyPaystack(groupId: string, customReference?: string) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) return { success: false, error: auth.error }

    try {
        const [bg] = await db
            .select()
            .from(bulkRegistrationGroups)
            .where(eq(bulkRegistrationGroups.id, groupId))
            .limit(1)
        if (!bg) return { success: false, error: "Bulk group not found" }

        const [prog] = await db.select().from(programmes).where(eq(programmes.id, bg.programmeId)).limit(1)
        const ref = (customReference || bg.paymentRef || "").trim()
        if (!ref) return { success: false, error: "No Paystack reference provided for this bulk group." }

        const resp = await axios.get(
            `https://api.paystack.co/transaction/verify/${encodeURIComponent(ref)}`,
            { headers: { Authorization: `Bearer ${PAYSTACK_SECRET_KEY}` }, timeout: 15000 }
        )
        const data = resp.data?.data
        if (!resp.data?.status || !data || data.status !== "success") {
            return {
                success: false,
                error: `Paystack status for ${ref} is "${data?.status || "unknown"}" (${data?.gateway_response || "not successful"}).`,
            }
        }

        const verifiedAmt = (data.amount || 0) / 100
        const paidAt = data.paid_at ? new Date(data.paid_at) : new Date()

        const paymentId = await upsertPaymentLedger({
            reference: ref,
            amount: verifiedAmt,
            paidAt,
            userId: bg.paymasterUserId,
            organizationId: prog?.organizationId,
            description: `Bulk Registration (${bg.attendeeCount} seats): ${prog?.title || bg.programmeId}`,
            metadata: { bulkGroupId: bg.id, programmeId: bg.programmeId, resolvedBy: auth.user.id },
        })

        await db
            .update(bulkRegistrationGroups)
            .set({
                status: "PAID",
                paymentRef: ref,
                paymentId,
                updatedAt: new Date(),
            })
            .where(eq(bulkRegistrationGroups.id, groupId))

        await db
            .update(programmeRegistrations)
            .set({
                status: "PAID",
                amountPaid: bg.amountPerAttendee,
                paymentReference: ref,
            })
            .where(and(eq(programmeRegistrations.bulkGroupId, groupId), sql`${programmeRegistrations.status} != 'ATTENDED'`))

        await logPaymentResolution({
            programmeId: bg.programmeId,
            adminUserId: auth.user.id,
            targetType: "BULK",
            targetId: groupId,
            action: "BULK_REVERIFY_PAYSTACK",
            amountDelta: verifiedAmt,
            paymentReference: ref,
            reason: `Verified bulk Paystack ref ${ref} and cascaded PAID to seats`,
            beforeJson: { status: bg.status, paymentRef: bg.paymentRef },
            afterJson: { status: "PAID", paymentRef: ref, verifiedAmt, paidAt },
        })

        revalidateProgrammePaymentPaths(bg.programmeId)
        return {
            success: true,
            message: `Verified NGN ${verifiedAmt.toLocaleString()} for ${bg.paymasterName}'s bulk group (${bg.attendeeCount} seats).`,
        }
    } catch (error: any) {
        return {
            success: false,
            error: error?.response?.data?.message || error?.message || "Bulk Paystack verification failed",
        }
    }
}

export async function resolveBulkManualActivate(data: {
    groupId: string
    paymentDate: string
    reference: string
    amount?: number
    reason: string
}) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) return { success: false, error: auth.error }

    try {
        if (!data.reason.trim()) return { success: false, error: "Provide an audit reason for manual bulk activation." }

        const [bg] = await db
            .select()
            .from(bulkRegistrationGroups)
            .where(eq(bulkRegistrationGroups.id, data.groupId))
            .limit(1)
        if (!bg) return { success: false, error: "Bulk group not found" }

        const [prog] = await db.select().from(programmes).where(eq(programmes.id, bg.programmeId)).limit(1)
        const paidAt = data.paymentDate ? new Date(data.paymentDate) : new Date()
        const amt = data.amount && data.amount > 0 ? data.amount : parseFloat(bg.totalAmount || "0")
        const cleanRef =
            data.reference.trim() || `BULK-MANUAL-${crypto.randomBytes(4).toString("hex").toUpperCase()}`

        const paymentId = await upsertPaymentLedger({
            reference: cleanRef,
            amount: amt,
            paidAt,
            userId: bg.paymasterUserId,
            organizationId: prog?.organizationId,
            description: `Manual Bulk Activation (${bg.attendeeCount} seats): ${prog?.title || bg.programmeId}`,
            metadata: { bulkGroupId: bg.id, programmeId: bg.programmeId, reason: data.reason.trim(), resolvedBy: auth.user.id },
        })

        await db
            .update(bulkRegistrationGroups)
            .set({
                status: "PAID",
                paymentRef: cleanRef,
                paymentId,
                updatedAt: new Date(),
            })
            .where(eq(bulkRegistrationGroups.id, data.groupId))

        await db
            .update(programmeRegistrations)
            .set({
                status: "PAID",
                amountPaid: bg.amountPerAttendee,
                paymentReference: cleanRef,
            })
            .where(and(eq(programmeRegistrations.bulkGroupId, data.groupId), sql`${programmeRegistrations.status} != 'ATTENDED'`))

        await logPaymentResolution({
            programmeId: bg.programmeId,
            adminUserId: auth.user.id,
            targetType: "BULK",
            targetId: data.groupId,
            action: "BULK_MANUAL_ACTIVATE",
            amountDelta: amt,
            paymentReference: cleanRef,
            reason: data.reason.trim(),
            beforeJson: { status: bg.status, paymentRef: bg.paymentRef },
            afterJson: { status: "PAID", paymentRef: cleanRef, amount: amt, paidAt },
        })

        revalidateProgrammePaymentPaths(bg.programmeId)
        return {
            success: true,
            message: `Activated bulk group for ${bg.paymasterName} (${bg.attendeeCount} seats) as PAID.`,
        }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to activate bulk group" }
    }
}

export async function resolveBulkUpdateSeat(data: {
    registrationId: string
    name: string
    email: string
    phone?: string
    state?: string
    lga?: string
    campZoneId?: string | null
    reason: string
}) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) return { success: false, error: auth.error }

    try {
        const [reg] = await db
            .select()
            .from(programmeRegistrations)
            .where(eq(programmeRegistrations.id, data.registrationId))
            .limit(1)
        if (!reg) return { success: false, error: "Seat registration not found" }

        const cleanEmail = data.email.trim().toLowerCase()
        const [matchedUser] = await db
            .select({ id: users.id })
            .from(users)
            .where(sql`LOWER(TRIM(${users.email})) = ${cleanEmail}`)
            .limit(1)

        await db
            .update(programmeRegistrations)
            .set({
                name: data.name.trim(),
                email: cleanEmail,
                phone: data.phone?.trim() || reg.phone,
                state: data.state?.trim() || reg.state,
                lga: data.lga?.trim() || reg.lga,
                campZoneId: data.campZoneId !== undefined ? data.campZoneId || null : reg.campZoneId,
                userId: matchedUser?.id || reg.userId,
                bulkClaimedAt: reg.bulkClaimedAt || new Date(),
            })
            .where(eq(programmeRegistrations.id, data.registrationId))

        await logPaymentResolution({
            programmeId: reg.programmeId,
            adminUserId: auth.user.id,
            targetType: "BULK",
            targetId: reg.bulkGroupId || reg.id,
            action: "BULK_UPDATE_SEAT",
            reason: data.reason.trim() || "Updated bulk seat attendee details",
            beforeJson: { name: reg.name, email: reg.email, state: reg.state },
            afterJson: { name: data.name.trim(), email: cleanEmail, state: data.state?.trim() },
        })

        revalidateProgrammePaymentPaths(reg.programmeId)
        return { success: true, message: `Updated seat for ${data.name.trim()}.` }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to update bulk seat" }
    }
}

export async function resolveBulkLinkPendingDelegate(data: {
    groupId: string
    registrationId: string
    reason: string
}) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) return { success: false, error: auth.error }

    try {
        const [bg] = await db.select().from(bulkRegistrationGroups).where(eq(bulkRegistrationGroups.id, data.groupId)).limit(1)
        if (!bg) return { success: false, error: "Bulk group not found" }
        if (bg.status !== "PAID") return { success: false, error: "Bulk group must be PAID before linking delegates." }

        const [reg] = await db
            .select()
            .from(programmeRegistrations)
            .where(eq(programmeRegistrations.id, data.registrationId))
            .limit(1)
        if (!reg) return { success: false, error: "Delegate registration not found" }

        await db
            .update(programmeRegistrations)
            .set({
                bulkGroupId: bg.id,
                bulkClaimedAt: new Date(),
                status: reg.status === "ATTENDED" ? "ATTENDED" : "PAID",
                amountPaid: bg.amountPerAttendee,
                paymentReference: bg.paymentRef || reg.paymentReference,
            })
            .where(eq(programmeRegistrations.id, reg.id))

        await logPaymentResolution({
            programmeId: bg.programmeId,
            adminUserId: auth.user.id,
            targetType: "BULK",
            targetId: bg.id,
            action: "BULK_LINK_PENDING_DELEGATE",
            reason: data.reason.trim() || `Linked ${reg.email} into paid bulk group`,
            beforeJson: { registrationId: reg.id, status: reg.status, bulkGroupId: reg.bulkGroupId },
            afterJson: { registrationId: reg.id, status: "PAID", bulkGroupId: bg.id },
        })

        revalidateProgrammePaymentPaths(bg.programmeId)
        return { success: true, message: `Linked ${reg.name} to ${bg.paymasterName}'s paid bulk group.` }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to link delegate" }
    }
}

export async function resolveBulkResendLinksAction(groupId: string) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) return { success: false, error: auth.error }
    try {
        await emailBulkClaimLinks(groupId)
        return { success: true, error: null }
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to send bulk claim links" }
    }
}

// ============================================================================
// 5. SPONSORSHIP POOL RESOLUTION ACTIONS
// ============================================================================

export async function resolveSponsorReverifyPaystack(poolId: string, customReference?: string) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) return { success: false, error: auth.error }

    try {
        const [pool] = await db
            .select()
            .from(programmeSponsorshipPools)
            .where(eq(programmeSponsorshipPools.id, poolId))
            .limit(1)
        if (!pool) return { success: false, error: "Sponsorship pool not found" }

        const [prog] = await db.select().from(programmes).where(eq(programmes.id, pool.programmeId)).limit(1)
        const ref = (customReference || pool.paymentRef || "").trim()
        if (!ref) return { success: false, error: "No Paystack reference provided for this sponsor pool." }

        const resp = await axios.get(
            `https://api.paystack.co/transaction/verify/${encodeURIComponent(ref)}`,
            { headers: { Authorization: `Bearer ${PAYSTACK_SECRET_KEY}` }, timeout: 15000 }
        )
        const data = resp.data?.data
        if (!resp.data?.status || !data || data.status !== "success") {
            return {
                success: false,
                error: `Paystack status for ${ref} is "${data?.status || "unknown"}" (${data?.gateway_response || "not successful"}).`,
            }
        }

        const verifiedAmt = (data.amount || 0) / 100
        const paidAt = data.paid_at ? new Date(data.paid_at) : new Date()

        const paymentId = await upsertPaymentLedger({
            reference: ref,
            amount: verifiedAmt,
            paidAt,
            userId: pool.sponsorUserId,
            organizationId: prog?.organizationId,
            description: `Sponsorship Pool ${pool.sponsorCode} (${pool.seatCount} seats): ${prog?.title || pool.programmeId}`,
            metadata: { poolId: pool.id, sponsorCode: pool.sponsorCode, programmeId: pool.programmeId, resolvedBy: auth.user.id },
        })

        await db
            .update(programmeSponsorshipPools)
            .set({
                status: "PAID",
                paymentRef: ref,
                paymentId,
                updatedAt: new Date(),
            })
            .where(eq(programmeSponsorshipPools.id, poolId))

        await logPaymentResolution({
            programmeId: pool.programmeId,
            adminUserId: auth.user.id,
            targetType: "SPONSOR",
            targetId: poolId,
            action: "SPONSOR_REVERIFY_PAYSTACK",
            amountDelta: verifiedAmt,
            paymentReference: ref,
            reason: `Verified sponsor pool Paystack ref ${ref} (${pool.sponsorCode})`,
            beforeJson: { status: pool.status, paymentRef: pool.paymentRef },
            afterJson: { status: "PAID", paymentRef: ref, verifiedAmt, paidAt },
        })

        revalidateProgrammePaymentPaths(pool.programmeId)
        return {
            success: true,
            message: `Verified NGN ${verifiedAmt.toLocaleString()} for Sponsor Pool ${pool.sponsorCode} (${pool.seatCount} seats unlocked).`,
        }
    } catch (error: any) {
        return {
            success: false,
            error: error?.response?.data?.message || error?.message || "Sponsor Paystack verification failed",
        }
    }
}

export async function resolveSponsorManualActivate(data: {
    poolId: string
    paymentDate: string
    reference: string
    amount?: number
    reason: string
}) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) return { success: false, error: auth.error }

    try {
        if (!data.reason.trim()) return { success: false, error: "Provide an audit reason for manual pool activation." }

        const [pool] = await db
            .select()
            .from(programmeSponsorshipPools)
            .where(eq(programmeSponsorshipPools.id, data.poolId))
            .limit(1)
        if (!pool) return { success: false, error: "Sponsorship pool not found" }

        const [prog] = await db.select().from(programmes).where(eq(programmes.id, pool.programmeId)).limit(1)
        const paidAt = data.paymentDate ? new Date(data.paymentDate) : new Date()
        const amt = data.amount && data.amount > 0 ? data.amount : parseFloat(pool.totalAmount || "0")
        const cleanRef =
            data.reference.trim() || `SPONSOR-MANUAL-${crypto.randomBytes(4).toString("hex").toUpperCase()}`

        const paymentId = await upsertPaymentLedger({
            reference: cleanRef,
            amount: amt,
            paidAt,
            userId: pool.sponsorUserId,
            organizationId: prog?.organizationId,
            description: `Manual Sponsor Pool ${pool.sponsorCode} (${pool.seatCount} seats): ${prog?.title || pool.programmeId}`,
            metadata: { poolId: pool.id, sponsorCode: pool.sponsorCode, reason: data.reason.trim(), resolvedBy: auth.user.id },
        })

        await db
            .update(programmeSponsorshipPools)
            .set({
                status: "PAID",
                paymentRef: cleanRef,
                paymentId,
                updatedAt: new Date(),
            })
            .where(eq(programmeSponsorshipPools.id, data.poolId))

        await logPaymentResolution({
            programmeId: pool.programmeId,
            adminUserId: auth.user.id,
            targetType: "SPONSOR",
            targetId: data.poolId,
            action: "SPONSOR_MANUAL_ACTIVATE",
            amountDelta: amt,
            paymentReference: cleanRef,
            reason: data.reason.trim(),
            beforeJson: { status: pool.status, paymentRef: pool.paymentRef },
            afterJson: { status: "PAID", paymentRef: cleanRef, amount: amt, paidAt },
        })

        revalidateProgrammePaymentPaths(pool.programmeId)
        return {
            success: true,
            message: `Activated Sponsor Pool ${pool.sponsorCode} (${pool.seatCount} seats).`,
        }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to activate sponsor pool" }
    }
}

export async function resolveSponsorAssignSeat(data: {
    poolId: string
    existingRegistrationId?: string
    name?: string
    email?: string
    phone?: string
    state?: string
    lga?: string
    campZoneId?: string | null
    reason: string
}) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) return { success: false, error: auth.error }

    try {
        const [pool] = await db
            .select()
            .from(programmeSponsorshipPools)
            .where(eq(programmeSponsorshipPools.id, data.poolId))
            .limit(1)
        if (!pool) return { success: false, error: "Sponsorship pool not found" }
        if (pool.status !== "PAID") return { success: false, error: "Sponsor pool must be PAID before assigning seats." }

        const claimed = pool.seatsClaimed ?? 0
        if (claimed >= pool.seatCount) {
            return { success: false, error: `All ${pool.seatCount} seat(s) in ${pool.sponsorCode} are already claimed.` }
        }

        if (data.existingRegistrationId) {
            const [reg] = await db
                .select()
                .from(programmeRegistrations)
                .where(eq(programmeRegistrations.id, data.existingRegistrationId))
                .limit(1)
            if (!reg) return { success: false, error: "Selected registration not found." }
            if (reg.sponsorPoolId === pool.id) return { success: false, error: "Delegate is already assigned to this pool." }

            await db
                .update(programmeRegistrations)
                .set({
                    sponsorPoolId: pool.id,
                    status: reg.status === "ATTENDED" ? "ATTENDED" : "PAID",
                    amountPaid: pool.amountPerSeat,
                    paymentReference: pool.paymentRef || `SPONSOR-${pool.sponsorCode}`,
                })
                .where(eq(programmeRegistrations.id, reg.id))

            await db
                .update(programmeSponsorshipPools)
                .set({ seatsClaimed: claimed + 1, updatedAt: new Date() })
                .where(eq(programmeSponsorshipPools.id, pool.id))

            await logPaymentResolution({
                programmeId: pool.programmeId,
                adminUserId: auth.user.id,
                targetType: "SPONSOR",
                targetId: pool.id,
                action: "SPONSOR_ASSIGN_EXISTING_DELEGATE",
                reason: data.reason.trim() || `Assigned seat in ${pool.sponsorCode} to ${reg.email}`,
                beforeJson: { seatsClaimed: claimed, registrationId: reg.id, status: reg.status },
                afterJson: { seatsClaimed: claimed + 1, registrationId: reg.id, status: "PAID" },
            })

            revalidateProgrammePaymentPaths(pool.programmeId)
            return { success: true, message: `Assigned sponsor seat (${pool.sponsorCode}) to ${reg.name}.` }
        }

        // Otherwise create a new delegate registration under this sponsor pool
        if (!data.name?.trim() || !data.email?.trim()) {
            return { success: false, error: "Enter delegate name and email, or choose an existing pending registration." }
        }
        const cleanEmail = data.email.trim().toLowerCase()
        const [matchedUser] = await db
            .select({ id: users.id })
            .from(users)
            .where(sql`LOWER(TRIM(${users.email})) = ${cleanEmail}`)
            .limit(1)

        const newRegId = uuidv4()
        await db.insert(programmeRegistrations).values({
            id: newRegId,
            programmeId: pool.programmeId,
            campZoneId: data.campZoneId || null,
            userId: matchedUser?.id || null,
            name: data.name.trim(),
            email: cleanEmail,
            phone: data.phone?.trim() || null,
            country: "Nigeria",
            state: data.state?.trim() || null,
            lga: data.lga?.trim() || null,
            status: "PAID",
            amountPaid: pool.amountPerSeat,
            paymentReference: pool.paymentRef || `SPONSOR-${pool.sponsorCode}`,
            sponsorPoolId: pool.id,
        })

        await db
            .update(programmeSponsorshipPools)
            .set({ seatsClaimed: claimed + 1, updatedAt: new Date() })
            .where(eq(programmeSponsorshipPools.id, pool.id))

        await logPaymentResolution({
            programmeId: pool.programmeId,
            adminUserId: auth.user.id,
            targetType: "SPONSOR",
            targetId: pool.id,
            action: "SPONSOR_ASSIGN_NEW_DELEGATE",
            reason: data.reason.trim() || `Created sponsored delegate ${cleanEmail} under ${pool.sponsorCode}`,
            beforeJson: { seatsClaimed: claimed },
            afterJson: { seatsClaimed: claimed + 1, registrationId: newRegId, email: cleanEmail },
        })

        revalidateProgrammePaymentPaths(pool.programmeId)
        return { success: true, message: `Created & assigned sponsored seat (${pool.sponsorCode}) for ${data.name.trim()}.` }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to assign sponsor seat" }
    }
}

export async function resolveSponsorRevokeSeat(data: {
    poolId: string
    registrationId: string
    reason: string
}) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) return { success: false, error: auth.error }

    try {
        const [pool] = await db
            .select()
            .from(programmeSponsorshipPools)
            .where(eq(programmeSponsorshipPools.id, data.poolId))
            .limit(1)
        if (!pool) return { success: false, error: "Sponsorship pool not found" }

        const [reg] = await db
            .select()
            .from(programmeRegistrations)
            .where(and(eq(programmeRegistrations.id, data.registrationId), eq(programmeRegistrations.sponsorPoolId, pool.id)))
            .limit(1)
        if (!reg) return { success: false, error: "Claimed registration not found in this pool" }

        await db
            .update(programmeRegistrations)
            .set({
                sponsorPoolId: null,
                status: "PENDING_PAYMENT",
                amountPaid: "0.00",
                paymentReference: null,
            })
            .where(eq(programmeRegistrations.id, reg.id))

        const newClaimed = Math.max(0, (pool.seatsClaimed ?? 1) - 1)
        await db
            .update(programmeSponsorshipPools)
            .set({ seatsClaimed: newClaimed, updatedAt: new Date() })
            .where(eq(programmeSponsorshipPools.id, pool.id))

        await logPaymentResolution({
            programmeId: pool.programmeId,
            adminUserId: auth.user.id,
            targetType: "SPONSOR",
            targetId: pool.id,
            action: "SPONSOR_REVOKE_SEAT",
            reason: data.reason.trim() || `Revoked seat from ${reg.email} in ${pool.sponsorCode}`,
            beforeJson: { seatsClaimed: pool.seatsClaimed, registrationId: reg.id },
            afterJson: { seatsClaimed: newClaimed, registrationId: reg.id, status: "PENDING_PAYMENT" },
        })

        revalidateProgrammePaymentPaths(pool.programmeId)
        return { success: true, message: `Freed 1 seat in ${pool.sponsorCode} (revoked from ${reg.name}).` }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to revoke sponsor seat" }
    }
}

export async function resolveSponsorAdjustSeats(data: {
    poolId: string
    newSeatCount: number
    reason: string
}) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) return { success: false, error: auth.error }

    try {
        const [pool] = await db
            .select()
            .from(programmeSponsorshipPools)
            .where(eq(programmeSponsorshipPools.id, data.poolId))
            .limit(1)
        if (!pool) return { success: false, error: "Sponsorship pool not found" }

        const claimed = pool.seatsClaimed ?? 0
        if (!Number.isInteger(data.newSeatCount) || data.newSeatCount < claimed || data.newSeatCount < 1) {
            return { success: false, error: `New seat count must be at least ${Math.max(1, claimed)} (currently claimed).` }
        }

        const perSeat = parseFloat(pool.amountPerSeat || "0")
        const newTotal = perSeat * data.newSeatCount

        await db
            .update(programmeSponsorshipPools)
            .set({
                seatCount: data.newSeatCount,
                totalAmount: newTotal.toFixed(2),
                updatedAt: new Date(),
            })
            .where(eq(programmeSponsorshipPools.id, pool.id))

        await logPaymentResolution({
            programmeId: pool.programmeId,
            adminUserId: auth.user.id,
            targetType: "SPONSOR",
            targetId: pool.id,
            action: "SPONSOR_ADJUST_SEATS",
            amountDelta: newTotal - parseFloat(pool.totalAmount || "0"),
            reason: data.reason.trim() || `Adjusted seat count from ${pool.seatCount} to ${data.newSeatCount}`,
            beforeJson: { seatCount: pool.seatCount, totalAmount: pool.totalAmount },
            afterJson: { seatCount: data.newSeatCount, totalAmount: newTotal.toFixed(2) },
        })

        revalidateProgrammePaymentPaths(pool.programmeId)
        return { success: true, message: `Updated ${pool.sponsorCode} capacity to ${data.newSeatCount} seats.` }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to adjust seat count" }
    }
}

export async function resolveSponsorResendCodeAction(poolId: string) {
    const auth = await requirePaymentResolutionAdmin()
    if (!auth.allowed) return { success: false, error: auth.error }
    try {
        await emailSponsorCode(poolId)
        return { success: true, error: null }
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to send sponsor code email" }
    }
}
