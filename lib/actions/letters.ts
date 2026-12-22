"use server"

import crypto from "crypto"
import { v4 as uuidv4 } from "uuid"
import { revalidatePath } from "next/cache"
import { eq, desc, asc, inArray, and, sql } from "drizzle-orm"
import { db } from "@/lib/db"
import {
    organizations,
    organizationLetterheads,
    officialLetters,
    userRoles,
    officials,
    users,
} from "@/lib/db/schema"
import { getServerSession } from "@/lib/session"
import { sendEmail } from "@/lib/email"
import {
    type JurisdictionTemplateType,
    type LetterheadProfile,
} from "@/lib/letterhead-templates"

function inferJurisdictionType(orgLevel: string, orgName: string): JurisdictionTemplateType {
    const upperName = (orgName || "").toUpperCase()
    if (upperName.includes("DISTRICT")) return "DISTRICT"
    const lvl = (orgLevel || "BRANCH").toUpperCase()
    if (lvl === "NATIONAL") return "NATIONAL"
    if (lvl === "STATE") return "STATE"
    if (lvl === "LOCAL_GOVERNMENT") return "LOCAL_GOVERNMENT"
    return "BRANCH"
}

function buildDefaultDisplayTitle(orgLevel: string, orgName: string): string {
    const name = (orgName || "").trim().toUpperCase()
    const type = inferJurisdictionType(orgLevel, name)
    if (type === "NATIONAL") return name.includes("HEADQUARTERS") ? name : "NATIONAL HEADQUARTERS"
    if (type === "STATE") return name.includes("STATE") ? name : `${name} STATE`
    if (type === "LOCAL_GOVERNMENT") return name.includes("LOCAL GOVERNMENT") || name.includes("LGA") ? name : `${name} LOCAL GOVERNMENT`
    if (type === "DISTRICT") return name.includes("DISTRICT") ? name : `${name} DISTRICT`
    return name.includes("BRANCH") ? name : `${name} BRANCH`
}

async function resolveUserOrgScope() {
    const session = await getServerSession()
    if (!session?.user?.id) {
        return { authenticated: false as const, isSuperOrNational: false, orgIds: [] as string[], user: null }
    }

    const u = session.user as any
    const rolesArr: any[] = Array.isArray(u.roles) ? u.roles : []
    const isSuperOrNational =
        Boolean(u.isSuperAdmin) ||
        rolesArr.some(
            (r) =>
                ["SUPER_ADMIN", "NATIONAL_ADMIN"].includes(String(typeof r === "string" ? r : r?.code || "").toUpperCase()) ||
                ["SYSTEM", "NATIONAL"].includes(String(r?.jurisdictionLevel || "").toUpperCase())
        )

    if (isSuperOrNational) {
        return { authenticated: true as const, isSuperOrNational: true, orgIds: [] as string[], user: session.user }
    }

    const [roleRows, offRows] = await Promise.all([
        db
            .select({ orgId: userRoles.organizationId })
            .from(userRoles)
            .where(and(eq(userRoles.userId, session.user.id), eq(userRoles.isActive, true))),
        db
            .select({ orgId: officials.organizationId })
            .from(officials)
            .where(eq(officials.userId, session.user.id)),
    ])

    const idSet = new Set<string>()
    for (const r of roleRows) if (r.orgId) idSet.add(r.orgId)
    for (const o of offRows) if (o.orgId) idSet.add(o.orgId)

    return {
        authenticated: true as const,
        isSuperOrNational: false,
        orgIds: Array.from(idSet),
        user: session.user,
    }
}

export async function getAuthorizedOrganizationsForLetters() {
    const scope = await resolveUserOrgScope()
    if (!scope.authenticated) return { success: false, error: "Unauthorized", organizations: [] as any[], isSuperOrNational: false }

    try {
        let rows: any[] = []
        if (scope.isSuperOrNational) {
            rows = await db
                .select({
                    id: organizations.id,
                    name: organizations.name,
                    level: organizations.level,
                    code: organizations.code,
                    address: organizations.address,
                    city: organizations.city,
                    state: organizations.state,
                    phone: organizations.phone,
                    email: organizations.email,
                })
                .from(organizations)
                .orderBy(asc(organizations.level), asc(organizations.name))
                .limit(200)
        } else if (scope.orgIds.length > 0) {
            rows = await db
                .select({
                    id: organizations.id,
                    name: organizations.name,
                    level: organizations.level,
                    code: organizations.code,
                    address: organizations.address,
                    city: organizations.city,
                    state: organizations.state,
                    phone: organizations.phone,
                    email: organizations.email,
                })
                .from(organizations)
                .where(inArray(organizations.id, scope.orgIds))
                .orderBy(asc(organizations.level), asc(organizations.name))
        }

        return {
            success: true,
            isSuperOrNational: scope.isSuperOrNational,
            organizations: rows,
        }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to load jurisdictions", organizations: [] as any[], isSuperOrNational: false }
    }
}

