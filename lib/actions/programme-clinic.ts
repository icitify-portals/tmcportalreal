"use server"

import axios from "axios"
import { v4 as uuidv4 } from "uuid"
import { revalidatePath } from "next/cache"
import { eq, and, or, desc, asc, sql } from "drizzle-orm"
import { db } from "@/lib/db"
import {
    programmes,
    programmeCampZones,
    programmeRegistrations,
    programmeClinicVisits,
    notifications,
    users,
} from "@/lib/db/schema"
import { getServerSession } from "@/lib/session"
import { sendEmail } from "@/lib/email"
import { checkZoneWritePermission, getProgrammeCampZones } from "@/lib/actions/programme-camp-zones"

export interface ClinicPrescriptionItem {
    drug: string
    dosage: string
    frequency: string
    duration: string
    instructions?: string
}

export interface ClinicVitals {
    bp?: string
    temp?: string
    pulse?: string
    weight?: string
}

function normalizeNgPhone(phone: string): string {
    const digits = phone.replace(/[^\d+]/g, "").replace(/^\+/, "")
    if (digits.startsWith("0") && digits.length === 11) {
        return "234" + digits.slice(1)
    }
    return digits
}

async function sendOptionalSms(phone: string, message: string) {
    const to = normalizeNgPhone(phone)
    if (!to || to.length < 10) return { sent: false, reason: "Invalid phone" }

    // 1. Termii SMS (Nigeria) if configured
    if (process.env.TERMII_API_KEY) {
        try {
            await axios.post(
                process.env.TERMII_BASE_URL || "https://api.ng.termii.com/api/sms/send",
                {
                    to,
                    from: process.env.TERMII_SENDER_ID || "TMCClinic",
                    sms: message,
                    type: "plain",
                    channel: process.env.TERMII_CHANNEL || "generic",
                    api_key: process.env.TERMII_API_KEY,
                },
                { timeout: 10000 }
            )
            return { sent: true }
        } catch (err: any) {
            console.error("Clinic Termii SMS error:", err?.response?.data || err?.message)
            return { sent: false, reason: "Termii error" }
        }
    }

    // 2. Generic SMS Webhook fallback if configured
    if (process.env.SMS_WEBHOOK_URL) {
        try {
            await axios.post(
                process.env.SMS_WEBHOOK_URL,
                { to, message },
                {
                    headers: process.env.SMS_WEBHOOK_TOKEN
                        ? { Authorization: `Bearer ${process.env.SMS_WEBHOOK_TOKEN}` }
                        : undefined,
                    timeout: 10000,
                }
            )
            return { sent: true }
        } catch (err: any) {
            console.error("Clinic SMS webhook error:", err?.message)
            return { sent: false, reason: "Webhook error" }
        }
    }

    return { sent: false, reason: "No SMS provider configured" }
}

