"use client"

import { useEffect, useMemo, useState, useCallback } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
    ArrowLeft,
    Stethoscope,
    Pill,
    UserPlus,
    RefreshCw,
    Clock,
    CheckCircle2,
    Bell,
    Plus,
    Trash2,
    Search,
    Download,
    ExternalLink,
    Loader2,
    AlertCircle,
    Activity,
} from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import {
    getClinicAdminDashboard,
    checkInClinicPatient,
    startClinicConsultation,
    saveClinicConsultation,
    markClinicReadyForPickup,
    markClinicDispensed,
    searchClinicDelegates,
    type ClinicPrescriptionItem,
} from "@/lib/actions/programme-clinic"

interface ClinicDeskProps {
    programmeId: string
    initialData: {
        programme: { id: string; title: string }
        zones: { id: string; code: string; name: string }[]
        visits: any[]
        stats: {
            total: number
            waiting: number
            withDoctor: number
            sentToPharmacy: number
            readyForPickup: number
            observationOrReferred: number
            completed: number
        }
    }
    initialZone: string
}

const PRIORITY_RANK: Record<string, number> = { EMERGENCY: 0, URGENT: 1, NORMAL: 2 }

function statusBadge(status: string) {
    switch (status) {
        case "WAITING_FOR_DOCTOR":
            return <Badge className="bg-amber-500 text-white text-[10px]">WAITING FOR DOCTOR</Badge>
        case "WITH_DOCTOR":
            return <Badge className="bg-blue-600 text-white text-[10px]">WITH DOCTOR</Badge>
        case "SENT_TO_PHARMACY":
            return <Badge className="bg-purple-600 text-white text-[10px]">SENT TO PHARMACY</Badge>
        case "READY_FOR_PICKUP":
            return <Badge className="bg-emerald-600 text-white text-[10px] animate-pulse">READY FOR PICKUP</Badge>
        case "IN_OBSERVATION":
            return <Badge className="bg-orange-600 text-white text-[10px]">OBSERVATION</Badge>
        case "REFERRED":
            return <Badge className="bg-red-600 text-white text-[10px]">REFERRED</Badge>
        case "COMPLETED":
            return <Badge className="bg-gray-600 text-white text-[10px]">COMPLETED</Badge>
        default:
            return <Badge variant="outline" className="text-[10px]">{status}</Badge>
    }
}