export async function getLetterheadForOrganization(organizationId: string): Promise<{
    success: boolean
    error?: string
    letterhead?: LetterheadProfile
}> {
    const scope = await resolveUserOrgScope()
    if (!scope.authenticated) return { success: false, error: "Unauthorized" }
    if (!scope.isSuperOrNational && !scope.orgIds.includes(organizationId)) {
        return { success: false, error: "You do not have permission for this jurisdiction." }
    }

    try {
        const [org] = await db
            .select()
            .from(organizations)
            .where(eq(organizations.id, organizationId))
            .limit(1)
        if (!org) return { success: false, error: "Organization not found" }

        const [saved] = await db
            .select()
            .from(organizationLetterheads)
            .where(eq(organizationLetterheads.organizationId, organizationId))
            .limit(1)

        if (saved) {
            return {
                success: true,
                letterhead: {
                    id: saved.id,
                    organizationId: saved.organizationId,
                    jurisdictionType: (saved.jurisdictionType as JurisdictionTemplateType) || "BRANCH",
                    displayTitle: saved.displayTitle,
                    bismillahText: saved.bismillahText || "In the name of Allah, The Beneficent, The Merciful",
                    mottoText: saved.mottoText || "Motto: Intansurullah Yansur'kum",
                    addressLine1: saved.addressLine1 || "",
                    addressLine2: saved.addressLine2 || "",
                    phoneNumbers: saved.phoneNumbers || "",
                    email: saved.email || "",
                    website: saved.website || "",
                    defaultSignatory1Name: saved.defaultSignatory1Name || "",
                    defaultSignatory1Title: saved.defaultSignatory1Title || "",
                    defaultSignatory1Image: saved.defaultSignatory1Image || "",
                    defaultSignatory2Name: saved.defaultSignatory2Name || "",
                    defaultSignatory2Title: saved.defaultSignatory2Title || "",
                    defaultSignatory2Image: saved.defaultSignatory2Image || "",
                },
            }
        }

        // Auto-build default profile from organizations table
        const inferredType = inferJurisdictionType(org.level, org.name)
        const defaultAddress = [org.address, org.city, org.state].filter(Boolean).join(", ")
        return {
            success: true,
            letterhead: {
                organizationId: org.id,
                jurisdictionType: inferredType,
                displayTitle: buildDefaultDisplayTitle(org.level, org.name),
                bismillahText: "In the name of Allah, The Beneficent, The Merciful",
                mottoText: "Motto: Intansurullah Yansur'kum",
                addressLine1: defaultAddress,
                addressLine2: "",
                phoneNumbers: org.phone || "",
                email: org.email || "",
                website: org.website || "",
                defaultSignatory1Name: "",
                defaultSignatory1Title: inferredType === "NATIONAL" ? "Amir" : inferredType === "STATE" ? "Wali" : "Wakil / Coordinator",
                defaultSignatory1Image: "",
                defaultSignatory2Name: "",
                defaultSignatory2Title: "Secretary",
                defaultSignatory2Image: "",
            },
        }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to load letterhead" }
    }
}