async function notifyClinicPatient(params: {
    programmeId: string
    queueCode: string
    userId?: string | null
    patientName: string
    patientEmail?: string | null
    patientPhone?: string | null
    notifyEmail?: boolean | null
    notifySms?: boolean | null
    title: string
    message: string
    type?: "INFO" | "SUCCESS" | "WARNING"
}) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://tmcng.net"
    const trackerUrl = `${appUrl}/programmes/${params.programmeId}/clinic?code=${encodeURIComponent(params.queueCode)}`

    // 1. Always create in-portal notification if userId is linked
    if (params.userId) {
        try {
            await db.insert(notifications).values({
                id: uuidv4(),
                userId: params.userId,
                title: params.title,
                message: params.message,
                type: params.type || "INFO",
                actionUrl: `/programmes/${params.programmeId}/clinic?code=${encodeURIComponent(params.queueCode)}`,
                metadata: { queueCode: params.queueCode, programmeId: params.programmeId, module: "CAMP_CLINIC" },
            })
        } catch (err) {
            console.error("Clinic in-portal notification error:", err)
        }
    }

    // 2. Optional Email notification
    if (params.notifyEmail && params.patientEmail) {
        try {
            await sendEmail({
                to: params.patientEmail,
                subject: `[Camp Clinic ${params.queueCode}] ${params.title}`,
                html: `
                    <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 560px; line-height: 1.6;">
                        <div style="background: #15803d; color: #ffffff; padding: 16px 20px; border-radius: 10px 10px 0 0;">
                            <p style="margin: 0; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #dcfce7;">TMC Camp Clinic &amp; Pharmacy</p>
                            <h2 style="margin: 4px 0 0; font-size: 18px;">${params.title}</h2>
                        </div>
                        <div style="border: 1px solid #e2e8f0; border-top: none; padding: 20px; border-radius: 0 0 10px 10px;">
                            <p>Assalamu alaykum <strong>${params.patientName}</strong>,</p>
                            <p>${params.message}</p>
                            <div style="background: #f0fdf4; border: 1px solid #bbf7d0; padding: 12px 16px; border-radius: 8px; margin: 16px 0;">
                                <span style="font-size: 11px; color: #166534; font-weight: bold; text-transform: uppercase;">Your Clinic Queue Code</span>
                                <div style="font-size: 22px; font-weight: 900; color: #14532d; letter-spacing: 1px;">${params.queueCode}</div>
                            </div>
                            <a href="${trackerUrl}" style="display: inline-block; background: #15803d; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 8px; font-weight: bold; font-size: 14px;">
                                View Live Clinic Progress
                            </a>
                        </div>
                    </div>
                `,
                metadata: { queueCode: params.queueCode, programmeId: params.programmeId },
            })
        } catch (err) {
            console.error("Clinic email notification error:", err)
        }
    }

    // 3. Optional SMS notification
    if (params.notifySms && params.patientPhone) {
        await sendOptionalSms(
            params.patientPhone,
            `TMC Clinic (${params.queueCode}): ${params.message} Track: ${trackerUrl}`
        )
    }
}

function revalidateClinicPaths(programmeId: string) {
    revalidatePath(`/dashboard/admin/programmes/${programmeId}/clinic`)
    revalidatePath(`/programmes/${programmeId}/clinic`)
}

// ============================================================================
// 1. CHECK-IN & ISSUE QUEUE CODE (Patient Self Check-In OR Triage Desk)
// ============================================================================

