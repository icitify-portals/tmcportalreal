"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
    ArrowLeft,
    GraduationCap,
    BookOpen,
    ClipboardCheck,
    Trophy,
    Settings,
    Plus,
    Pencil,
    Save,
    X,
    Trash2,
    Sparkles,
    CheckCircle2,
    Eye,
    EyeOff,
    Download,
    ExternalLink,
    Loader2,
    Award,
    Users,
} from "lucide-react"
import { DelegateClassRoster } from "@/components/admin/programmes/delegate-class-roster"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
    updateProgrammeAssessmentConfig,
    createOrUpdateProgrammeClass,
    deleteProgrammeClass,
    createOrUpdateAssessment,
    togglePublishAssessment,
    deleteAssessment,
    addAssessmentQuestion,
    updateAssessmentQuestion,
    deleteAssessmentQuestion,
    runOpenSourceAiPreScore,
    gradeTheoryAttempt,
    type ProgrammeAssessmentConfig,
} from "@/lib/actions/programme-assessments"

interface AssessmentStudioProps {
    programmeId: string
    initialData: {
        programme: { id: string; title: string }
        config: ProgrammeAssessmentConfig
        openSourceAiConfigured: boolean
        openSourceAiModel: string
        classes: any[]
        schedules: any[]
        assessments: any[]
        pendingQueue: any[]
        leaderboard: any[]
        bestByClass: Record<string, any>
        bestByZone: Record<string, any>
    }
}

