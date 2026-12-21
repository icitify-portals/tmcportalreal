import { db } from "@/lib/db"
import { programmes } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import { notFound } from "next/navigation"
import { AttendanceKiosk } from "@/components/admin/programmes/attendance-kiosk"

export const dynamic = "force-dynamic"

export default async function ProgrammeKioskPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    
    const [programme] = await db.select().from(programmes).where(eq(programmes.id, id)).limit(1)
    if (!programme) return notFound()

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4 sm:p-6 md:p-8 overflow-y-auto">
            <AttendanceKiosk
                programmeId={id}
                programmeTitle={programme.title}
                startDate={programme.startDate ? new Date(programme.startDate).toISOString() : undefined}
                endDate={programme.endDate ? new Date(programme.endDate).toISOString() : undefined}
                attendanceWindow={programme.attendanceWindow ?? 3}
            />
        </div>
    )
}