export async function checkInClinicPatient(data: {
    programmeId: string
    campZoneId?: string | null
    registrationId?: string | null
    patientName: string
    patientEmail?: string
    patientPhone?: string
    gender?: string
    age?: string
    priority?: "NORMAL" | "URGENT" | "EMERGENCY"
    complaint?: string
    vitals?: ClinicVitals
    notifyEmail?: boolean
    notifySms?: boolean
}) {
    try {
        const session = await getServerSession()
        if (!data.patientName?.trim()) {
            return { success: false, error: "Patient name is required." }
        }

        // Resolve registration / userId / zone if registrationId or email matches
        let regId = data.registrationId || null
        let userId: string | null = session?.user?.id || null
        let resolvedZoneId = data.campZoneId || null
        let resolvedEmail = data.patientEmail?.trim().toLowerCase() || ""
        let resolvedPhone = data.patientPhone?.trim() || ""
        let resolvedGender = data.gender?.trim() || ""

        if (regId) {
            const [reg] = await db
                .select()
                .from(programmeRegistrations)
                .where(eq(programmeRegistrations.id, regId))
                .limit(1)
            if (reg) {
                userId = reg.userId || userId
                resolvedZoneId = resolvedZoneId || reg.campZoneId || null
                resolvedEmail = resolvedEmail || reg.email || ""
                resolvedPhone = resolvedPhone || reg.phone || ""
                resolvedGender = resolvedGender || reg.gender || ""
            }
        } else if (resolvedEmail) {
            const [reg] = await db
                .select()
                .from(programmeRegistrations)
                .where(
                    and(
                        eq(programmeRegistrations.programmeId, data.programmeId),
                        sql`LOWER(TRIM(${programmeRegistrations.email})) = ${resolvedEmail}`
                    )
                )
                .limit(1)
            if (reg) {
                regId = reg.id
                userId = reg.userId || userId
                resolvedZoneId = resolvedZoneId || reg.campZoneId || null
                resolvedPhone = resolvedPhone || reg.phone || ""
                resolvedGender = resolvedGender || reg.gender || ""
            }
        }

        // Resolve zone code for queue prefix (e.g. SW1-CL-001)
        let zonePrefix = "CL"
        if (resolvedZoneId) {
            const [z] = await db
                .select({ code: programmeCampZones.code })
                .from(programmeCampZones)
                .where(eq(programmeCampZones.id, resolvedZoneId))
                .limit(1)
            if (z?.code) {
                zonePrefix = `${z.code}-CL`
            }
        }

        const visitDate = new Date().toISOString().slice(0, 10)
        const seqWhere = resolvedZoneId
            ? and(
                  eq(programmeClinicVisits.programmeId, data.programmeId),
                  eq(programmeClinicVisits.campZoneId, resolvedZoneId),
                  eq(programmeClinicVisits.visitDate, visitDate)
              )
            : and(
                  eq(programmeClinicVisits.programmeId, data.programmeId),
                  eq(programmeClinicVisits.visitDate, visitDate)
              )

        const [maxRow] = await db
            .select({ maxSeq: sql<number>`COALESCE(MAX(${programmeClinicVisits.queueSequence}), 0)` })
            .from(programmeClinicVisits)
            .where(seqWhere)

        const nextSeq = Number(maxRow?.maxSeq || 0) + 1
        const queueCode = `${zonePrefix}-${String(nextSeq).padStart(3, "0")}`
        const id = uuidv4()

        await db.insert(programmeClinicVisits).values({
            id,
            programmeId: data.programmeId,
            campZoneId: resolvedZoneId,
            registrationId: regId,
            userId,
            queueCode,
            queueSequence: nextSeq,
            visitDate,
            patientName: data.patientName.trim(),
            patientEmail: resolvedEmail || null,
            patientPhone: resolvedPhone || null,
            gender: resolvedGender || null,
            age: data.age?.trim() || null,
            priority: data.priority || "NORMAL",
            status: "WAITING_FOR_DOCTOR",
            vitals: data.vitals || null,
            complaint: data.complaint?.trim() || null,
            notifyEmail: data.notifyEmail ?? true,
            notifySms: data.notifySms ?? false,
            checkedInAt: new Date(),
        })

        await notifyClinicPatient({
            programmeId: data.programmeId,
            queueCode,
            userId,
            patientName: data.patientName.trim(),
            patientEmail: resolvedEmail,
            patientPhone: resolvedPhone,
            notifyEmail: data.notifyEmail ?? true,
            notifySms: data.notifySms ?? false,
            title: `Clinic Queue Number Issued: ${queueCode}`,
            message: `You have been checked into the Camp Clinic with Queue Code ${queueCode}. Please wait for the Doctor to call you and track your progress live on the portal.`,
            type: "INFO",
        })

        revalidateClinicPaths(data.programmeId)
        return { success: true, visitId: id, queueCode }
    } catch (error: any) {
        console.error("checkInClinicPatient error:", error)
        return { success: false, error: error.message || "Failed to check in patient" }
    }
}

// ============================================================================
// 2. DOCTOR CONSULTATION ACTIONS
// ============================================================================

export async function startClinicConsultation(visitId: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        const [visit] = await db
            .select()
            .from(programmeClinicVisits)
            .where(eq(programmeClinicVisits.id, visitId))
            .limit(1)
        if (!visit) return { success: false, error: "Clinic visit not found" }

        const perm = await checkZoneWritePermission(visit.programmeId, visit.campZoneId)
        if (!perm.allowed) return { success: false, error: perm.error || "Unauthorized" }

        const doctorName = session.user.name || session.user.email || "Camp Doctor"
        await db
            .update(programmeClinicVisits)
            .set({
                status: "WITH_DOCTOR",
                doctorId: session.user.id,
                doctorName,
                consultationStartedAt: visit.consultationStartedAt || new Date(),
                updatedAt: new Date(),
            })
            .where(eq(programmeClinicVisits.id, visitId))

        await notifyClinicPatient({
            programmeId: visit.programmeId,
            queueCode: visit.queueCode,
            userId: visit.userId,
            patientName: visit.patientName,
            patientEmail: visit.patientEmail,
            patientPhone: visit.patientPhone,
            notifyEmail: visit.notifyEmail,
            notifySms: visit.notifySms,
            title: `Doctor Ready for ${visit.queueCode}`,
            message: `Dr. ${doctorName} is ready to see you now. Please proceed to the Consultation Desk.`,
            type: "INFO",
        })

        revalidateClinicPaths(visit.programmeId)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to start consultation" }
    }
}