export async function saveOrganizationLetterhead(data: LetterheadProfile) {
    const scope = await resolveUserOrgScope()
    if (!scope.authenticated || !scope.user?.id) return { success: false, error: "Unauthorized" }
    if (!scope.isSuperOrNational && !scope.orgIds.includes(data.organizationId)) {
        return { success: false, error: "You do not have permission to edit this jurisdiction's letterhead." }
    }

    try {
        if (!data.displayTitle.trim()) {
            return { success: false, error: "Jurisdiction Display Title is required." }
        }

        const [existing] = await db
            .select({ id: organizationLetterheads.id })
            .from(organizationLetterheads)
            .where(eq(organizationLetterheads.organizationId, data.organizationId))
            .limit(1)

        const payload = {
            jurisdictionType: data.jurisdictionType || "BRANCH",
            displayTitle: data.displayTitle.trim().toUpperCase(),
            bismillahText: data.bismillahText?.trim() || "In the name of Allah, The Beneficent, The Merciful",
            mottoText: data.mottoText?.trim() || "Motto: Intansurullah Yansur'kum",
            addressLine1: data.addressLine1?.trim() || null,
            addressLine2: data.addressLine2?.trim() || null,
            phoneNumbers: data.phoneNumbers?.trim() || null,
            email: data.email?.trim() || null,
            website: data.website?.trim() || null,
            defaultSignatory1Name: data.defaultSignatory1Name?.trim() || null,
            defaultSignatory1Title: data.defaultSignatory1Title?.trim() || null,
            defaultSignatory1Image: data.defaultSignatory1Image || null,
            defaultSignatory2Name: data.defaultSignatory2Name?.trim() || null,
            defaultSignatory2Title: data.defaultSignatory2Title?.trim() || null,
            defaultSignatory2Image: data.defaultSignatory2Image || null,
            updatedBy: scope.user.id,
            updatedAt: new Date(),
        }

        if (existing) {
            await db
                .update(organizationLetterheads)
                .set(payload)
                .where(eq(organizationLetterheads.id, existing.id))
        } else {
            await db.insert(organizationLetterheads).values({
                id: uuidv4(),
                organizationId: data.organizationId,
                ...payload,
            })
        }

        revalidatePath("/dashboard/letters")
        revalidatePath("/dashboard/letters/settings")
        revalidatePath("/dashboard/letters/new")
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to save letterhead settings" }
    }
}

export async function generateNextLetterReference(organizationId: string) {
    try {
        const [org] = await db
            .select({ code: organizations.code, name: organizations.name })
            .from(organizations)
            .where(eq(organizations.id, organizationId))
            .limit(1)

        const [cntRow] = await db
            .select({ cnt: sql<number>`COUNT(*)` })
            .from(officialLetters)
            .where(eq(officialLetters.organizationId, organizationId))

        const seq = Number(cntRow?.cnt || 0) + 1
        const year = new Date().getFullYear()
        const orgTag = (org?.code || org?.name || "GEN")
            .replace(/[^A-Za-z0-9]/g, "")
            .slice(0, 6)
            .toUpperCase()
        return `TMC/${orgTag}/${year}/${String(seq).padStart(3, "0")}`
    } catch {
        return `TMC/${new Date().getFullYear()}/001`
    }
}

export async function listOfficialLetters(organizationId?: string) {
    const scope = await resolveUserOrgScope()
    if (!scope.authenticated) return { success: false, error: "Unauthorized", letters: [] as any[] }

    try {
        let whereClause: any = undefined
        if (organizationId) {
            if (!scope.isSuperOrNational && !scope.orgIds.includes(organizationId)) {
                return { success: false, error: "Unauthorized jurisdiction", letters: [] as any[] }
            }
            whereClause = eq(officialLetters.organizationId, organizationId)
        } else if (!scope.isSuperOrNational) {
            if (scope.orgIds.length === 0) return { success: true, letters: [] as any[] }
            whereClause = inArray(officialLetters.organizationId, scope.orgIds)
        }

        const rows = await db
            .select({
                letter: officialLetters,
                orgName: organizations.name,
                authorName: users.name,
            })
            .from(officialLetters)
            .leftJoin(organizations, eq(officialLetters.organizationId, organizations.id))
            .leftJoin(users, eq(officialLetters.authorUserId, users.id))
            .where(whereClause)
            .orderBy(desc(officialLetters.updatedAt))
            .limit(100)

        return {
            success: true,
            letters: rows.map((r) => ({
                ...r.letter,
                orgName: r.orgName || "",
                authorName: r.authorName || "Official",
                createdAt: r.letter.createdAt ? r.letter.createdAt.toISOString() : null,
                updatedAt: r.letter.updatedAt ? r.letter.updatedAt.toISOString() : null,
            })),
        }
    } catch (error: any) {
        return { success: false, error: error.message, letters: [] as any[] }
    }
}