export function AssessmentStudio({ programmeId, initialData }: AssessmentStudioProps) {
    const router = useRouter()
    const {
        programme,
        classes,
        schedules,
        assessments,
        pendingQueue,
        leaderboard,
        bestByClass,
        bestByZone,
    } = initialData

    const [busy, setBusy] = useState<string | null>(null)

    // Config state
    const [cfg, setCfg] = useState<ProgrammeAssessmentConfig>(initialData.config)

    // New Class form
    const [clsCode, setClsCode] = useState("")
    const [clsName, setClsName] = useState("")
    const [clsLang, setClsLang] = useState("English")
    const [clsDesc, setClsDesc] = useState("")

    // New Assessment form
    const [aTitle, setATitle] = useState("")
    const [aDesc, setADesc] = useState("")
    const [aClassId, setAClassId] = useState("")
    const [aScheduleId, setAScheduleId] = useState("")
    const [aType, setAType] = useState<"CBT" | "THEORY" | "HYBRID">("HYBRID")
    const [aScope, setAScope] = useState<"LECTURE" | "FINAL_EXAM">("LECTURE")
    const [aDuration, setADuration] = useState("30")
    const [aPassMark, setAPassMark] = useState(String(initialData.config.passMarkPercent || 55))
    const [aWeight, setAWeight] = useState("100")

    // Active assessment for adding / editing questions
    const [selectedAssessId, setSelectedAssessId] = useState<string>(assessments[0]?.id || "")
    const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null)
    const [qType, setQType] = useState<"MCQ" | "TRUE_FALSE" | "SHORT_THEORY">("MCQ")
    const [qPrompt, setQPrompt] = useState("")
    const [qOptA, setQOptA] = useState("")
    const [qOptB, setQOptB] = useState("")
    const [qOptC, setQOptC] = useState("")
    const [qOptD, setQOptD] = useState("")
    const [qCorrectIdx, setQCorrectIdx] = useState("0")
    const [qModelAns, setQModelAns] = useState("")
    const [qKeywords, setQKeywords] = useState("")
    const [qMarks, setQMarks] = useState("1")

    // Grading scores state keyed by answerId
    const [gradeInputs, setGradeInputs] = useState<Record<string, { marks: string; comment: string }>>({})

    const reload = () => {
        router.refresh()
        setTimeout(() => window.location.reload(), 350)
    }

    async function handleSaveConfig(e: React.FormEvent) {
        e.preventDefault()
        setBusy("cfg")
        const res = await updateProgrammeAssessmentConfig(programmeId, cfg)
        setBusy(null)
        if (res.success) {
            toast.success("Assessment & Certificate policy saved!")
            reload()
        } else {
            toast.error(res.error || "Failed to save config")
        }
    }

    async function handleAddClass(e: React.FormEvent) {
        e.preventDefault()
        setBusy("cls")
        const res = await createOrUpdateProgrammeClass({
            programmeId,
            code: clsCode,
            name: clsName,
            language: clsLang,
            description: clsDesc,
            sortOrder: classes.length + 1,
        })
        setBusy(null)
        if (res.success) {
            toast.success(`Added class: ${clsName}`)
            setClsCode("")
            setClsName("")
            setClsDesc("")
            reload()
        } else {
            toast.error(res.error || "Failed to create class")
        }
    }

    async function handleCreateAssessment(e: React.FormEvent) {
        e.preventDefault()
        setBusy("assess")
        const res = await createOrUpdateAssessment({
            programmeId,
            campClassId: aClassId || null,
            scheduleId: aScope === "LECTURE" ? aScheduleId || null : null,
            title: aTitle,
            description: aDesc,
            type: aType,
            scope: aScope,
            durationMinutes: parseInt(aDuration, 10) || 30,
            passMarkPercent: parseInt(aPassMark, 10) || 55,
            weightPercent: parseInt(aWeight, 10) || 100,
        })
        setBusy(null)
        if (res.success) {
            toast.success(`Created assessment: ${aTitle}`)
            setATitle("")
            setADesc("")
            reload()
        } else {
            toast.error(res.error || "Failed to create assessment")
        }
    }

    function resetQuestionForm() {
        setEditingQuestionId(null)
        setQType("MCQ")
        setQPrompt("")
        setQOptA("")
        setQOptB("")
        setQOptC("")
        setQOptD("")
        setQCorrectIdx("0")
        setQModelAns("")
        setQKeywords("")
        setQMarks("1")
    }

    function startEditQuestion(q: any) {
        const type = (q.questionType || "MCQ") as "MCQ" | "TRUE_FALSE" | "SHORT_THEORY"
        const opts: string[] = Array.isArray(q.optionsJson) ? q.optionsJson : []
        const kws: string[] = Array.isArray(q.rubricKeywords) ? q.rubricKeywords : []
        setEditingQuestionId(q.id)
        setQType(type)
        setQPrompt(q.prompt || "")
        setQOptA(opts[0] || "")
        setQOptB(opts[1] || "")
        setQOptC(opts[2] || "")
        setQOptD(opts[3] || "")
        setQCorrectIdx(String(q.correctOptionIndex ?? 0))
        setQModelAns(q.modelAnswer || "")
        setQKeywords(kws.join(", "))
        setQMarks(String(parseFloat(q.maxMarks || (type === "SHORT_THEORY" ? "5" : "1"))))
    }

    async function handleSaveQuestion(e: React.FormEvent) {
        e.preventDefault()
        if (!selectedAssessId) {
            toast.error("Select an assessment first")
            return
        }
        const payload = {
            programmeId,
            questionType: qType,
            prompt: qPrompt,
            options: qType === "MCQ" ? [qOptA, qOptB, qOptC, qOptD].filter(Boolean) : undefined,
            correctOptionIndex: qType === "SHORT_THEORY" ? null : parseInt(qCorrectIdx, 10),
            modelAnswer: qType === "SHORT_THEORY" ? qModelAns : undefined,
            rubricKeywords:
                qType === "SHORT_THEORY"
                    ? qKeywords
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean)
                    : undefined,
            maxMarks: parseFloat(qMarks || "1"),
        }

        if (editingQuestionId) {
            setBusy("save-q")
            const res = await updateAssessmentQuestion({
                questionId: editingQuestionId,
                ...payload,
            })
            setBusy(null)
            if (res.success) {
                toast.success("Question updated!")
                resetQuestionForm()
                reload()
            } else {
                toast.error(res.error || "Failed to update question")
            }
            return
        }

        setBusy("add-q")
        const res = await addAssessmentQuestion({
            assessmentId: selectedAssessId,
            ...payload,
        })
        setBusy(null)
        if (res.success) {
            toast.success("Question added!")
            resetQuestionForm()
            reload()
        } else {
            toast.error(res.error || "Failed to add question")
        }
    }

    async function handleAiPreScore(attemptId: string) {
        setBusy(`ai-${attemptId}`)
        const res = await runOpenSourceAiPreScore(attemptId)
        setBusy(null)
        if (res.success) {
            toast.success(`Pre-scored ${res.scoredCount} answer(s) using ${res.engine}`)
            reload()
        } else {
            toast.error(res.error || "AI pre-scoring failed")
        }
    }

    async function handleApproveGrade(attempt: any) {
        setBusy(`grade-${attempt.attemptId}`)
        const grades = attempt.theoryAnswers.map((ans: any) => {
            const input = gradeInputs[ans.answerId]
            const marks =
                input?.marks !== undefined && input.marks !== ""
                    ? parseFloat(input.marks)
                    : ans.marksAwarded ?? ans.aiSuggestedMarks ?? 0
            return {
                answerId: ans.answerId,
                marksAwarded: marks,
                graderComment: input?.comment ?? ans.graderComment ?? "",
            }
        })
        const res = await gradeTheoryAttempt(attempt.attemptId, grades)
        setBusy(null)
        if (res.success) {
            toast.success(`Graded! Final score: ${res.percentage}% (${res.passed ? "PASSED" : "BELOW PASS MARK"})`)
            reload()
        } else {
            toast.error(res.error || "Grading failed")
        }
    }

    function exportLeaderboardCsv() {
        const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`
        const lines = [
            ["Rank", "Name", "Email", "State", "Camp Class", "Camp Zone", "Final %", "Certificate Tier", "Tests Completed"].map(esc).join(","),
            ...leaderboard.map((r, i) =>
                [i + 1, r.name, r.email, r.state, r.className, r.zoneCode, r.finalPercentage, r.tier, r.testsCompleted]
                    .map(esc)
                    .join(",")
            ),
        ]
        const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" })
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = `nitp-awards-leaderboard-${new Date().toISOString().slice(0, 10)}.csv`
        a.click()
        URL.revokeObjectURL(url)
    }

    const selectedAssessment = assessments.find((a) => a.id === selectedAssessId) || null

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="sm" asChild>
                        <Link href={`/dashboard/admin/programmes/${programmeId}/registrations`}>
                            <ArrowLeft className="w-4 h-4 mr-1.5" />
                            Back
                        </Link>
                    </Button>
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 flex items-center gap-2">
                            <GraduationCap className="w-6 h-6 text-emerald-700" />
                            Classes, Exams, Grading &amp; Awards
                        </h1>
                        <p className="text-sm text-muted-foreground">{programme.title}</p>
                    </div>
                </div>

                <Button variant="outline" size="sm" asChild>
                    <Link href={`/programmes/${programmeId}/assessments`} target="_blank">
                        <ExternalLink className="w-4 h-4 mr-1.5" />
                        Delegate Exam Portal
                    </Link>
                </Button>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <Card>
                    <CardContent className="p-3.5">
                        <p className="text-[11px] font-bold uppercase text-gray-500">Camp Classes</p>
                        <p className="text-2xl font-black text-emerald-700">{classes.length}</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-3.5">
                        <p className="text-[11px] font-bold uppercase text-gray-500">Assessments</p>
                        <p className="text-2xl font-black text-blue-700">{assessments.length}</p>
                    </CardContent>
                </Card>
                <Card className={pendingQueue.length > 0 ? "border-amber-300 bg-amber-50/40" : ""}>
                    <CardContent className="p-3.5">
                        <p className="text-[11px] font-bold uppercase text-amber-800">Pending Theory Grading</p>
                        <p className="text-2xl font-black text-amber-700">{pendingQueue.length}</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-3.5">
                        <p className="text-[11px] font-bold uppercase text-gray-500">Graded Delegates</p>
                        <p className="text-2xl font-black text-gray-900">{leaderboard.length}</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-3.5">
                        <p className="text-[11px] font-bold uppercase text-emerald-700">Pass / Distinction</p>
                        <p className="text-xl font-black text-emerald-800">
                            {cfg.passMarkPercent}% / {cfg.distinctionPercent}%
                        </p>
                    </CardContent>
                </Card>
            </div>

            <Tabs defaultValue="assessments" className="space-y-4">
                <TabsList className="flex flex-wrap h-auto gap-1 bg-slate-100 p-1 rounded-xl">
                    <TabsTrigger value="classes" className="text-xs sm:text-sm font-semibold">
                        <BookOpen className="w-4 h-4 mr-1.5 text-emerald-700" />
                        Classes &amp; Policy ({classes.length})
                    </TabsTrigger>
                    <TabsTrigger value="delegates" className="text-xs sm:text-sm font-semibold">
                        <Users className="w-4 h-4 mr-1.5 text-indigo-700" />
                        Delegate Class Assignment
                    </TabsTrigger>
                    <TabsTrigger value="assessments" className="text-xs sm:text-sm font-semibold">
                        <GraduationCap className="w-4 h-4 mr-1.5 text-blue-600" />
                        Exams &amp; Questions ({assessments.length})
                    </TabsTrigger>
                    <TabsTrigger value="grading" className="text-xs sm:text-sm font-semibold">
                        <ClipboardCheck className="w-4 h-4 mr-1.5 text-amber-600" />
                        Theory Grading ({pendingQueue.length})
                    </TabsTrigger>
                    <TabsTrigger value="awards" className="text-xs sm:text-sm font-semibold">
                        <Trophy className="w-4 h-4 mr-1.5 text-yellow-600" />
                        Awards &amp; Best Students ({leaderboard.length})
                    </TabsTrigger>
                </TabsList>

                {/* TAB 1: CLASSES & SCORING POLICY */}
                <TabsContent value="classes" className="grid lg:grid-cols-2 gap-6 items-start">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg">Camp Classes</CardTitle>
                            <CardDescription>Delegates can pick their class or be assigned by admins.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="divide-y border rounded-xl">
                                {classes.map((c) => (
                                    <div key={c.id} className="p-3 flex items-center justify-between gap-2 text-sm">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <Badge className="bg-emerald-700 text-white text-[10px]">{c.code}</Badge>
                                                <span className="font-bold">{c.name}</span>
                                                <Badge variant="outline" className="text-[10px]">{c.language}</Badge>
                                            </div>
                                            <p className="text-xs text-muted-foreground mt-0.5">
                                                {c.delegateCount} delegate(s) • {c.description || "No description"}
                                            </p>
                                        </div>
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            className="h-8 w-8 text-red-600"
                                            onClick={async () => {
                                                if (!confirm(`Delete class ${c.name}?`)) return
                                                const r = await deleteProgrammeClass(c.id, programmeId)
                                                if (r.success) reload()
                                            }}
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </Button>
                                    </div>
                                ))}
                            </div>

                            <form onSubmit={handleAddClass} className="space-y-2.5 border-t pt-3">
                                <p className="text-xs font-bold uppercase text-gray-500">Add New Class</p>
                                <div className="grid grid-cols-3 gap-2">
                                    <Input required placeholder="Code (e.g. YOUTH)" value={clsCode} onChange={(e) => setClsCode(e.target.value)} />
                                    <Input required placeholder="Class Name" value={clsName} onChange={(e) => setClsName(e.target.value)} className="col-span-2" />
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    <Input placeholder="Language" value={clsLang} onChange={(e) => setClsLang(e.target.value)} />
                                    <Input placeholder="Short description" value={clsDesc} onChange={(e) => setClsDesc(e.target.value)} className="col-span-2" />
                                </div>
                                <Button type="submit" size="sm" disabled={busy === "cls"} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                                    <Plus className="w-4 h-4 mr-1" /> Add Class
                                </Button>
                            </form>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg flex items-center gap-2">
                                <Settings className="w-5 h-5 text-emerald-700" />
                                Scoring Mode, Pass Mark &amp; Certificate Policy
                            </CardTitle>
                            <CardDescription>Choose how per-lecture and final exams combine for tiered certificates.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleSaveConfig} className="space-y-3">
                                <div>
                                    <Label>Scoring Aggregation Mode</Label>
                                    <select
                                        value={cfg.scoringMode}
                                        onChange={(e) => setCfg({ ...cfg, scoringMode: e.target.value as any })}
                                        className="w-full h-9 border rounded-md px-2 text-sm bg-white"
                                    >
                                        <option value="WEIGHTED_AVERAGE">Weighted Average (uses each exam&apos;s Weight %)</option>
                                        <option value="SIMPLE_AVERAGE">Simple Average (equal weight across all exams)</option>
                                        <option value="FINAL_EXAM_ONLY">End-of-Camp Final Exam Only</option>
                                    </select>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <Label>Pass Mark % (Merit Cert)</Label>
                                        <Input
                                            type="number"
                                            min={1}
                                            max={100}
                                            value={cfg.passMarkPercent}
                                            onChange={(e) => setCfg({ ...cfg, passMarkPercent: Number(e.target.value) })}
                                        />
                                    </div>
                                    <div>
                                        <Label>Distinction % (Excellence Cert)</Label>
                                        <Input
                                            type="number"
                                            min={1}
                                            max={100}
                                            value={cfg.distinctionPercent}
                                            onChange={(e) => setCfg({ ...cfg, distinctionPercent: Number(e.target.value) })}
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2 text-sm pt-1">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={cfg.allowSelfClassPick}
                                            onChange={(e) => setCfg({ ...cfg, allowSelfClassPick: e.target.checked })}
                                        />
                                        <span>Allow delegates to pick their own Camp Class</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={cfg.showScoreOnCertificate}
                                            onChange={(e) => setCfg({ ...cfg, showScoreOnCertificate: e.target.checked })}
                                        />
                                        <span>Print exact percentage score on Merit / Excellence certificates</span>
                                    </label>
                                </div>
                                <Button type="submit" disabled={busy === "cfg"} className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold">
                                    {busy === "cfg" ? "Saving..." : "Save Policy"}
                                </Button>
                            </form>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* TAB 2: ASSESSMENTS & QUESTION BUILDER */}
                <TabsContent value="delegates">
                    <DelegateClassRoster programmeId={programmeId} />
                </TabsContent>

                <TabsContent value="assessments" className="grid lg:grid-cols-2 gap-6 items-start">
                    <div className="space-y-4">
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-lg">Create Lecture Quiz or Final Exam</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handleCreateAssessment} className="space-y-3">
                                    <div>
                                        <Label>Assessment Title *</Label>
                                        <Input required value={aTitle} onChange={(e) => setATitle(e.target.value)} placeholder="e.g. Lecture 1 Quiz: Aqeedah / NITP Final Exam" />
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <Label>Target Class</Label>
                                            <select value={aClassId} onChange={(e) => setAClassId(e.target.value)} className="w-full h-9 border rounded-md px-2 text-sm bg-white">
                                                <option value="">All Classes (General)</option>
                                                {classes.map((c) => (
                                                    <option key={c.id} value={c.id}>{c.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <Label>Scope</Label>
                                            <select value={aScope} onChange={(e) => setAScope(e.target.value as any)} className="w-full h-9 border rounded-md px-2 text-sm bg-white">
                                                <option value="LECTURE">Per-Lecture Quiz</option>
                                                <option value="FINAL_EXAM">End-of-Camp Final Exam</option>
                                            </select>
                                        </div>
                                    </div>
                                    {aScope === "LECTURE" && schedules.length > 0 && (
                                        <div>
                                            <Label>Link to Scheduled Lecture (Optional)</Label>
                                            <select value={aScheduleId} onChange={(e) => setAScheduleId(e.target.value)} className="w-full h-9 border rounded-md px-2 text-sm bg-white">
                                                <option value="">-- Not linked to a specific schedule slot --</option>
                                                {schedules.map((s) => (
                                                    <option key={s.id} value={s.id}>Day {s.dayNumber}: {s.title}</option>
                                                ))}
                                            </select>
                                        </div>
                                    )}
                                    <div className="grid grid-cols-4 gap-2">
                                        <div>
                                            <Label className="text-xs">Mode</Label>
                                            <select value={aType} onChange={(e) => setAType(e.target.value as any)} className="w-full h-9 border rounded-md px-1.5 text-xs bg-white">
                                                <option value="CBT">CBT Only</option>
                                                <option value="THEORY">Theory Only</option>
                                                <option value="HYBRID">Hybrid</option>
                                            </select>
                                        </div>
                                        <div>
                                            <Label className="text-xs">Mins</Label>
                                            <Input type="number" value={aDuration} onChange={(e) => setADuration(e.target.value)} />
                                        </div>
                                        <div>
                                            <Label className="text-xs">Pass %</Label>
                                            <Input type="number" value={aPassMark} onChange={(e) => setAPassMark(e.target.value)} />
                                        </div>
                                        <div>
                                            <Label className="text-xs">Weight %</Label>
                                            <Input type="number" value={aWeight} onChange={(e) => setAWeight(e.target.value)} />
                                        </div>
                                    </div>
                                    <Button type="submit" disabled={busy === "assess"} className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold">
                                        <Plus className="w-4 h-4 mr-1.5" /> Create Assessment
                                    </Button>
                                </form>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">Existing Assessments ({assessments.length})</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-2">
                                {assessments.map((a) => (
                                    <div
                                        key={a.id}
                                        onClick={() => {
                                            setSelectedAssessId(a.id)
                                            resetQuestionForm()
                                        }}
                                        className={`p-3 rounded-xl border cursor-pointer transition-all ${
                                            selectedAssessId === a.id ? "border-emerald-600 bg-emerald-50/40" : "bg-white hover:bg-gray-50"
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <p className="font-bold text-sm text-gray-900">{a.title}</p>
                                                <div className="flex flex-wrap gap-1 mt-1">
                                                    <Badge variant="outline" className="text-[10px]">{a.className}</Badge>
                                                    <Badge variant="secondary" className="text-[10px]">{a.scope}</Badge>
                                                    <Badge variant="secondary" className="text-[10px]">{a.type}</Badge>
                                                    <Badge variant="outline" className="text-[10px]">{a.questions.length} Qs • Wt {a.weightPercent}%</Badge>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <Button
                                                    size="sm"
                                                    variant={a.isPublished ? "default" : "outline"}
                                                    className={`h-7 text-[11px] ${a.isPublished ? "bg-emerald-600 hover:bg-emerald-700" : ""}`}
                                                    onClick={async (e) => {
                                                        e.stopPropagation()
                                                        await togglePublishAssessment(a.id, programmeId, !a.isPublished)
                                                        reload()
                                                    }}
                                                >
                                                    {a.isPublished ? <><Eye className="w-3 h-3 mr-1" />Live</> : <><EyeOff className="w-3 h-3 mr-1" />Draft</>}
                                                </Button>
                                                <Button
                                                    size="icon"
                                                    variant="ghost"
                                                    className="h-7 w-7 text-red-600"
                                                    onClick={async (e) => {
                                                        e.stopPropagation()
                                                        if (!confirm(`Delete ${a.title}?`)) return
                                                        await deleteAssessment(a.id, programmeId)
                                                        reload()
                                                    }}
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </Button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                    </div>

                    {/* Right: Question Builder for Selected Assessment */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg">
                                {selectedAssessment ? `Questions: ${selectedAssessment.title}` : "Select an Assessment"}
                            </CardTitle>
                            <CardDescription>
                                Add CBT (MCQ / True-False) or Short Theory questions with model answer &amp; rubric keywords.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {selectedAssessment && (
                                <>
                                    <form
                                        onSubmit={handleSaveQuestion}
                                        className={`space-y-2.5 border rounded-xl p-3 ${
                                            editingQuestionId ? "bg-amber-50/70 border-amber-300" : "bg-gray-50"
                                        }`}
                                    >
                                        {editingQuestionId && (
                                            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-amber-200">
                                                <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                                                    <Pencil className="w-3.5 h-3.5 text-amber-700" />
                                                    Editing Existing Question
                                                </span>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-6 px-2 text-xs text-amber-900 hover:bg-amber-100"
                                                    onClick={resetQuestionForm}
                                                >
                                                    <X className="w-3 h-3 mr-1" /> Cancel
                                                </Button>
                                            </div>
                                        )}
                                        <div className="grid grid-cols-2 gap-2">
                                            <div>
                                                <Label className="text-xs">Question Type</Label>
                                                <select
                                                    value={qType}
                                                    onChange={(e) => {
                                                        const v = e.target.value as any
                                                        setQType(v)
                                                        setQMarks(v === "SHORT_THEORY" ? "5" : "1")
                                                    }}
                                                    className="w-full h-9 border rounded-md px-2 text-sm bg-white"
                                                >
                                                    <option value="MCQ">Multiple Choice (CBT)</option>
                                                    <option value="TRUE_FALSE">True / False (CBT)</option>
                                                    <option value="SHORT_THEORY">Short Theory Answer</option>
                                                </select>
                                            </div>
                                            <div>
                                                <Label className="text-xs">Max Marks</Label>
                                                <Input type="number" step="0.5" value={qMarks} onChange={(e) => setQMarks(e.target.value)} />
                                            </div>
                                        </div>
                                        <div>
                                            <Label className="text-xs">Question Prompt *</Label>
                                            <Textarea rows={2} required value={qPrompt} onChange={(e) => setQPrompt(e.target.value)} placeholder="Type question here..." />
                                        </div>

                                        {qType === "MCQ" && (
                                            <div className="space-y-1.5">
                                                <div className="grid grid-cols-2 gap-1.5">
                                                    <Input required placeholder="Option A" value={qOptA} onChange={(e) => setQOptA(e.target.value)} />
                                                    <Input required placeholder="Option B" value={qOptB} onChange={(e) => setQOptB(e.target.value)} />
                                                    <Input placeholder="Option C" value={qOptC} onChange={(e) => setQOptC(e.target.value)} />
                                                    <Input placeholder="Option D" value={qOptD} onChange={(e) => setQOptD(e.target.value)} />
                                                </div>
                                                <div>
                                                    <Label className="text-xs">Correct Option</Label>
                                                    <select value={qCorrectIdx} onChange={(e) => setQCorrectIdx(e.target.value)} className="w-full h-8 border rounded-md px-2 text-xs bg-white">
                                                        <option value="0">Option A</option>
                                                        <option value="1">Option B</option>
                                                        <option value="2">Option C</option>
                                                        <option value="3">Option D</option>
                                                    </select>
                                                </div>
                                            </div>
                                        )}

                                        {qType === "TRUE_FALSE" && (
                                            <div>
                                                <Label className="text-xs">Correct Answer</Label>
                                                <select value={qCorrectIdx} onChange={(e) => setQCorrectIdx(e.target.value)} className="w-full h-8 border rounded-md px-2 text-xs bg-white">
                                                    <option value="0">True</option>
                                                    <option value="1">False</option>
                                                </select>
                                            </div>
                                        )}

                                        {qType === "SHORT_THEORY" && (
                                            <div className="space-y-2">
                                                <div>
                                                    <Label className="text-xs">Model Answer (for Examiner &amp; Open-Source AI)</Label>
                                                    <Textarea rows={2} value={qModelAns} onChange={(e) => setQModelAns(e.target.value)} placeholder="Expected ideal answer..." />
                                                </div>
                                                <div>
                                                    <Label className="text-xs">Rubric Key Concepts (comma-separated)</Label>
                                                    <Input value={qKeywords} onChange={(e) => setQKeywords(e.target.value)} placeholder="e.g. Tawhid, Ikhlas, Sunnah, Brotherhood" />
                                                </div>
                                            </div>
                                        )}

                                        <div className="flex gap-2">
                                            <Button
                                                type="submit"
                                                size="sm"
                                                disabled={busy === "add-q" || busy === "save-q"}
                                                className={`flex-1 text-white ${
                                                    editingQuestionId
                                                        ? "bg-amber-600 hover:bg-amber-700"
                                                        : "bg-blue-700 hover:bg-blue-800"
                                                }`}
                                            >
                                                {editingQuestionId ? (
                                                    <>
                                                        <Save className="w-3.5 h-3.5 mr-1" /> Save Question Changes
                                                    </>
                                                ) : (
                                                    <>
                                                        <Plus className="w-3.5 h-3.5 mr-1" /> Add Question
                                                    </>
                                                )}
                                            </Button>
                                            {editingQuestionId && (
                                                <Button type="button" size="sm" variant="outline" onClick={resetQuestionForm}>
                                                    Cancel
                                                </Button>
                                            )}
                                        </div>
                                    </form>

                                    <div className="space-y-2 max-h-[380px] overflow-y-auto">
                                        {selectedAssessment.questions.map((q: any, idx: number) => {
                                            const opts: string[] = Array.isArray(q.optionsJson) ? q.optionsJson : []
                                            const isEditing = editingQuestionId === q.id
                                            return (
                                                <div
                                                    key={q.id}
                                                    className={`p-2.5 rounded-lg border text-xs flex justify-between gap-2 ${
                                                        isEditing
                                                            ? "bg-amber-50 border-amber-400 ring-1 ring-amber-300"
                                                            : "bg-white"
                                                    }`}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                                                            <Badge variant="outline" className="text-[10px]">Q{idx + 1}</Badge>
                                                            <Badge variant="secondary" className="text-[10px]">{q.questionType}</Badge>
                                                            <span className="font-semibold text-emerald-700">{q.maxMarks} mk</span>
                                                            {isEditing && (
                                                                <Badge className="bg-amber-600 text-white text-[10px]">Editing</Badge>
                                                            )}
                                                        </div>
                                                        <p className="font-medium text-gray-900">{q.prompt}</p>
                                                        {opts.length > 0 && (
                                                            <div className="mt-1 flex flex-wrap gap-1">
                                                                {opts.map((opt, oi) => (
                                                                    <span
                                                                        key={oi}
                                                                        className={`px-1.5 py-0.5 rounded text-[10px] border ${
                                                                            q.correctOptionIndex === oi
                                                                                ? "bg-emerald-50 border-emerald-300 text-emerald-800 font-bold"
                                                                                : "bg-gray-50 border-gray-200 text-gray-600"
                                                                        }`}
                                                                    >
                                                                        {q.questionType === "MCQ" ? `${String.fromCharCode(65 + oi)}. ` : ""}
                                                                        {opt}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="flex items-start gap-0.5 shrink-0">
                                                        <Button
                                                            type="button"
                                                            size="icon"
                                                            variant="ghost"
                                                            className="h-7 w-7 text-blue-600 hover:bg-blue-50"
                                                            title="Edit Question"
                                                            onClick={() => startEditQuestion(q)}
                                                        >
                                                            <Pencil className="w-3.5 h-3.5" />
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="icon"
                                                            variant="ghost"
                                                            className="h-7 w-7 text-red-500 hover:bg-red-50"
                                                            title="Delete Question"
                                                            onClick={async () => {
                                                                if (editingQuestionId === q.id) resetQuestionForm()
                                                                await deleteAssessmentQuestion(q.id, programmeId)
                                                                reload()
                                                            }}
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            )
                                        })}
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* TAB 3: THEORY GRADING QUEUE (MANUAL + OPEN-SOURCE AI) */}
                <TabsContent value="grading" className="space-y-4">
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                        <span>
                            <strong>Open-Source AI Pre-Scoring Engine:</strong>{" "}
                            {initialData.openSourceAiConfigured
                                ? `Connected to Open-Source LLM (${initialData.openSourceAiModel})`
                                : "Active using Built-in Open-Source Rubric NLP Scorer (configure OPENSOURCE_AI_BASE_URL for Ollama / Llama 3 / Qwen 2.5)."}
                        </span>
                        <Badge className="bg-emerald-700 text-white">Human Examiner Final Approval</Badge>
                    </div>

                    {pendingQueue.length === 0 ? (
                        <Card>
                            <CardContent className="p-10 text-center text-muted-foreground">
                                No short-theory scripts awaiting grading right now.
                            </CardContent>
                        </Card>
                    ) : (
                        pendingQueue.map((att) => (
                            <Card key={att.attemptId} className="border-amber-200">
                                <CardHeader className="pb-2 flex flex-row flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <CardTitle className="text-base">{att.delegateName} ({att.delegateEmail})</CardTitle>
                                        <CardDescription className="text-xs">
                                            {att.assessmentTitle} • {att.className || "No Class"} • {att.zoneCode || "No Zone"} • Auto CBT Score: {att.autoScore}
                                        </CardDescription>
                                    </div>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={busy === `ai-${att.attemptId}`}
                                        onClick={() => handleAiPreScore(att.attemptId)}
                                        className="border-purple-400 text-purple-800 hover:bg-purple-50 text-xs"
                                    >
                                        {busy === `ai-${att.attemptId}` ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : <Sparkles className="w-3.5 h-3.5 mr-1.5" />}
                                        Run Open-Source AI Pre-Score
                                    </Button>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    {att.theoryAnswers.map((ans: any, idx: number) => {
                                        const cur = gradeInputs[ans.answerId] || {
                                            marks: ans.marksAwarded !== null ? String(ans.marksAwarded) : ans.aiSuggestedMarks !== null ? String(ans.aiSuggestedMarks) : "",
                                            comment: ans.graderComment || "",
                                        }
                                        return (
                                            <div key={ans.answerId} className="p-3 rounded-xl border bg-gray-50 space-y-2 text-xs">
                                                <p className="font-bold text-gray-900">
                                                    Q{idx + 1} (Max {ans.maxMarks} mks): {ans.prompt}
                                                </p>
                                                <div className="bg-white p-2.5 rounded-lg border text-gray-800 whitespace-pre-wrap">
                                                    {ans.theoryAnswerText || <em className="text-gray-400">(No answer submitted)</em>}
                                                </div>
                                                {ans.modelAnswer && (
                                                    <p className="text-[11px] text-emerald-800">
                                                        <strong>Model Answer:</strong> {ans.modelAnswer}
                                                    </p>
                                                )}
                                                {ans.aiRationale && (
                                                    <div className="bg-purple-50 border border-purple-200 rounded-lg p-2 text-[11px] text-purple-900">
                                                        <strong>AI Suggestion ({ans.aiSuggestedMarks}/{ans.maxMarks}):</strong> {ans.aiRationale}
                                                    </div>
                                                )}
                                                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
                                                    <Input
                                                        type="number"
                                                        step="0.5"
                                                        min={0}
                                                        max={ans.maxMarks}
                                                        placeholder={`Marks (0-${ans.maxMarks})`}
                                                        value={cur.marks}
                                                        onChange={(e) =>
                                                            setGradeInputs({
                                                                ...gradeInputs,
                                                                [ans.answerId]: { ...cur, marks: e.target.value },
                                                            })
                                                        }
                                                    />
                                                    <Input
                                                        className="sm:col-span-3"
                                                        placeholder="Examiner comment (optional)"
                                                        value={cur.comment}
                                                        onChange={(e) =>
                                                            setGradeInputs({
                                                                ...gradeInputs,
                                                                [ans.answerId]: { ...cur, comment: e.target.value },
                                                            })
                                                        }
                                                    />
                                                </div>
                                            </div>
                                        )
                                    })}
                                    <Button
                                        disabled={busy === `grade-${att.attemptId}`}
                                        onClick={() => handleApproveGrade(att)}
                                        className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                                    >
                                        <CheckCircle2 className="w-4 h-4 mr-1.5" />
                                        Approve &amp; Finalize Grade
                                    </Button>
                                </CardContent>
                            </Card>
                        ))
                    )}
                </TabsContent>

                {/* TAB 4: BEST STUDENTS & AWARDS LEADERBOARD */}
                <TabsContent value="awards" className="space-y-4">
                    <div className="grid md:grid-cols-2 gap-4">
                        <Card className="border-yellow-300 bg-yellow-50/30">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-base flex items-center gap-2 text-yellow-900">
                                    <Trophy className="w-5 h-5 text-yellow-600" />
                                    Best Student per Camp Class
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-2 text-xs">
                                {Object.keys(bestByClass).length === 0 ? (
                                    <p className="text-muted-foreground">No graded class results yet.</p>
                                ) : (
                                    Object.entries(bestByClass).map(([cls, top]) => (
                                        <div key={cls} className="flex items-center justify-between p-2 rounded-lg bg-white border">
                                            <div>
                                                <Badge className="bg-emerald-700 text-white text-[10px] mr-1.5">{cls}</Badge>
                                                <span className="font-bold text-gray-900">{top.name}</span>
                                                <span className="text-gray-500 ml-1">({top.zoneCode})</span>
                                            </div>
                                            <span className="font-black text-emerald-700">{top.finalPercentage}%</span>
                                        </div>
                                    ))
                                )}
                            </CardContent>
                        </Card>

                        <Card className="border-emerald-300 bg-emerald-50/30">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-base flex items-center gap-2 text-emerald-900">
                                    <Award className="w-5 h-5 text-emerald-700" />
                                    Best Student per Camp Zone
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-2 text-xs">
                                {Object.keys(bestByZone).length === 0 ? (
                                    <p className="text-muted-foreground">No graded zone results yet.</p>
                                ) : (
                                    Object.entries(bestByZone).map(([z, top]) => (
                                        <div key={z} className="flex items-center justify-between p-2 rounded-lg bg-white border">
                                            <div>
                                                <Badge className="bg-blue-700 text-white text-[10px] mr-1.5">{z}</Badge>
                                                <span className="font-bold text-gray-900">{top.name}</span>
                                                <span className="text-gray-500 ml-1">({top.className})</span>
                                            </div>
                                            <span className="font-black text-emerald-700">{top.finalPercentage}%</span>
                                        </div>
                                    ))
                                )}
                            </CardContent>
                        </Card>
                    </div>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle className="text-lg">Overall Camp Performance Leaderboard</CardTitle>
                                <CardDescription>Ranked by final percentage (tie-broken by fastest completion time).</CardDescription>
                            </div>
                            <Button variant="outline" size="sm" onClick={exportLeaderboardCsv} disabled={leaderboard.length === 0}>
                                <Download className="w-4 h-4 mr-1.5" />
                                Export Awards CSV
                            </Button>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            {leaderboard.length === 0 ? (
                                <p className="text-sm text-muted-foreground text-center py-8">No graded attempts yet.</p>
                            ) : (
                                leaderboard.slice(0, 50).map((r, idx) => (
                                    <div key={r.registrationId} className="p-3 rounded-xl border bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
                                        <div className="flex items-center gap-2.5">
                                            <span className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-900 font-black flex items-center justify-center">
                                                #{idx + 1}
                                            </span>
                                            <div>
                                                <p className="font-bold text-sm text-gray-900">{r.name}</p>
                                                <p className="text-gray-500">
                                                    {r.className} • {r.zoneCode} • {r.state || "N/A"} • {r.testsCompleted} test(s)
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Badge
                                                className={
                                                    r.tier === "EXCELLENCE"
                                                        ? "bg-yellow-500 text-black font-black"
                                                        : r.tier === "MERIT"
                                                        ? "bg-emerald-600 text-white"
                                                        : "bg-gray-500 text-white"
                                                }
                                            >
                                                {r.tier}
                                            </Badge>
                                            <span className="text-base font-black text-gray-900 w-16 text-right">{r.finalPercentage}%</span>
                                        </div>
                                    </div>
                                ))
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    )
}