export async function saveClinicConsultation(data: {
    visitId: string
    complaint: string
    clinicalNotes?: string
    diagnosis?: string
    vitals?: ClinicVitals
    prescriptions: ClinicPrescriptionItem[]
    nextStatus: "WITH_DOCTOR" | "SENT_TO_PHARMACY" | "READY_FOR_PICKUP" | "IN_OBSERVATION" | "REFERRED" | "COMPLETED"
}) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        const [visit] = await db
            .select()
            .from(programmeClinicVisits)
            .where(eq(programmeClinicVisits.id, data.visitId))
            .limit(1)
        if (!visit) return { success: false, error: "Clinic visit not found" }

        const perm = await checkZoneWritePermission(visit.programmeId, visit.campZoneId)
        if (!perm.allowed) return { success: false, error: perm.error || "Unauthorized" }

        const doctorName = session.user.name || session.user.email || "Camp Doctor"
        const cleanPrescriptions = (data.prescriptions || []).filter((p) => p.drug && p.drug.trim().length > 0)
        const now = new Date()

        await db
            .update(programmeClinicVisits)
            .set({
                complaint: data.complaint.trim(),
                clinicalNotes: data.clinicalNotes?.trim() || null,
                diagnosis: data.diagnosis?.trim() || null,
                vitals: data.vitals || visit.vitals,
                prescriptions: cleanPrescriptions,
                status: data.nextStatus,
                doctorId: session.user.id,
                doctorName,
                consultationStartedAt: visit.consultationStartedAt || now,
                sentToPharmacyAt: data.nextStatus === "SENT_TO_PHARMACY" || data.nextStatus === "READY_FOR_PICKUP" ? now : visit.sentToPharmacyAt,
                readyForPickupAt: data.nextStatus === "READY_FOR_PICKUP" ? now : visit.readyForPickupAt,
                dispensedAt: data.nextStatus === "COMPLETED" ? now : visit.dispensedAt,
                updatedAt: now,
            })
            .where(eq(programmeClinicVisits.id, data.visitId))

        if (data.nextStatus === "SENT_TO_PHARMACY") {
            await notifyClinicPatient({
                programmeId: visit.programmeId,
                queueCode: visit.queueCode,
                userId: visit.userId,
                patientName: visit.patientName,
                patientEmail: visit.patientEmail,
                patientPhone: visit.patientPhone,
                notifyEmail: visit.notifyEmail,
                notifySms: visit.notifySms,
                title: `Prescription Sent to Pharmacy (${visit.queueCode})`,
                message: `Your doctor has documented your visit and sent ${cleanPrescriptions.length} prescribed item(s) to the Camp Pharmacy. Please watch the portal for your pickup alert.`,
                type: "INFO",
            })
        } else if (data.nextStatus === "READY_FOR_PICKUP") {
            await notifyClinicPatient({
                programmeId: visit.programmeId,
                queueCode: visit.queueCode,
                userId: visit.userId,
                patientName: visit.patientName,
                patientEmail: visit.patientEmail,
                patientPhone: visit.patientPhone,
                notifyEmail: visit.notifyEmail,
                notifySms: visit.notifySms,
                title: `Move to Pharmacy for Pickup (${visit.queueCode})`,
                message: `Your medication for ticket ${visit.queueCode} is ready. Please move to the Pharmacy Desk now to collect your prescription.`,
                type: "SUCCESS",
            })
        } else if (data.nextStatus === "COMPLETED") {
            await notifyClinicPatient({
                programmeId: visit.programmeId,
                queueCode: visit.queueCode,
                userId: visit.userId,
                patientName: visit.patientName,
                patientEmail: visit.patientEmail,
                patientPhone: visit.patientPhone,
                notifyEmail: visit.notifyEmail,
                notifySms: visit.notifySms,
                title: `Clinic Visit Completed (${visit.queueCode})`,
                message: `Your consultation has been completed. Wishing you quick recovery (Shafakallahu).`,
                type: "SUCCESS",
            })
        }

        revalidateClinicPaths(visit.programmeId)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to save consultation" }
    }
}

// ============================================================================
// 3. PHARMACY DISPENSING ACTIONS
// ============================================================================