export function ClinicDesk({ programmeId, initialData, initialZone }: ClinicDeskProps) {
    const [data, setData] = useState(initialData)
    const [zoneFilter, setZoneFilter] = useState(initialZone || "ALL")
    const [refreshing, setRefreshing] = useState(false)
    const [busyId, setBusyId] = useState<string | null>(null)
    const [historySearch, setHistorySearch] = useState("")

    // Triage Check-In Form State
    const [delegateQuery, setDelegateQuery] = useState("")
    const [delegateMatches, setDelegateMatches] = useState<any[]>([])
    const [selectedRegId, setSelectedRegId] = useState<string | null>(null)
    const [patientName, setPatientName] = useState("")
    const [patientEmail, setPatientEmail] = useState("")
    const [patientPhone, setPatientPhone] = useState("")
    const [patientGender, setPatientGender] = useState("")
    const [patientAge, setPatientAge] = useState("")
    const [patientZoneId, setPatientZoneId] = useState(initialData.zones[0]?.id || "")
    const [priority, setPriority] = useState<"NORMAL" | "URGENT" | "EMERGENCY">("NORMAL")
    const [triageComplaint, setTriageComplaint] = useState("")
    const [vitalBp, setVitalBp] = useState("")
    const [vitalTemp, setVitalTemp] = useState("")
    const [vitalPulse, setVitalPulse] = useState("")
    const [notifyEmail, setNotifyEmail] = useState(true)
    const [notifySms, setNotifySms] = useState(false)
    const [checkingIn, setCheckingIn] = useState(false)

    // Doctor Consultation Modal State
    const [activeVisit, setActiveVisit] = useState<any>(null)
    const [docComplaint, setDocComplaint] = useState("")
    const [docNotes, setDocNotes] = useState("")
    const [docDiagnosis, setDocDiagnosis] = useState("")
    const [docBp, setDocBp] = useState("")
    const [docTemp, setDocTemp] = useState("")
    const [docPulse, setDocPulse] = useState("")
    const [prescriptions, setPrescriptions] = useState<ClinicPrescriptionItem[]>([
        { drug: "", dosage: "", frequency: "", duration: "", instructions: "" },
    ])
    const [savingConsult, setSavingConsult] = useState(false)

    // Pharmacy notes per visit
    const [pharmNotesById, setPharmNotesById] = useState<Record<string, string>>({})

    const reload = useCallback(
        async (z = zoneFilter, silent = false) => {
            if (!silent) setRefreshing(true)
            const res = await getClinicAdminDashboard(programmeId, z)
            if (res.success && res.programme) {
                setData(res as any)
            }
            if (!silent) setRefreshing(false)
        },
        [programmeId, zoneFilter]
    )

    // Auto-refresh every 20 seconds
    useEffect(() => {
        const timer = setInterval(() => reload(zoneFilter, true), 20000)
        return () => clearInterval(timer)
    }, [reload, zoneFilter])

    // Delegate lookup debounce
    useEffect(() => {
        const q = delegateQuery.trim()
        if (q.length < 2) {
            setDelegateMatches([])
            return
        }
        const t = setTimeout(async () => {
            const res = await searchClinicDelegates(programmeId, q)
            if (res.success) setDelegateMatches(res.data || [])
        }, 250)
        return () => clearTimeout(t)
    }, [delegateQuery, programmeId])

    const waitingQueue = useMemo(
        () =>
            [...data.visits]
                .filter((v) => v.status === "WAITING_FOR_DOCTOR")
                .sort((a, b) => {
                    const pa = PRIORITY_RANK[a.priority] ?? 2
                    const pb = PRIORITY_RANK[b.priority] ?? 2
                    if (pa !== pb) return pa - pb
                    return (a.queueSequence || 0) - (b.queueSequence || 0)
                }),
        [data.visits]
    )

    const doctorQueue = useMemo(
        () =>
            data.visits.filter(
                (v) => v.status === "WITH_DOCTOR" || v.status === "WAITING_FOR_DOCTOR" || v.status === "IN_OBSERVATION"
            ),
        [data.visits]
    )

    const pharmacyQueue = useMemo(
        () => data.visits.filter((v) => v.status === "SENT_TO_PHARMACY" || v.status === "READY_FOR_PICKUP"),
        [data.visits]
    )

    const filteredHistory = useMemo(() => {
        const q = historySearch.trim().toLowerCase()
        if (!q) return data.visits
        return data.visits.filter((v) =>
            [v.queueCode, v.patientName, v.patientEmail, v.patientPhone, v.complaint, v.diagnosis, v.status, v.zoneCode]
                .filter(Boolean)
                .join(" ")
                .toLowerCase()
                .includes(q)
        )
    }, [data.visits, historySearch])

    async function handleCheckIn(e: React.FormEvent) {
        e.preventDefault()
        if (!patientName.trim()) {
            toast.error("Enter patient name")
            return
        }
        setCheckingIn(true)
        const res = await checkInClinicPatient({
            programmeId,
            campZoneId: patientZoneId || null,
            registrationId: selectedRegId,
            patientName,
            patientEmail,
            patientPhone,
            gender: patientGender,
            age: patientAge,
            priority,
            complaint: triageComplaint,
            vitals: { bp: vitalBp, temp: vitalTemp, pulse: vitalPulse },
            notifyEmail,
            notifySms,
        })
        setCheckingIn(false)
        if (res.success) {
            toast.success(`Patient checked in! Queue Code: ${res.queueCode}`)
            setDelegateQuery("")
            setDelegateMatches([])
            setSelectedRegId(null)
            setPatientName("")
            setPatientEmail("")
            setPatientPhone("")
            setPatientGender("")
            setPatientAge("")
            setPriority("NORMAL")
            setTriageComplaint("")
            setVitalBp("")
            setVitalTemp("")
            setVitalPulse("")
            reload(zoneFilter)
        } else {
            toast.error(res.error || "Check-in failed")
        }
    }

    function openConsultation(visit: any) {
        setActiveVisit(visit)
        setDocComplaint(visit.complaint || "")
        setDocNotes(visit.clinicalNotes || "")
        setDocDiagnosis(visit.diagnosis || "")
        setDocBp(visit.vitals?.bp || "")
        setDocTemp(visit.vitals?.temp || "")
        setDocPulse(visit.vitals?.pulse || "")
        setPrescriptions(
            visit.prescriptions && visit.prescriptions.length > 0
                ? visit.prescriptions
                : [{ drug: "", dosage: "", frequency: "", duration: "", instructions: "" }]
        )
    }

    async function handleStartConsultation(visit: any) {
        setBusyId(`start-${visit.id}`)
        const res = await startClinicConsultation(visit.id)
        setBusyId(null)
        if (res.success) {
            toast.success(`Called ${visit.queueCode} (${visit.patientName})`)
            openConsultation({ ...visit, status: "WITH_DOCTOR" })
            reload(zoneFilter, true)
        } else {
            toast.error(res.error || "Could not start consultation")
        }
    }

    async function handleSaveConsultation(
        nextStatus: "SENT_TO_PHARMACY" | "READY_FOR_PICKUP" | "IN_OBSERVATION" | "REFERRED" | "COMPLETED"
    ) {
        if (!activeVisit) return
        if (!docComplaint.trim()) {
            toast.error("Please document the patient's complaint before saving.")
            return
        }
        setSavingConsult(true)
        const res = await saveClinicConsultation({
            visitId: activeVisit.id,
            complaint: docComplaint,
            clinicalNotes: docNotes,
            diagnosis: docDiagnosis,
            vitals: { bp: docBp, temp: docTemp, pulse: docPulse },
            prescriptions,
            nextStatus,
        })
        setSavingConsult(false)
        if (res.success) {
            toast.success(
                nextStatus === "SENT_TO_PHARMACY"
                    ? `Sent ${activeVisit.queueCode} to Pharmacy Desk!`
                    : nextStatus === "READY_FOR_PICKUP"
                    ? `Patient ${activeVisit.queueCode} notified to pick up medication!`
                    : `Updated ${activeVisit.queueCode} to ${nextStatus}.`
            )
            setActiveVisit(null)
            reload(zoneFilter)
        } else {
            toast.error(res.error || "Failed to save consultation")
        }
    }

    async function handleReadyForPickup(visit: any) {
        setBusyId(`ready-${visit.id}`)
        const res = await markClinicReadyForPickup(visit.id, pharmNotesById[visit.id])
        setBusyId(null)
        if (res.success) {
            toast.success(`Notified ${visit.patientName} (${visit.queueCode}) to move to Pharmacy!`)
            reload(zoneFilter)
        } else {
            toast.error(res.error || "Failed to notify patient")
        }
    }

    async function handleDispensed(visit: any) {
        setBusyId(`disp-${visit.id}`)
        const res = await markClinicDispensed(visit.id, pharmNotesById[visit.id])
        setBusyId(null)
        if (res.success) {
            toast.success(`Marked ${visit.queueCode} dispensed & completed!`)
            reload(zoneFilter)
        } else {
            toast.error(res.error || "Failed to mark dispensed")
        }
    }

    function exportClinicCsv() {
        const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`
        const lines = [
            ["Queue Code", "Zone", "Patient", "Phone", "Priority", "Status", "Complaint", "Diagnosis", "Prescriptions", "Doctor", "Pharmacist", "Checked In"].map(esc).join(","),
            ...data.visits.map((v) =>
                [
                    v.queueCode,
                    v.zoneCode,
                    v.patientName,
                    v.patientPhone,
                    v.priority,
                    v.status,
                    v.complaint,
                    v.diagnosis,
                    (v.prescriptions || []).map((p: any) => `${p.drug} ${p.dosage} ${p.frequency} (${p.duration})`).join("; "),
                    v.doctorName,
                    v.pharmacistName,
                    v.checkedInAt,
                ]
                    .map(esc)
                    .join(",")
            ),
        ]
        const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" })
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = `camp-clinic-report-${new Date().toISOString().slice(0, 10)}.csv`
        a.click()
        URL.revokeObjectURL(url)
    }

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
                            <Stethoscope className="w-6 h-6 text-emerald-700" />
                            Camp Clinic &amp; Pharmacy Desk
                        </h1>
                        <p className="text-sm text-muted-foreground">{data.programme.title}</p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {data.zones.length > 0 && (
                        <select
                            value={zoneFilter}
                            onChange={(e) => {
                                setZoneFilter(e.target.value)
                                reload(e.target.value)
                            }}
                            className="h-9 border rounded-md px-3 text-sm bg-white font-medium"
                        >
                            <option value="ALL">All Camp Zones</option>
                            {data.zones.map((z) => (
                                <option key={z.id} value={z.code}>{z.code} — {z.name}</option>
                            ))}
                        </select>
                    )}
                    <Button variant="outline" size="sm" asChild>
                        <Link href={`/programmes/${programmeId}/clinic`} target="_blank">
                            <ExternalLink className="w-4 h-4 mr-1.5" />
                            Patient Portal
                        </Link>
                    </Button>
                    <Button variant="outline" size="sm" onClick={exportClinicCsv}>
                        <Download className="w-4 h-4 mr-1.5" />
                        Export CSV
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => reload(zoneFilter)} disabled={refreshing}>
                        <RefreshCw className={`w-4 h-4 mr-1.5 ${refreshing ? "animate-spin" : ""}`} />
                        Refresh
                    </Button>
                </div>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <Card className="border-amber-200 bg-amber-50/40">
                    <CardContent className="p-3.5">
                        <p className="text-[11px] font-bold uppercase text-amber-800">Waiting for Doctor</p>
                        <p className="text-2xl font-black text-amber-700 mt-0.5">{data.stats.waiting}</p>
                    </CardContent>
                </Card>
                <Card className="border-blue-200 bg-blue-50/40">
                    <CardContent className="p-3.5">
                        <p className="text-[11px] font-bold uppercase text-blue-800">With Doctor</p>
                        <p className="text-2xl font-black text-blue-700 mt-0.5">{data.stats.withDoctor}</p>
                    </CardContent>
                </Card>
                <Card className="border-purple-200 bg-purple-50/40">
                    <CardContent className="p-3.5">
                        <p className="text-[11px] font-bold uppercase text-purple-800">At Pharmacy</p>
                        <p className="text-2xl font-black text-purple-700 mt-0.5">{data.stats.sentToPharmacy}</p>
                    </CardContent>
                </Card>
                <Card className="border-emerald-200 bg-emerald-50/40">
                    <CardContent className="p-3.5">
                        <p className="text-[11px] font-bold uppercase text-emerald-800">Ready for Pickup</p>
                        <p className="text-2xl font-black text-emerald-700 mt-0.5">{data.stats.readyForPickup}</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-3.5">
                        <p className="text-[11px] font-bold uppercase text-gray-500">Completed</p>
                        <p className="text-2xl font-black text-gray-900 mt-0.5">{data.stats.completed}</p>
                    </CardContent>
                </Card>
            </div>

            <Tabs defaultValue="triage" className="space-y-4">
                <TabsList className="flex flex-wrap h-auto gap-1 bg-slate-100 p-1 rounded-xl">
                    <TabsTrigger value="triage" className="text-xs sm:text-sm font-semibold">
                        <UserPlus className="w-4 h-4 mr-1.5 text-emerald-700" />
                        Triage / Check-In ({waitingQueue.length})
                    </TabsTrigger>
                    <TabsTrigger value="doctor" className="text-xs sm:text-sm font-semibold">
                        <Stethoscope className="w-4 h-4 mr-1.5 text-blue-600" />
                        Doctor Desk ({doctorQueue.length})
                    </TabsTrigger>
                    <TabsTrigger value="pharmacy" className="text-xs sm:text-sm font-semibold">
                        <Pill className="w-4 h-4 mr-1.5 text-purple-600" />
                        Pharmacy Desk ({pharmacyQueue.length})
                    </TabsTrigger>
                    <TabsTrigger value="history" className="text-xs sm:text-sm font-semibold">
                        <Activity className="w-4 h-4 mr-1.5 text-gray-600" />
                        All Visits ({data.visits.length})
                    </TabsTrigger>
                </TabsList>

                {/* TAB 1: TRIAGE & CHECK-IN */}
                <TabsContent value="triage" className="grid lg:grid-cols-2 gap-6 items-start">
                    <Card className="border-emerald-200">
                        <CardHeader>
                            <CardTitle className="text-lg">Check In Patient &amp; Issue Queue Code</CardTitle>
                            <CardDescription>Search a registered delegate or enter walk-in details to issue a clinic queue number.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleCheckIn} className="space-y-3">
                                <div>
                                    <Label className="text-xs">Quick Delegate Lookup (Name, Email, or Phone)</Label>
                                    <div className="relative">
                                        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                        <Input
                                            value={delegateQuery}
                                            onChange={(e) => setDelegateQuery(e.target.value)}
                                            placeholder="Type delegate name or email..."
                                            className="pl-9"
                                        />
                                    </div>
                                    {delegateMatches.length > 0 && (
                                        <div className="mt-1 border rounded-lg bg-white shadow-sm divide-y max-h-40 overflow-y-auto">
                                            {delegateMatches.map((d) => (
                                                <button
                                                    key={d.id}
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedRegId(d.id)
                                                        setPatientName(d.name)
                                                        setPatientEmail(d.email || "")
                                                        setPatientPhone(d.phone || "")
                                                        setPatientGender(d.gender || "")
                                                        if (d.campZoneId) setPatientZoneId(d.campZoneId)
                                                        setDelegateQuery("")
                                                        setDelegateMatches([])
                                                    }}
                                                    className="w-full text-left px-3 py-2 text-xs hover:bg-emerald-50 flex items-center justify-between"
                                                >
                                                    <span>
                                                        <strong>{d.name}</strong> ({d.email})
                                                    </span>
                                                    {d.zoneCode && <Badge variant="outline" className="text-[10px]">{d.zoneCode}</Badge>}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <Label>Patient Full Name *</Label>
                                        <Input required value={patientName} onChange={(e) => setPatientName(e.target.value)} />
                                    </div>
                                    <div>
                                        <Label>Camp Zone</Label>
                                        <select
                                            value={patientZoneId}
                                            onChange={(e) => setPatientZoneId(e.target.value)}
                                            className="w-full h-9 border rounded-md px-2 text-sm bg-white"
                                        >
                                            <option value="">General / National</option>
                                            {data.zones.map((z) => (
                                                <option key={z.id} value={z.id}>{z.code} — {z.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    <div className="col-span-2">
                                        <Label>Email (for alerts)</Label>
                                        <Input type="email" value={patientEmail} onChange={(e) => setPatientEmail(e.target.value)} />
                                    </div>
                                    <div>
                                        <Label>Phone</Label>
                                        <Input value={patientPhone} onChange={(e) => setPatientPhone(e.target.value)} />
                                    </div>
                                    <div>
                                        <Label>Priority</Label>
                                        <select
                                            value={priority}
                                            onChange={(e) => setPriority(e.target.value as any)}
                                            className="w-full h-9 border rounded-md px-2 text-sm bg-white"
                                        >
                                            <option value="NORMAL">Normal</option>
                                            <option value="URGENT">Urgent</option>
                                            <option value="EMERGENCY">Emergency</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-3 gap-2">
                                    <div>
                                        <Label className="text-xs">BP (mmHg)</Label>
                                        <Input value={vitalBp} onChange={(e) => setVitalBp(e.target.value)} placeholder="120/80" />
                                    </div>
                                    <div>
                                        <Label className="text-xs">Temp (°C)</Label>
                                        <Input value={vitalTemp} onChange={(e) => setVitalTemp(e.target.value)} placeholder="36.8" />
                                    </div>
                                    <div>
                                        <Label className="text-xs">Pulse (bpm)</Label>
                                        <Input value={vitalPulse} onChange={(e) => setVitalPulse(e.target.value)} placeholder="76" />
                                    </div>
                                </div>

                                <div>
                                    <Label>Initial Complaint (Optional)</Label>
                                    <Textarea
                                        rows={2}
                                        value={triageComplaint}
                                        onChange={(e) => setTriageComplaint(e.target.value)}
                                        placeholder="e.g. Headache, fever, stomach ache..."
                                    />
                                </div>

                                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                                    <label className="flex items-center gap-1.5 cursor-pointer">
                                        <input type="checkbox" checked={notifyEmail} onChange={(e) => setNotifyEmail(e.target.checked)} />
                                        <span>Send Email Notifications</span>
                                    </label>
                                    <label className="flex items-center gap-1.5 cursor-pointer">
                                        <input type="checkbox" checked={notifySms} onChange={(e) => setNotifySms(e.target.checked)} />
                                        <span>Send SMS Notifications (if configured)</span>
                                    </label>
                                </div>

                                <Button type="submit" disabled={checkingIn} className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold">
                                    {checkingIn ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <UserPlus className="w-4 h-4 mr-2" />}
                                    Issue Queue Number &amp; Check In
                                </Button>
                            </form>
                        </CardContent>
                    </Card>

                    {/* Live Waiting Queue */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg">Waiting Queue ({waitingQueue.length})</CardTitle>
                            <CardDescription>Ordered by priority (Emergency → Urgent → Normal), then arrival order.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-2.5">
                            {waitingQueue.length === 0 ? (
                                <p className="text-sm text-muted-foreground text-center py-8">No patients currently waiting for the doctor.</p>
                            ) : (
                                waitingQueue.map((v) => (
                                    <div key={v.id} className="p-3 rounded-xl border bg-white flex flex-wrap items-center justify-between gap-2">
                                        <div className="space-y-0.5">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <Badge className="font-mono bg-emerald-800 text-white">{v.queueCode}</Badge>
                                                <span className="font-bold text-sm">{v.patientName}</span>
                                                {v.priority !== "NORMAL" && (
                                                    <Badge variant="destructive" className="text-[10px]">{v.priority}</Badge>
                                                )}
                                            </div>
                                            <p className="text-xs text-gray-600">{v.complaint || "No triage note yet"}</p>
                                            {(v.vitals?.bp || v.vitals?.temp) && (
                                                <p className="text-[11px] text-gray-500">
                                                    Vitals: {v.vitals?.bp ? `BP ${v.vitals.bp}` : ""} {v.vitals?.temp ? `• Temp ${v.vitals.temp}°C` : ""} {v.vitals?.pulse ? `• Pulse ${v.vitals.pulse}` : ""}
                                                </p>
                                            )}
                                        </div>
                                        <Button
                                            size="sm"
                                            disabled={busyId === `start-${v.id}`}
                                            onClick={() => handleStartConsultation(v)}
                                            className="bg-blue-600 hover:bg-blue-700 text-white h-8 text-xs"
                                        >
                                            <Stethoscope className="w-3.5 h-3.5 mr-1" />
                                            Call to Doctor
                                        </Button>
                                    </div>
                                ))
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* TAB 2: DOCTOR CONSULTATION DESK */}
                <TabsContent value="doctor" className="space-y-3">
                    {doctorQueue.length === 0 ? (
                        <Card>
                            <CardContent className="p-10 text-center text-muted-foreground">
                                No active patients waiting or in consultation right now.
                            </CardContent>
                        </Card>
                    ) : (
                        <div className="grid md:grid-cols-2 gap-3">
                            {doctorQueue.map((v) => (
                                <Card key={v.id} className={v.status === "WITH_DOCTOR" ? "border-blue-300 bg-blue-50/20" : ""}>
                                    <CardContent className="p-4 space-y-2.5">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <Badge className="font-mono bg-emerald-800 text-white">{v.queueCode}</Badge>
                                                    <span className="font-bold text-gray-900">{v.patientName}</span>
                                                </div>
                                                <p className="text-xs text-gray-500 mt-0.5">
                                                    {v.zoneCode || "General"} • {v.patientPhone || v.patientEmail || "Walk-in"}
                                                </p>
                                            </div>
                                            {statusBadge(v.status)}
                                        </div>
                                        <p className="text-xs text-gray-700 bg-gray-50 p-2 rounded-lg">
                                            <strong>Complaint:</strong> {v.complaint || "Not documented yet"}
                                        </p>
                                        <div className="flex items-center gap-2 pt-1">
                                            {v.status === "WAITING_FOR_DOCTOR" && (
                                                <Button
                                                    size="sm"
                                                    onClick={() => handleStartConsultation(v)}
                                                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs"
                                                >
                                                    Call &amp; Consult
                                                </Button>
                                            )}
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={() => openConsultation(v)}
                                                className="text-xs border-emerald-600 text-emerald-800"
                                            >
                                                <Stethoscope className="w-3.5 h-3.5 mr-1.5" />
                                                Document &amp; Prescribe
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    )}
                </TabsContent>

                {/* TAB 3: PHARMACY DESK */}
                <TabsContent value="pharmacy" className="space-y-3">
                    {pharmacyQueue.length === 0 ? (
                        <Card>
                            <CardContent className="p-10 text-center text-muted-foreground">
                                No pending prescriptions at the Pharmacy Desk right now.
                            </CardContent>
                        </Card>
                    ) : (
                        <div className="grid md:grid-cols-2 gap-4">
                            {pharmacyQueue.map((v) => (
                                <Card
                                    key={v.id}
                                    className={
                                        v.status === "READY_FOR_PICKUP"
                                            ? "border-emerald-400 bg-emerald-50/30"
                                            : "border-purple-200"
                                    }
                                >
                                    <CardContent className="p-4 space-y-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <Badge className="font-mono bg-purple-700 text-white text-sm px-2.5">{v.queueCode}</Badge>
                                                    <span className="font-bold text-gray-900">{v.patientName}</span>
                                                </div>
                                                <p className="text-xs text-gray-500 mt-0.5">
                                                    Doctor: {v.doctorName || "Camp Doctor"} • Diagnosis: {v.diagnosis || "N/A"}
                                                </p>
                                            </div>
                                            {statusBadge(v.status)}
                                        </div>

                                        {/* Prescription List */}
                                        <div className="bg-white border rounded-xl p-2.5 space-y-1.5">
                                            <p className="text-[10px] font-bold uppercase text-purple-700 tracking-wider">Prescribed Medication</p>
                                            {(v.prescriptions || []).length === 0 ? (
                                                <p className="text-xs text-gray-400">No items listed.</p>
                                            ) : (
                                                (v.prescriptions || []).map((p: ClinicPrescriptionItem, idx: number) => (
                                                    <div key={idx} className="text-xs border-b last:border-0 pb-1 last:pb-0">
                                                        <span className="font-bold text-gray-900">{idx + 1}. {p.drug}</span>{" "}
                                                        <span className="text-emerald-800 font-semibold">{p.dosage}</span> — {p.frequency} ({p.duration})
                                                        {p.instructions && <span className="block text-[11px] text-gray-500 italic">{p.instructions}</span>}
                                                    </div>
                                                ))
                                            )}
                                        </div>

                                        <Input
                                            value={pharmNotesById[v.id] ?? v.pharmacyNotes ?? ""}
                                            onChange={(e) => setPharmNotesById({ ...pharmNotesById, [v.id]: e.target.value })}
                                            placeholder="Optional pharmacist note (e.g. take after food)..."
                                            className="h-8 text-xs"
                                        />

                                        <div className="flex flex-wrap gap-2">
                                            {v.status === "SENT_TO_PHARMACY" && (
                                                <Button
                                                    size="sm"
                                                    disabled={busyId === `ready-${v.id}`}
                                                    onClick={() => handleReadyForPickup(v)}
                                                    className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                                                >
                                                    <Bell className="w-3.5 h-3.5 mr-1.5" />
                                                    Notify Patient: Move to Pharmacy
                                                </Button>
                                            )}
                                            <Button
                                                size="sm"
                                                variant={v.status === "READY_FOR_PICKUP" ? "default" : "outline"}
                                                disabled={busyId === `disp-${v.id}`}
                                                onClick={() => handleDispensed(v)}
                                                className={`flex-1 text-xs font-bold ${
                                                    v.status === "READY_FOR_PICKUP" ? "bg-blue-700 hover:bg-blue-800 text-white" : ""
                                                }`}
                                            >
                                                <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                                                Dispensed &amp; Complete
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    )}
                </TabsContent>

                {/* TAB 4: ALL VISITS HISTORY */}
                <TabsContent value="history" className="space-y-3">
                    <div className="relative max-w-md">
                        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <Input
                            value={historySearch}
                            onChange={(e) => setHistorySearch(e.target.value)}
                            placeholder="Search queue code, patient, complaint, diagnosis..."
                            className="pl-9"
                        />
                    </div>
                    <div className="space-y-2">
                        {filteredHistory.map((v) => (
                            <Card key={v.id}>
                                <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <div className="space-y-0.5">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <Badge className="font-mono bg-gray-800 text-white">{v.queueCode}</Badge>
                                            <span className="font-bold text-sm text-gray-900">{v.patientName}</span>
                                            {statusBadge(v.status)}
                                            {v.zoneCode && <Badge variant="outline">{v.zoneCode}</Badge>}
                                        </div>
                                        <p className="text-gray-600">
                                            Complaint: {v.complaint || "—"} | Diagnosis: {v.diagnosis || "—"} | Drugs: {(v.prescriptions || []).length}
                                        </p>
                                    </div>
                                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => openConsultation(v)}>
                                        View / Edit
                                    </Button>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                </TabsContent>
            </Tabs>

            {/* DOCTOR CONSULTATION & PRESCRIPTION MODAL */}
            <Dialog open={!!activeVisit} onOpenChange={(o) => !o && setActiveVisit(null)}>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Badge className="font-mono bg-emerald-800 text-white">{activeVisit?.queueCode}</Badge>
                            <span>Consultation: {activeVisit?.patientName}</span>
                        </DialogTitle>
                        <DialogDescription>
                            Document clinical complaint, diagnosis, and prescription, then send to Pharmacy or discharge.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4">
                        <div className="grid grid-cols-3 gap-2">
                            <div>
                                <Label className="text-xs">BP</Label>
                                <Input value={docBp} onChange={(e) => setDocBp(e.target.value)} placeholder="120/80" />
                            </div>
                            <div>
                                <Label className="text-xs">Temp (°C)</Label>
                                <Input value={docTemp} onChange={(e) => setDocTemp(e.target.value)} placeholder="36.8" />
                            </div>
                            <div>
                                <Label className="text-xs">Pulse</Label>
                                <Input value={docPulse} onChange={(e) => setDocPulse(e.target.value)} placeholder="76" />
                            </div>
                        </div>

                        <div>
                            <Label>Presenting Complaint *</Label>
                            <Textarea
                                rows={2}
                                value={docComplaint}
                                onChange={(e) => setDocComplaint(e.target.value)}
                                placeholder="Document patient's symptoms and complaint..."
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <Label>Diagnosis / Impression</Label>
                                <Input value={docDiagnosis} onChange={(e) => setDocDiagnosis(e.target.value)} placeholder="e.g. Malaria, Tension Headache..." />
                            </div>
                            <div>
                                <Label>Clinical Notes</Label>
                                <Input value={docNotes} onChange={(e) => setDocNotes(e.target.value)} placeholder="Exam findings / advice..." />
                            </div>
                        </div>

                        {/* Prescription Builder */}
                        <div className="space-y-2 border rounded-xl p-3 bg-purple-50/40">
                            <div className="flex items-center justify-between">
                                <Label className="font-bold text-purple-900 flex items-center gap-1.5">
                                    <Pill className="w-4 h-4" />
                                    Prescription Medications
                                </Label>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs"
                                    onClick={() =>
                                        setPrescriptions([
                                            ...prescriptions,
                                            { drug: "", dosage: "", frequency: "", duration: "", instructions: "" },
                                        ])
                                    }
                                >
                                    <Plus className="w-3.5 h-3.5 mr-1" />
                                    Add Drug
                                </Button>
                            </div>

                            {prescriptions.map((item, idx) => (
                                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center bg-white p-2 rounded-lg border">
                                    <Input
                                        className="col-span-4 h-8 text-xs"
                                        placeholder="Drug name (e.g. Paracetamol)"
                                        value={item.drug}
                                        onChange={(e) => {
                                            const copy = [...prescriptions]
                                            copy[idx] = { ...copy[idx], drug: e.target.value }
                                            setPrescriptions(copy)
                                        }}
                                    />
                                    <Input
                                        className="col-span-2 h-8 text-xs"
                                        placeholder="500mg"
                                        value={item.dosage}
                                        onChange={(e) => {
                                            const copy = [...prescriptions]
                                            copy[idx] = { ...copy[idx], dosage: e.target.value }
                                            setPrescriptions(copy)
                                        }}
                                    />
                                    <Input
                                        className="col-span-3 h-8 text-xs"
                                        placeholder="2x daily"
                                        value={item.frequency}
                                        onChange={(e) => {
                                            const copy = [...prescriptions]
                                            copy[idx] = { ...copy[idx], frequency: e.target.value }
                                            setPrescriptions(copy)
                                        }}
                                    />
                                    <Input
                                        className="col-span-2 h-8 text-xs"
                                        placeholder="5 days"
                                        value={item.duration}
                                        onChange={(e) => {
                                            const copy = [...prescriptions]
                                            copy[idx] = { ...copy[idx], duration: e.target.value }
                                            setPrescriptions(copy)
                                        }}
                                    />
                                    <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        className="col-span-1 h-8 w-8 text-red-500"
                                        onClick={() => setPrescriptions(prescriptions.filter((_, i) => i !== idx))}
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </Button>
                                    <Input
                                        className="col-span-12 h-7 text-[11px]"
                                        placeholder="Special instructions (optional, e.g. take after meals)"
                                        value={item.instructions || ""}
                                        onChange={(e) => {
                                            const copy = [...prescriptions]
                                            copy[idx] = { ...copy[idx], instructions: e.target.value }
                                            setPrescriptions(copy)
                                        }}
                                    />
                                </div>
                            ))}
                        </div>
                    </div>

                    <DialogFooter className="flex flex-wrap gap-2 pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            disabled={savingConsult}
                            onClick={() => handleSaveConsultation("IN_OBSERVATION")}
                            className="text-xs"
                        >
                            Observation
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={savingConsult}
                            onClick={() => handleSaveConsultation("REFERRED")}
                            className="text-xs text-red-600 border-red-200"
                        >
                            Refer Out
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={savingConsult}
                            onClick={() => handleSaveConsultation("COMPLETED")}
                            className="text-xs"
                        >
                            Complete (No Rx)
                        </Button>
                        <Button
                            type="button"
                            disabled={savingConsult}
                            onClick={() => handleSaveConsultation("SENT_TO_PHARMACY")}
                            className="bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold"
                        >
                            {savingConsult ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : <Pill className="w-3.5 h-3.5 mr-1.5" />}
                            Send to Pharmacy
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
