import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { programmes, programmeRegistrations } from "@/lib/db/schema"
import { eq } from "drizzle-orm"

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ registrationId: string }> }
) {
    try {
        const { registrationId } = await params

        // 1. Fetch the registration and linked programme
        const [reg] = await db.select({
            id: programmeRegistrations.id,
            status: programmeRegistrations.status,
            checkInTime: programmeRegistrations.checkInTime,
            checkInWaiver: programmeRegistrations.checkInWaiver,
            meetingUrl: programmes.meetingUrl,
            startDate: programmes.startDate,
            endDate: programmes.endDate,
            attendanceWindow: programmes.attendanceWindow,
        })
        .from(programmeRegistrations)
        .innerJoin(programmes, eq(programmeRegistrations.programmeId, programmes.id))
        .where(eq(programmeRegistrations.id, registrationId))

        if (!reg) {
            return NextResponse.json({ error: "Registration not found" }, { status: 404 })
        }

        // 2. Only mark attendance if programme attendance window is open (and registration is paid/waived)
        const now = new Date()
        const startTime = new Date(reg.startDate)
        const windowHours = reg.attendanceWindow ?? 3
        const allowedStartTime = new Date(startTime.getTime() - (windowHours * 60 * 60 * 1000))
        const endTime = reg.endDate ? new Date(reg.endDate) : new Date(startTime.getTime() + (24 * 60 * 60 * 1000))
        const isEligiblePayment = reg.status === 'PAID' || reg.status === 'REGISTERED' || reg.status === 'ATTENDED' || Boolean(reg.checkInWaiver)

        if (!reg.checkInTime && isEligiblePayment && now >= allowedStartTime && now <= endTime) {
            await db.update(programmeRegistrations).set({
                checkInTime: now,
                status: 'ATTENDED',
                checkInBy: 'VIRTUAL_SELF'
            }).where(eq(programmeRegistrations.id, registrationId))
        }

        // 3. Fallback URL if no meeting URL is provided
        const redirectUrl = reg.meetingUrl || "/dashboard/member/programmes"

        return NextResponse.redirect(new URL(redirectUrl, request.url))
    } catch (error) {
        console.error("Error in virtual join:", error)
        return NextResponse.json({ error: "Internal server error" }, { status: 500 })
    }
}