export async function markClinicReadyForPickup(visitId: string, pharmacyNotes?: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        const [visit] = await db
            .select()
            .from(programmeClinicVisits)
            .where(eq(programmeClinicVisits.id, visitId))
            .limit(1)
        if (!visit) return { success: false, error: "Clinic visit not found" }

        const perm = await checkZoneWritePermission(visit.programmeId, visit.campZoneId)
        if (!perm.allowed) return { success: false, error: perm.error || "Unauthorized" }

        const pharmacistName = session.user.name || session.user.email || "Camp Pharmacist"
        const now = new Date()

        await db
            .update(programmeClinicVisits)
            .set({
                status: "READY_FOR_PICKUP",
                pharmacistId: session.user.id,
                pharmacistName,
                pharmacyNotes: pharmacyNotes?.trim() || visit.pharmacyNotes,
                readyForPickupAt: now,
                updatedAt: now,
            })
            .where(eq(programmeClinicVisits.id, visitId))

        await notifyClinicPatient({
            programmeId: visit.programmeId,
            queueCode: visit.queueCode,
            userId: visit.userId,
            patientName: visit.patientName,
            patientEmail: visit.patientEmail,
            patientPhone: visit.patientPhone,
            notifyEmail: visit.notifyEmail,
            notifySms: visit.notifySms,
            title: `Medication Ready — Move to Pharmacy (${visit.queueCode})`,
            message: `Your medication for ticket ${visit.queueCode} is ready at the Camp Pharmacy Desk. Please move to the Pharmacy now and show your queue code to pick it up.`,
            type: "SUCCESS",
        })

        revalidateClinicPaths(visit.programmeId)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to update pharmacy status" }
    }
}

export async function markClinicDispensed(visitId: string, pharmacyNotes?: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        const [visit] = await db
            .select()
            .from(programmeClinicVisits)
            .where(eq(programmeClinicVisits.id, visitId))
            .limit(1)
        if (!visit) return { success: false, error: "Clinic visit not found" }

        const perm = await checkZoneWritePermission(visit.programmeId, visit.campZoneId)
        if (!perm.allowed) return { success: false, error: perm.error || "Unauthorized" }

        const pharmacistName = session.user.name || session.user.email || "Camp Pharmacist"
        const now = new Date()

        await db
            .update(programmeClinicVisits)
            .set({
                status: "COMPLETED",
                pharmacistId: session.user.id,
                pharmacistName,
                pharmacyNotes: pharmacyNotes?.trim() || visit.pharmacyNotes,
                dispensedAt: now,
                updatedAt: now,
            })
            .where(eq(programmeClinicVisits.id, visitId))

        await notifyClinicPatient({
            programmeId: visit.programmeId,
            queueCode: visit.queueCode,
            userId: visit.userId,
            patientName: visit.patientName,
            patientEmail: visit.patientEmail,
            patientPhone: visit.patientPhone,
            notifyEmail: visit.notifyEmail,
            notifySms: visit.notifySms,
            title: `Medication Dispensed (${visit.queueCode})`,
            message: `Your medication has been dispensed by ${pharmacistName}. Please follow the dosage instructions on your portal. Shafakallahu!`,
            type: "SUCCESS",
        })

        revalidateClinicPaths(visit.programmeId)
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to mark dispensed" }
    }
}

// ============================================================================
// 4. QUERIES (ADMIN DESK & PATIENT LIVE TRACKER)
// ============================================================================

