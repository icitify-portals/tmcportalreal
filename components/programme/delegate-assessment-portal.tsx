"use client"

import { useEffect, useState, useRef } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
    ArrowLeft,
    GraduationCap,
    BookOpen,
    Clock,
    CheckCircle2,
    Award,
    Loader2,
    Play,
    Send,
    Save,
} from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import {
    selectOwnCampClass,
    startAssessmentAttempt,
    saveAssessmentDraftAnswers,
    submitAssessmentAttempt,
} from "@/lib/actions/programme-assessments"

interface DelegateAssessmentPortalProps {
    programmeId: string
    initialData: {
        programme: { id: string; title: string }
        config: {
            passMarkPercent: number
            distinctionPercent: number
            allowSelfClassPick: boolean
        }
        classes: Array<{ id: string; code: string; name: string; description: string; language: string }>
        delegate: {
            id: string
            name: string
            email: string
            status: string
            campClassId: string | null
            className: string | null
        } | null
        assessments: any[]
        summary: {
            hasAssessments: boolean
            finalPercentage: number | null
            tier: "EXCELLENCE" | "MERIT" | "PARTICIPATION"
            certificateTitle: string
            passed: boolean
            className: string | null
            completedCount: number
            totalApplicable: number
        } | null
    }
    regId?: string
}