export async function getOfficialLetter(letterId: string) {
    const scope = await resolveUserOrgScope()
    if (!scope.authenticated) return { success: false, error: "Unauthorized" }

    try {
        const [row] = await db
            .select()
            .from(officialLetters)
            .where(eq(officialLetters.id, letterId))
            .limit(1)
        if (!row) return { success: false, error: "Letter not found" }

        if (!scope.isSuperOrNational && !scope.orgIds.includes(row.organizationId)) {
            return { success: false, error: "Unauthorized jurisdiction" }
        }

        return {
            success: true,
            letter: {
                ...row,
                createdAt: row.createdAt ? row.createdAt.toISOString() : null,
                updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
            },
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function getOfficialLetterByShareToken(token: string) {
    try {
        const [row] = await db
            .select()
            .from(officialLetters)
            .where(eq(officialLetters.shareToken, token.trim()))
            .limit(1)
        if (!row) return null
        return row
    } catch {
        return null
    }
}

export async function saveOfficialLetter(data: {
    id?: string
    organizationId: string
    letterhead: LetterheadProfile
    referenceNo: string
    letterDate: string
    hijriDate?: string
    recipientName?: string
    recipientTitle?: string
    recipientAddress?: string
    salutation: string
    subject: string
    bodyHtml: string
    closing: string
    useSecondSignatory: boolean
    signatory1Name?: string
    signatory1Title?: string
    signatory1Image?: string
    signatory2Name?: string
    signatory2Title?: string
    signatory2Image?: string
    ccList?: string
    status: "DRAFT" | "FINALIZED"
}) {
    const scope = await resolveUserOrgScope()
    if (!scope.authenticated || !scope.user?.id) return { success: false, error: "Unauthorized" }
    if (!scope.isSuperOrNational && !scope.orgIds.includes(data.organizationId)) {
        return { success: false, error: "Unauthorized jurisdiction" }
    }

    try {
        if (!data.subject.trim()) return { success: false, error: "Letter subject / heading is required." }

        const payload = {
            organizationId: data.organizationId,
            letterheadId: data.letterhead.id || null,
            jurisdictionType: data.letterhead.jurisdictionType,
            letterheadSnapshot: data.letterhead,
            referenceNo: data.referenceNo?.trim() || null,
            letterDate: data.letterDate?.trim() || null,
            hijriDate: data.hijriDate?.trim() || null,
            recipientName: data.recipientName?.trim() || null,
            recipientTitle: data.recipientTitle?.trim() || null,
            recipientAddress: data.recipientAddress?.trim() || null,
            salutation: data.salutation?.trim() || "Assalamu alaykum warahmatullahi wabarakatuh,",
            subject: data.subject.trim(),
            bodyHtml: data.bodyHtml || "<p></p>",
            closing: data.closing?.trim() || "Wassalamu alaykum,",
            useSecondSignatory: Boolean(data.useSecondSignatory),
            signatory1Name: data.signatory1Name?.trim() || null,
            signatory1Title: data.signatory1Title?.trim() || null,
            signatory1Image: data.signatory1Image || null,
            signatory2Name: data.signatory2Name?.trim() || null,
            signatory2Title: data.signatory2Title?.trim() || null,
            signatory2Image: data.signatory2Image || null,
            ccList: data.ccList?.trim() || null,
            status: data.status || "DRAFT",
            updatedAt: new Date(),
        }

        if (data.id) {
            const [existing] = await db
                .select({ id: officialLetters.id, shareToken: officialLetters.shareToken })
                .from(officialLetters)
                .where(eq(officialLetters.id, data.id))
                .limit(1)
            const shareToken = existing?.shareToken || crypto.randomBytes(12).toString("hex")
            await db
                .update(officialLetters)
                .set({ ...payload, shareToken })
                .where(eq(officialLetters.id, data.id))

            revalidatePath("/dashboard/letters")
            revalidatePath(`/dashboard/letters/${data.id}`)
            return { success: true, id: data.id, shareToken }
        } else {
            const id = uuidv4()
            const shareToken = crypto.randomBytes(12).toString("hex")
            await db.insert(officialLetters).values({
                id,
                authorUserId: scope.user.id,
                shareToken,
                ...payload,
            })

            revalidatePath("/dashboard/letters")
            return { success: true, id, shareToken }
        }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to save letter" }
    }
}

export async function deleteOfficialLetter(letterId: string) {
    const scope = await resolveUserOrgScope()
    if (!scope.authenticated) return { success: false, error: "Unauthorized" }
    try {
        const [row] = await db
            .select({ organizationId: officialLetters.organizationId })
            .from(officialLetters)
            .where(eq(officialLetters.id, letterId))
            .limit(1)
        if (!row) return { success: false, error: "Letter not found" }
        if (!scope.isSuperOrNational && !scope.orgIds.includes(row.organizationId)) {
            return { success: false, error: "Unauthorized jurisdiction" }
        }
        await db.delete(officialLetters).where(eq(officialLetters.id, letterId))
        revalidatePath("/dashboard/letters")
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function emailOfficialLetterAction(letterId: string, toEmailsCsv: string, coverNote?: string) {
    const scope = await resolveUserOrgScope()
    if (!scope.authenticated) return { success: false, error: "Unauthorized" }

    try {
        const [letter] = await db
            .select()
            .from(officialLetters)
            .where(eq(officialLetters.id, letterId))
            .limit(1)
        if (!letter) return { success: false, error: "Letter not found" }
        if (!scope.isSuperOrNational && !scope.orgIds.includes(letter.organizationId)) {
            return { success: false, error: "Unauthorized jurisdiction" }
        }

        const recipients = toEmailsCsv
            .split(/[,;\s]+/)
            .map((e) => e.trim())
            .filter((e) => e.includes("@"))
        if (recipients.length === 0) return { success: false, error: "Enter at least one valid email address." }

        const lh = (letter.letterheadSnapshot as LetterheadProfile | null) || null
        const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://tmcng.net"
        const viewUrl = letter.shareToken ? `${appUrl}/letters/view/${letter.shareToken}` : `${appUrl}/dashboard/letters/${letter.id}`

        const res = await sendEmail({
            to: recipients,
            subject: `[${lh?.displayTitle || "THE MUSLIM CONGRESS"}] ${letter.subject}`,
            html: `
                <div style="font-family: Georgia, serif; color: #1e293b; max-width: 640px; line-height: 1.6;">
                    <div style="border-bottom: 3px solid #009B4D; padding-bottom: 12px; margin-bottom: 18px; text-align: center;">
                        <p style="margin: 0; font-size: 11px; font-weight: bold;">${lh?.bismillahText || "In the name of Allah, The Beneficent, The Merciful"}</p>
                        <h2 style="margin: 4px 0 0; color: #009B4D; font-size: 20px;">THE MUSLIM CONGRESS</h2>
                        <p style="margin: 2px 0 0; font-weight: bold; font-size: 14px;">${lh?.displayTitle || ""}</p>
                        <p style="margin: 2px 0 0; font-size: 11px; color: #475569;">${lh?.addressLine1 || ""} ${lh?.phoneNumbers ? `• ${lh.phoneNumbers}` : ""}</p>
                    </div>
                    ${coverNote ? `<p style="font-family: Arial, sans-serif; font-size: 13px; background: #f8fafc; padding: 10px 14px; border-left: 3px solid #009B4D;">${coverNote}</p>` : ""}
                    <p style="font-size: 12px; color: #475569;"><strong>Ref:</strong> ${letter.referenceNo || "N/A"} &nbsp;|&nbsp; <strong>Date:</strong> ${letter.letterDate || ""}</p>
                    <h3 style="text-transform: uppercase; text-decoration: underline; font-size: 15px;">${letter.subject}</h3>
                    <p>${letter.salutation || ""}</p>
                    <div>${letter.bodyHtml}</div>
                    <p style="margin-top: 18px;">${letter.closing || ""}</p>
                    <div style="margin-top: 22px; padding-top: 14px; border-top: 1px solid #e2e8f0; font-family: Arial, sans-serif;">
                        <a href="${viewUrl}" style="display: inline-block; background: #009B4D; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 8px; font-weight: bold; font-size: 13px;">
                            View Official Letterhead &amp; Download PDF
                        </a>
                    </div>
                </div>
            `,
            metadata: { letterId: letter.id, module: "OFFICIAL_LETTERS" },
        })

        if (!res.success) return { success: false, error: res.error || "Failed to send email" }
        return { success: true, count: recipients.length }
    } catch (error: any) {
        return { success: false, error: error.message || "Email failed" }
    }
}