export async function getClinicAdminDashboard(programmeId: string, zoneCode?: string) {
    try {
        const session = await getServerSession()
        if (!session?.user?.id) return { success: false, error: "Unauthorized" }

        const [programme] = await db
            .select({ id: programmes.id, title: programmes.title, venue: programmes.venue })
            .from(programmes)
            .where(eq(programmes.id, programmeId))
            .limit(1)
        if (!programme) return { success: false, error: "Programme not found" }

        const { data: zones } = await getProgrammeCampZones(programmeId)
        const activeZone =
            zoneCode && zoneCode !== "ALL"
                ? zones.find((z) => z.code.toLowerCase() === zoneCode.toLowerCase() || z.id === zoneCode) || null
                : null

        const whereClause = activeZone
            ? and(eq(programmeClinicVisits.programmeId, programmeId), eq(programmeClinicVisits.campZoneId, activeZone.id))
            : eq(programmeClinicVisits.programmeId, programmeId)

        const rows = await db
            .select({
                visit: programmeClinicVisits,
                zoneCode: programmeCampZones.code,
                zoneName: programmeCampZones.name,
            })
            .from(programmeClinicVisits)
            .leftJoin(programmeCampZones, eq(programmeClinicVisits.campZoneId, programmeCampZones.id))
            .where(whereClause)
            .orderBy(desc(programmeClinicVisits.checkedInAt))

        const visits = rows.map((r) => ({
            ...r.visit,
            zoneCode: r.zoneCode || "",
            zoneName: r.zoneName || "",
            prescriptions: Array.isArray(r.visit.prescriptions) ? r.visit.prescriptions : [],
            vitals: (r.visit.vitals as ClinicVitals | null) || {},
            checkedInAt: r.visit.checkedInAt ? r.visit.checkedInAt.toISOString() : null,
            consultationStartedAt: r.visit.consultationStartedAt ? r.visit.consultationStartedAt.toISOString() : null,
            sentToPharmacyAt: r.visit.sentToPharmacyAt ? r.visit.sentToPharmacyAt.toISOString() : null,
            readyForPickupAt: r.visit.readyForPickupAt ? r.visit.readyForPickupAt.toISOString() : null,
            dispensedAt: r.visit.dispensedAt ? r.visit.dispensedAt.toISOString() : null,
        }))

        const stats = {
            total: visits.length,
            waiting: visits.filter((v) => v.status === "WAITING_FOR_DOCTOR").length,
            withDoctor: visits.filter((v) => v.status === "WITH_DOCTOR").length,
            sentToPharmacy: visits.filter((v) => v.status === "SENT_TO_PHARMACY").length,
            readyForPickup: visits.filter((v) => v.status === "READY_FOR_PICKUP").length,
            observationOrReferred: visits.filter((v) => v.status === "IN_OBSERVATION" || v.status === "REFERRED").length,
            completed: visits.filter((v) => v.status === "COMPLETED").length,
        }

        return {
            success: true,
            programme,
            zones: zones.map((z) => ({ id: z.id, code: z.code, name: z.name })),
            visits,
            stats,
        }
    } catch (error: any) {
        console.error("getClinicAdminDashboard error:", error)
        return { success: false, error: error.message || "Failed to load clinic dashboard" }
    }
}

export async function searchClinicDelegates(programmeId: string, query: string) {
    try {
        const q = query.trim().toLowerCase()
        if (!q || q.length < 2) return { success: true, data: [] as any[] }

        const pattern = `%${q}%`
        const rows = await db
            .select({
                id: programmeRegistrations.id,
                name: programmeRegistrations.name,
                email: programmeRegistrations.email,
                phone: programmeRegistrations.phone,
                gender: programmeRegistrations.gender,
                state: programmeRegistrations.state,
                campZoneId: programmeRegistrations.campZoneId,
                zoneCode: programmeCampZones.code,
            })
            .from(programmeRegistrations)
            .leftJoin(programmeCampZones, eq(programmeRegistrations.campZoneId, programmeCampZones.id))
            .where(
                and(
                    eq(programmeRegistrations.programmeId, programmeId),
                    or(
                        sql`LOWER(${programmeRegistrations.name}) LIKE ${pattern}`,
                        sql`LOWER(${programmeRegistrations.email}) LIKE ${pattern}`,
                        sql`LOWER(COALESCE(${programmeRegistrations.phone}, '')) LIKE ${pattern}`,
                        eq(programmeRegistrations.id, query.trim())
                    )
                )
            )
            .limit(10)

        return { success: true, data: rows }
    } catch (error: any) {
        return { success: false, data: [] as any[], error: error.message }
    }
}

