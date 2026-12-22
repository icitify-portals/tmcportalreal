import Redis from "ioredis"

const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379"

const globalForExamRedis = globalThis as unknown as {
    examRedis: Redis | undefined
}

function getClient(): Redis | null {
    try {
        if (!globalForExamRedis.examRedis) {
            const client = new Redis(REDIS_URL, {
                maxRetriesPerRequest: 1,
                connectTimeout: 2000,
                lazyConnect: true,
                enableOfflineQueue: false,
            })
            client.on("error", () => {
                // Swallow transient connection errors; callers gracefully fall back to MySQL
            })
            globalForExamRedis.examRedis = client
        }
        return globalForExamRedis.examRedis
    } catch {
        return null
    }
}

export interface CachedAssessmentBundle {
    assessment: {
        id: string
        programmeId: string
        campClassId: string | null
        title: string
        type: string
        scope: string
        durationMinutes: number
        passMarkPercent: number
        weightPercent: number
        maxAttempts: number
        shuffleQuestions: boolean
        isPublished: boolean
        startsAt: string | null
        endsAt: string | null
    }
    questions: Array<{
        id: string
        questionType: string
        prompt: string
        options: string[]
        correctOptionIndex: number | null
        maxMarks: number
    }>
}

const ASSESS_TTL_SEC = 300 // 5 minutes
const DRAFT_TTL_SEC = 14400 // 4 hours

export async function getCachedAssessmentBundle(assessmentId: string): Promise<CachedAssessmentBundle | null> {
    const r = getClient()
    if (!r) return null
    try {
        const raw = await r.get(`nitp:assess:v1:${assessmentId}`)
        return raw ? (JSON.parse(raw) as CachedAssessmentBundle) : null
    } catch {
        return null
    }
}

export async function setCachedAssessmentBundle(assessmentId: string, bundle: CachedAssessmentBundle): Promise<void> {
    const r = getClient()
    if (!r) return
    try {
        await r.set(`nitp:assess:v1:${assessmentId}`, JSON.stringify(bundle), "EX", ASSESS_TTL_SEC)
    } catch {
        // Non-fatal
    }
}

export async function invalidateCachedAssessmentBundle(assessmentId: string): Promise<void> {
    const r = getClient()
    if (!r) return
    try {
        await r.del(`nitp:assess:v1:${assessmentId}`)
    } catch {
        // Non-fatal
    }
}

export interface ExamDraftPayload {
    answers: Record<string, { selectedOptionIndex?: number | null; theoryAnswerText?: string }>
    updatedAt: number
}

export async function saveExamDraftToRedis(attemptId: string, payload: ExamDraftPayload): Promise<boolean> {
    const r = getClient()
    if (!r) return false
    try {
        await r.set(`nitp:exam:draft:${attemptId}`, JSON.stringify(payload), "EX", DRAFT_TTL_SEC)
        return true
    } catch {
        return false
    }
}

export async function getExamDraftFromRedis(attemptId: string): Promise<ExamDraftPayload | null> {
    const r = getClient()
    if (!r) return null
    try {
        const raw = await r.get(`nitp:exam:draft:${attemptId}`)
        return raw ? (JSON.parse(raw) as ExamDraftPayload) : null
    } catch {
        return null
    }
}

export async function clearExamDraftInRedis(attemptId: string): Promise<void> {
    const r = getClient()
    if (!r) return
    try {
        await r.del(`nitp:exam:draft:${attemptId}`)
    } catch {
        // Non-fatal
    }
}
