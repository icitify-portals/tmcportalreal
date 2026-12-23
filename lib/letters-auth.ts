import { eq, and } from "drizzle-orm"
import { db } from "@/lib/db"
import { userRoles, officials } from "@/lib/db/schema"
import { getServerSession } from "@/lib/session"

export async function canAccessOfficialLetter(
    letter: {
        organizationId: string
        authorUserId?: string | null
        shareToken?: string | null
    },
    providedToken?: string | null
): Promise<boolean> {
    // 1. Valid public share token grants read/export access
    const cleanToken = (providedToken || "").trim()
    if (cleanToken && letter.shareToken && cleanToken === letter.shareToken) {
        return true
    }

    // 2. Authenticated user with jurisdiction scope or authorship
    const session = await getServerSession()
    if (!session?.user?.id) return false

    if (letter.authorUserId && letter.authorUserId === session.user.id) {
        return true
    }

    const u = session.user as any
    const rolesArr: any[] = Array.isArray(u.roles) ? u.roles : []
    const isSuperOrNational =
        Boolean(u.isSuperAdmin) ||
        rolesArr.some(
            (r) =>
                ["SUPER_ADMIN", "NATIONAL_ADMIN"].includes(
                    String(typeof r === "string" ? r : r?.code || "").toUpperCase()
                ) ||
                ["SYSTEM", "NATIONAL"].includes(
                    String(r?.jurisdictionLevel || "").toUpperCase()
                )
        )

    if (isSuperOrNational) return true

    const [roleMatch, officialMatch] = await Promise.all([
        db
            .select({ id: userRoles.id })
            .from(userRoles)
            .where(
                and(
                    eq(userRoles.userId, session.user.id),
                    eq(userRoles.organizationId, letter.organizationId),
                    eq(userRoles.isActive, true)
                )
            )
            .limit(1),
        db
            .select({ id: officials.id })
            .from(officials)
            .where(
                and(
                    eq(officials.userId, session.user.id),
                    eq(officials.organizationId, letter.organizationId)
                )
            )
            .limit(1),
    ])

    return roleMatch.length > 0 || officialMatch.length > 0
}