export async function getPatientClinicTracker(
    programmeId: string,
    options?: { regId?: string; queueCode?: string }
) {
    try {
        const session = await getServerSession()
        const [programme] = await db
            .select({ id: programmes.id, title: programmes.title, venue: programmes.venue })
            .from(programmes)
            .where(eq(programmes.id, programmeId))
            .limit(1)
        if (!programme) return { success: false, error: "Programme not found" }

        const { data: zones } = await getProgrammeCampZones(programmeId)

        // Resolve delegate registration if available
        let delegate: any = null
        if (options?.regId) {
            const [r] = await db
                .select()
                .from(programmeRegistrations)
                .where(and(eq(programmeRegistrations.id, options.regId), eq(programmeRegistrations.programmeId, programmeId)))
                .limit(1)
            if (r) delegate = r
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
            if (r) delegate = r
        }

        // Find matching clinic visits
        const visitConds = []
        if (options?.queueCode?.trim()) {
            visitConds.push(sql`UPPER(TRIM(${programmeClinicVisits.queueCode})) = UPPER(TRIM(${options.queueCode.trim()}))`)
        }
        if (delegate?.id) visitConds.push(eq(programmeClinicVisits.registrationId, delegate.id))
        if (session?.user?.id) visitConds.push(eq(programmeClinicVisits.userId, session.user.id))
        if (session?.user?.email) {
            visitConds.push(sql`LOWER(TRIM(COALESCE(${programmeClinicVisits.patientEmail}, ''))) = LOWER(TRIM(${session.user.email}))`)
        }

        let visits: any[] = []
        if (visitConds.length > 0) {
            const rows = await db
                .select({
                    visit: programmeClinicVisits,
                    zoneCode: programmeCampZones.code,
                    zoneName: programmeCampZones.name,
                })
                .from(programmeClinicVisits)
                .leftJoin(programmeCampZones, eq(programmeClinicVisits.campZoneId, programmeCampZones.id))
                .where(and(eq(programmeClinicVisits.programmeId, programmeId), or(...visitConds)))
                .orderBy(desc(programmeClinicVisits.checkedInAt))
                .limit(15)

            // Compute live "ahead in queue" count for WAITING_FOR_DOCTOR visits
            visits = await Promise.all(
                rows.map(async (r) => {
                    let aheadCount = 0
                    if (r.visit.status === "WAITING_FOR_DOCTOR") {
                        const queueWhere = r.visit.campZoneId
                            ? and(
                                  eq(programmeClinicVisits.programmeId, programmeId),
                                  eq(programmeClinicVisits.campZoneId, r.visit.campZoneId),
                                  eq(programmeClinicVisits.visitDate, r.visit.visitDate),
                                  eq(programmeClinicVisits.status, "WAITING_FOR_DOCTOR"),
                                  sql`${programmeClinicVisits.queueSequence} < ${r.visit.queueSequence}`
                              )
                            : and(
                                  eq(programmeClinicVisits.programmeId, programmeId),
                                  eq(programmeClinicVisits.visitDate, r.visit.visitDate),
                                  eq(programmeClinicVisits.status, "WAITING_FOR_DOCTOR"),
                                  sql`${programmeClinicVisits.queueSequence} < ${r.visit.queueSequence}`
                              )
                        const [c] = await db.select({ cnt: sql<number>`COUNT(*)` }).from(programmeClinicVisits).where(queueWhere)
                        aheadCount = Number(c?.cnt || 0)
                    }

                    return {
                        ...r.visit,
                        zoneCode: r.zoneCode || "",
                        zoneName: r.zoneName || "",
                        aheadCount,
                        prescriptions: Array.isArray(r.visit.prescriptions) ? r.visit.prescriptions : [],
                        vitals: (r.visit.vitals as ClinicVitals | null) || {},
                        checkedInAt: r.visit.checkedInAt ? r.visit.checkedInAt.toISOString() : null,
                        consultationStartedAt: r.visit.consultationStartedAt ? r.visit.consultationStartedAt.toISOString() : null,
                        sentToPharmacyAt: r.visit.sentToPharmacyAt ? r.visit.sentToPharmacyAt.toISOString() : null,
                        readyForPickupAt: r.visit.readyForPickupAt ? r.visit.readyForPickupAt.toISOString() : null,
                        dispensedAt: r.visit.dispensedAt ? r.visit.dispensedAt.toISOString() : null,
                    }
                })
            )
        }

        return {
            success: true,
            programme,
            zones: zones.map((z) => ({ id: z.id, code: z.code, name: z.name })),
            delegate: delegate
                ? {
                      id: delegate.id,
                      name: delegate.name,
                      email: delegate.email,
                      phone: delegate.phone || "",
                      gender: delegate.gender || "",
                      campZoneId: delegate.campZoneId || "",
                  }
                : session?.user
                ? {
                      id: null,
                      name: session.user.name || "",
                      email: session.user.email || "",
                      phone: "",
                      gender: "",
                      campZoneId: "",
                  }
                : null,
            visits,
        }
    } catch (error: any) {
        console.error("getPatientClinicTracker error:", error)
        return { success: false, error: error.message || "Failed to load clinic tracker" }
    }
}