export function DelegateAssessmentPortal({ programmeId, initialData, regId }: DelegateAssessmentPortalProps) {
    const { programme, config, classes, delegate, assessments, summary } = initialData

    const [pickingClass, setPickingClass] = useState(false)
    const [startingId, setStartingId] = useState<string | null>(null)

    // Active Exam Runner State
    const [activeAttempt, setActiveAttempt] = useState<{
        id: string
        title: string
        durationMinutes: number
        startedAt: string
    } | null>(null)
    const [examQuestions, setExamQuestions] = useState<any[]>([])
    const [answers, setAnswers] = useState<Record<string, { selectedOptionIndex?: number | null; theoryAnswerText?: string }>>({})
    const [secondsLeft, setSecondsLeft] = useState<number>(0)
    const [submitting, setSubmitting] = useState(false)
    const [savingDraft, setSavingDraft] = useState(false)
    const [offlineNotice, setOfflineNotice] = useState(false)

    const answersRef = useRef(answers)
    answersRef.current = answers
    const dirtyRef = useRef(false)
    const autoSubmittedRef = useRef(false)

    const draftStorageKey = (attemptId: string) => `nitp_exam_draft_${attemptId}`

    const updateAnswer = (
        questionId: string,
        patch: { selectedOptionIndex?: number | null; theoryAnswerText?: string }
    ) => {
        setAnswers((prev) => {
            const next = {
                ...prev,
                [questionId]: { ...prev[questionId], ...patch },
            }
            dirtyRef.current = true
            if (activeAttempt) {
                try {
                    localStorage.setItem(
                        draftStorageKey(activeAttempt.id),
                        JSON.stringify({ answers: next, updatedAt: Date.now() })
                    )
                } catch {
                    // Ignore storage quota errors
                }
            }
            return next
        })
    }

    // Countdown timer + dirty-only jittered (45-65s) Redis auto-save
    useEffect(() => {
        if (!activeAttempt) return
        autoSubmittedRef.current = false

        const endMs = new Date(activeAttempt.startedAt).getTime() + activeAttempt.durationMinutes * 60 * 1000
        const updateTimer = () => {
            const left = Math.max(0, Math.floor((endMs - Date.now()) / 1000))
            setSecondsLeft(left)
            if (left === 0 && !autoSubmittedRef.current) {
                autoSubmittedRef.current = true
                // Random 0-8s jitter prevents 1,000 simultaneous timers hitting the server at the exact same ms
                const jitterMs = Math.floor(Math.random() * 8000)
                setTimeout(() => handleSubmitExam(true), jitterMs)
            }
        }
        updateTimer()
        const tick = setInterval(updateTimer, 1000)

        // Jittered 45s-65s interval, syncing ONLY when dirty
        const syncIntervalMs = 45000 + Math.floor(Math.random() * 20000)
        const autoSave = setInterval(async () => {
            if (!dirtyRef.current) return
            const payload = Object.entries(answersRef.current).map(([questionId, v]) => ({
                questionId,
                selectedOptionIndex: v.selectedOptionIndex ?? null,
                theoryAnswerText: v.theoryAnswerText ?? "",
            }))
            if (payload.length > 0) {
                setSavingDraft(true)
                try {
                    const res = await saveAssessmentDraftAnswers(activeAttempt.id, payload)
                    if (res.success) {
                        dirtyRef.current = false
                        setOfflineNotice(false)
                    } else {
                        setOfflineNotice(true)
                    }
                } catch {
                    setOfflineNotice(true)
                } finally {
                    setSavingDraft(false)
                }
            }
        }, syncIntervalMs)

        return () => {
            clearInterval(tick)
            clearInterval(autoSave)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeAttempt])

    async function handlePickClass(classId: string) {
        setPickingClass(true)
        const res = await selectOwnCampClass(programmeId, classId, regId || delegate?.id)
        setPickingClass(false)
        if (res.success) {
            toast.success(`Joined ${res.className} class!`)
            window.location.reload()
        } else {
            toast.error(res.error || "Could not select class")
        }
    }

    async function handleStartExam(assessmentId: string) {
        setStartingId(assessmentId)
        const res = await startAssessmentAttempt(assessmentId, regId || delegate?.id)
        setStartingId(null)
        if (res.success && res.attempt && res.questions) {
            setActiveAttempt(res.attempt)
            setExamQuestions(res.questions)
            const initial: Record<string, { selectedOptionIndex?: number | null; theoryAnswerText?: string }> = {}
            for (const q of res.questions) {
                initial[q.id] = {
                    selectedOptionIndex: q.savedSelectedOptionIndex,
                    theoryAnswerText: q.savedTheoryAnswerText,
                }
            }
            // Merge any newer offline localStorage backup for this attempt
            try {
                const rawLocal = localStorage.getItem(draftStorageKey(res.attempt.id))
                if (rawLocal) {
                    const parsed = JSON.parse(rawLocal)
                    if (parsed?.answers && typeof parsed.answers === "object") {
                        for (const [qId, val] of Object.entries(parsed.answers as Record<string, any>)) {
                            if (val && (val.selectedOptionIndex !== null && val.selectedOptionIndex !== undefined || val.theoryAnswerText)) {
                                initial[qId] = { ...initial[qId], ...val }
                            }
                        }
                        dirtyRef.current = true
                    }
                }
            } catch {
                // Ignore localStorage read errors
            }
            setAnswers(initial)
        } else {
            toast.error(res.error || "Could not start test")
        }
    }

    async function handleSubmitExam(isAuto = false) {
        if (!activeAttempt || submitting) return
        if (!isAuto && !confirm("Submit your assessment now? You cannot edit answers after submission.")) return
        setSubmitting(true)
        const payload = examQuestions.map((q) => ({
            questionId: q.id,
            selectedOptionIndex: answersRef.current[q.id]?.selectedOptionIndex ?? null,
            theoryAnswerText: answersRef.current[q.id]?.theoryAnswerText ?? "",
        }))

        // Retry up to 3 times with backoff so transient camp network blips never lose a submission
        let res: any = null
        for (let attemptNo = 1; attemptNo <= 3; attemptNo++) {
            try {
                res = await submitAssessmentAttempt(activeAttempt.id, payload)
                if (res?.success) break
            } catch {
                // retry on transient network drop
            }
            if (attemptNo < 3) {
                await new Promise((r) => setTimeout(r, attemptNo * 1500))
            }
        }

        setSubmitting(false)
        if (res?.success) {
            try {
                localStorage.removeItem(draftStorageKey(activeAttempt.id))
            } catch {}
            toast.success(
                res.gradingStatus === "GRADED"
                    ? `Submitted! Score: ${res.percentage}% (${res.passed ? "PASSED" : "BELOW PASS MARK"})`
                    : "Submitted! Your short theory answers are awaiting examiner grading."
            )
            setActiveAttempt(null)
            window.location.reload()
        } else {
            setOfflineNotice(true)
            toast.error(
                res?.error ||
                    "Network issue during submission. Your answers are safely saved on this device — please tap Submit again when signal returns."
            )
        }
    }

    // Active Exam Player View
    if (activeAttempt) {
        const mins = Math.floor(secondsLeft / 60)
        const secs = secondsLeft % 60
        return (
            <div className="max-w-3xl mx-auto space-y-4">
                <div className="sticky top-2 z-20 bg-emerald-900 text-white p-4 rounded-2xl shadow-lg flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <p className="text-[10px] uppercase tracking-widest text-emerald-200 font-bold">Assessment In Progress</p>
                        <h2 className="font-black text-base sm:text-lg">{activeAttempt.title}</h2>
                    </div>
                    <div className="flex items-center gap-3">
                        {offlineNotice && (
                            <span className="text-[11px] bg-amber-500 text-amber-950 font-bold px-2 py-0.5 rounded-full">
                                Saved Locally (Offline Safe)
                            </span>
                        )}
                        {savingDraft && (
                            <span className="text-[11px] text-emerald-200 flex items-center gap-1">
                                <Save className="w-3.5 h-3.5" /> Saving...
                            </span>
                        )}
                        <div className={`px-3 py-1.5 rounded-xl font-mono font-black text-lg flex items-center gap-1.5 ${secondsLeft < 180 ? "bg-red-600 animate-pulse" : "bg-white/15"}`}>
                            <Clock className="w-4 h-4" />
                            {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
                        </div>
                    </div>
                </div>

                <div className="space-y-4">
                    {examQuestions.map((q, idx) => (
                        <Card key={q.id}>
                            <CardHeader className="pb-2">
                                <div className="flex items-center justify-between">
                                    <Badge variant="outline">Question {idx + 1} of {examQuestions.length}</Badge>
                                    <span className="text-xs font-bold text-emerald-700">{q.maxMarks} mark(s)</span>
                                </div>
                                <CardTitle className="text-sm sm:text-base font-bold pt-2 leading-snug">{q.prompt}</CardTitle>
                            </CardHeader>
                            <CardContent>
                                {q.questionType === "SHORT_THEORY" ? (
                                    <Textarea
                                        rows={4}
                                        placeholder="Write your short answer here..."
                                        value={answers[q.id]?.theoryAnswerText || ""}
                                        onChange={(e) => updateAnswer(q.id, { theoryAnswerText: e.target.value })}
                                    />
                                ) : (
                                    <div className="space-y-2">
                                        {(q.options || []).map((opt: string, optIdx: number) => {
                                            const selected = answers[q.id]?.selectedOptionIndex === optIdx
                                            return (
                                                <button
                                                    key={optIdx}
                                                    type="button"
                                                    onClick={() => updateAnswer(q.id, { selectedOptionIndex: optIdx })}
                                                    className={`w-full text-left p-3 rounded-xl border text-sm transition-all flex items-center gap-2.5 ${
                                                        selected
                                                            ? "bg-emerald-50 border-emerald-600 font-bold text-emerald-950"
                                                            : "bg-white hover:bg-gray-50 border-gray-200"
                                                    }`}
                                                >
                                                    <span
                                                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                                                            selected ? "bg-emerald-700 text-white" : "bg-gray-100 text-gray-600"
                                                        }`}
                                                    >
                                                        {String.fromCharCode(65 + optIdx)}
                                                    </span>
                                                    <span>{opt}</span>
                                                </button>
                                            )
                                        })}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    ))}
                </div>

                <Button
                    size="lg"
                    disabled={submitting}
                    onClick={() => handleSubmitExam(false)}
                    className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-black text-base h-12"
                >
                    {submitting ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <Send className="w-5 h-5 mr-2" />}
                    Submit Assessment
                </Button>
            </div>
        )
    }

    // Main Delegate Portal View
    return (
        <div className="max-w-3xl mx-auto space-y-5">
            <div className="flex items-center justify-between">
                <Button variant="outline" size="sm" asChild className="bg-white">
                    <Link href={regId || delegate?.id ? `/programmes/registrations/${regId || delegate?.id}/slip` : "/dashboard/member/programmes"}>
                        <ArrowLeft className="w-4 h-4 mr-1.5" />
                        Back to Slip
                    </Link>
                </Button>
                {delegate?.className && (
                    <Badge className="bg-emerald-700 text-white px-3 py-1">Class: {delegate.className}</Badge>
                )}
            </div>

            <div className="bg-gradient-to-r from-emerald-800 via-green-700 to-emerald-900 text-white p-5 rounded-2xl shadow-md">
                <div className="flex items-center gap-2 text-emerald-200 text-xs font-bold uppercase tracking-widest">
                    <GraduationCap className="w-4 h-4" />
                    Camp Classes &amp; Lecture Assessments
                </div>
                <h1 className="text-xl sm:text-2xl font-black mt-1">{programme.title}</h1>
                <p className="text-xs sm:text-sm text-emerald-100 mt-1">
                    Pass Mark: <strong>{config.passMarkPercent}%</strong> (Certificate of Merit) • Distinction: <strong>{config.distinctionPercent}%</strong> (Certificate of Excellence)
                </p>
            </div>

            {!delegate ? (
                <Card>
                    <CardContent className="p-8 text-center space-y-3">
                        <p className="font-bold text-gray-800">Sign in or open this page from your Access Slip to take your class tests.</p>
                        <Button asChild className="bg-emerald-700 hover:bg-emerald-800 text-white">
                            <Link href={`/auth/signin?callbackUrl=${encodeURIComponent(`/programmes/${programmeId}/assessments`)}`}>
                                Sign In to Portal
                            </Link>
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <>
                    {/* Standing Summary Card */}
                    {summary && summary.hasAssessments && (
                        <Card className="border-emerald-200 bg-emerald-50/40">
                            <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <Award className="w-8 h-8 text-emerald-700 shrink-0" />
                                    <div>
                                        <p className="text-xs text-muted-foreground font-semibold">Current Certificate Standing</p>
                                        <p className="font-black text-emerald-950">{summary.certificateTitle}</p>
                                        <p className="text-xs text-gray-600">
                                            Completed {summary.completedCount} of {summary.totalApplicable} assessment(s)
                                        </p>
                                    </div>
                                </div>
                                {summary.finalPercentage !== null && (
                                    <div className="text-right">
                                        <p className="text-2xl font-black text-emerald-800">{summary.finalPercentage}%</p>
                                        <Badge className={summary.passed ? "bg-emerald-600" : "bg-gray-500"}>
                                            {summary.tier}
                                        </Badge>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    )}

                    {/* Class Picker (if not yet assigned or self-pick allowed) */}
                    {classes.length > 0 && config.allowSelfClassPick && (
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-base flex items-center gap-2">
                                    <BookOpen className="w-4 h-4 text-emerald-700" />
                                    {delegate.campClassId ? "Your Camp Class (Tap to Change)" : "Select Your Camp Class"}
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Choose your class to unlock your class-specific lecture schedule and assessments.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {classes.map((c) => {
                                    const active = delegate.campClassId === c.id
                                    return (
                                        <button
                                            key={c.id}
                                            type="button"
                                            disabled={pickingClass}
                                            onClick={() => handlePickClass(c.id)}
                                            className={`text-left p-3 rounded-xl border transition-all ${
                                                active
                                                    ? "border-emerald-600 bg-emerald-50 ring-1 ring-emerald-500"
                                                    : "bg-white hover:bg-gray-50 border-gray-200"
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-bold text-sm text-gray-900">{c.name}</span>
                                                <Badge variant={active ? "default" : "outline"} className={active ? "bg-emerald-700 text-[10px]" : "text-[10px]"}>
                                                    {active ? "Selected" : c.language}
                                                </Badge>
                                            </div>
                                            {c.description && <p className="text-[11px] text-gray-500 mt-1">{c.description}</p>}
                                        </button>
                                    )
                                })}
                            </CardContent>
                        </Card>
                    )}

                    {/* Available Assessments */}
                    <div className="space-y-3">
                        <h2 className="font-extrabold text-gray-900 text-base">Available Assessments</h2>
                        {assessments.length === 0 ? (
                            <Card>
                                <CardContent className="p-8 text-center text-sm text-muted-foreground">
                                    No published assessments are open for your class yet. Check back after your lectures!
                                </CardContent>
                            </Card>
                        ) : (
                            assessments.map((a) => {
                                const canTake =
                                    a.attemptsUsed < a.maxAttempts ||
                                    a.latestAttempt?.gradingStatus === "IN_PROGRESS"
                                return (
                                    <Card key={a.id}>
                                        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <div className="space-y-1">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="font-bold text-gray-900">{a.title}</span>
                                                    <Badge variant="secondary" className="text-[10px]">{a.scope}</Badge>
                                                    <Badge variant="outline" className="text-[10px]">{a.type}</Badge>
                                                </div>
                                                <p className="text-xs text-gray-500">
                                                    Duration: {a.durationMinutes} mins • Pass Mark: {a.passMarkPercent}% • Attempts: {a.attemptsUsed}/{a.maxAttempts}
                                                </p>
                                                {a.latestAttempt && a.latestAttempt.gradingStatus !== "IN_PROGRESS" && (
                                                    <div className="flex items-center gap-2 pt-1">
                                                        {a.latestAttempt.gradingStatus === "GRADED" ? (
                                                            <Badge className={a.latestAttempt.passed ? "bg-emerald-600" : "bg-amber-600"}>
                                                                <CheckCircle2 className="w-3 h-3 mr-1" />
                                                                Score: {a.latestAttempt.percentage}% ({a.latestAttempt.passed ? "PASSED" : "BELOW PASS"})
                                                            </Badge>
                                                        ) : (
                                                            <Badge className="bg-purple-600">Submitted — Awaiting Theory Grading</Badge>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                            {canTake && (
                                                <Button
                                                    disabled={startingId === a.id}
                                                    onClick={() => handleStartExam(a.id)}
                                                    className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold shrink-0"
                                                >
                                                    {startingId === a.id ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <Play className="w-4 h-4 mr-1.5" />}
                                                    {a.latestAttempt?.gradingStatus === "IN_PROGRESS" ? "Resume Test" : "Start Test"}
                                                </Button>
                                            )}
                                        </CardContent>
                                    </Card>
                                )
                            })
                        )}
                    </div>
                </>
            )}
        </div>
    )
}
