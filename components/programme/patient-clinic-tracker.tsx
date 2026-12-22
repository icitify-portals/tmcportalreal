"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
    Stethoscope,
    Pill,
    CheckCircle2,
    Clock,
    Bell,
    RefreshCw,
    Search,
    UserPlus,
    Loader2,
    ArrowLeft,
    AlertCircle,
} from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
    getPatientClinicTracker,
    checkInClinicPatient,
    type ClinicPrescriptionItem,
} from "@/lib/actions/programme-clinic"

interface PatientClinicTrackerProps {
    programmeId: string
    initialData: {
        programme: { id: string; title: string; venue?: string | null }
        zones: { id: string; code: string; name: string }[]
        delegate: {
            id: string | null
            name: string
            email: string
            phone: string
            gender: string
            campZoneId: string
        } | null
        visits: any[]
    }
    initialRegId?: string
    initialCode?: string
}

const STEPS = [
    { key: "WAITING_FOR_DOCTOR", label: "Queue Issued" },
    { key: "WITH_DOCTOR", label: "With Doctor" },
    { key: "SENT_TO_PHARMACY", label: "At Pharmacy" },
    { key: "READY_FOR_PICKUP", label: "Ready for Pickup" },
    { key: "COMPLETED", label: "Dispensed" },
]

function getStepIndex(status: string): number {
    switch (status) {
        case "WAITING_FOR_DOCTOR":
            return 0
        case "WITH_DOCTOR":
        case "IN_OBSERVATION":
            return 1
        case "SENT_TO_PHARMACY":
            return 2
        case "READY_FOR_PICKUP":
            return 3
        case "COMPLETED":
            return 4
        default:
            return 1
    }
}

export function PatientClinicTracker({
    programmeId,
    initialData,
    initialRegId,
    initialCode,
}: PatientClinicTrackerProps) {
    const [data, setData] = useState(initialData)
    const [lookupCode, setLookupCode] = useState(initialCode || "")
    const [refreshing, setRefreshing] = useState(false)
    const [showCheckInForm, setShowCheckInForm] = useState(initialData.visits.length === 0)

    // Self Check-In state
    const [name, setName] = useState(initialData.delegate?.name || "")
    const [email, setEmail] = useState(initialData.delegate?.email || "")
    const [phone, setPhone] = useState(initialData.delegate?.phone || "")
    const [zoneId, setZoneId] = useState(initialData.delegate?.campZoneId || initialData.zones[0]?.id || "")
    const [complaint, setComplaint] = useState("")
    const [notifyEmail, setNotifyEmail] = useState(true)
    const [notifySms, setNotifySms] = useState(false)
    const [submitting, setSubmitting] = useState(false)

    const reload = useCallback(
        async (codeOverride?: string, silent = false) => {
            if (!silent) setRefreshing(true)
            const res = await getPatientClinicTracker(programmeId, {
                regId: initialRegId,
                queueCode: (codeOverride ?? lookupCode) || undefined,
            })
            if (res.success && res.programme) {
                setData(res as any)
            }
            if (!silent) setRefreshing(false)
        },
        [programmeId, initialRegId, lookupCode]
    )

    // Live auto-refresh every 12 seconds so patient sees doctor/pharmacy updates in real time
    useEffect(() => {
        const timer = setInterval(() => reload(undefined, true), 12000)
        return () => clearInterval(timer)
    }, [reload])

    async function handleSelfCheckIn(e: React.FormEvent) {
        e.preventDefault()
        if (!name.trim()) {
            toast.error("Please enter your full name")
            return
        }
        setSubmitting(true)
        const res = await checkInClinicPatient({
            programmeId,
            campZoneId: zoneId || null,
            registrationId: initialRegId || data.delegate?.id || null,
            patientName: name,
            patientEmail: email,
            patientPhone: phone,
            complaint,
            notifyEmail,
            notifySms,
        })
        setSubmitting(false)
        if (res.success && res.queueCode) {
            toast.success(`Checked in! Your Clinic Queue Code is ${res.queueCode}`)
            setLookupCode(res.queueCode)
            setComplaint("")
            setShowCheckInForm(false)
            await reload(res.queueCode)
        } else {
            toast.error(res.error || "Check-in failed")
        }
    }

    const activeVisit = data.visits[0] || null

    return (
        <div className="max-w-2xl mx-auto space-y-5">
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-2">
                <Button variant="outline" size="sm" asChild className="bg-white">
                    <Link href={initialRegId ? `/programmes/registrations/${initialRegId}/slip` : `/programmes/${programmeId}/schedule`}>
                        <ArrowLeft className="w-4 h-4 mr-1.5" />
                        Back
                    </Link>
                </Button>
                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowCheckInForm((s) => !s)}
                        className="bg-white text-emerald-800 border-emerald-300"
                    >
                        <UserPlus className="w-4 h-4 mr-1.5" />
                        {showCheckInForm ? "Hide Check-In" : "New Clinic Visit"}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => reload()} disabled={refreshing} className="bg-white">
                        <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
                    </Button>
                </div>
            </div>

            {/* Header Card */}
            <div className="bg-gradient-to-r from-emerald-800 via-green-700 to-teal-800 text-white p-5 rounded-2xl shadow-md">
                <div className="flex items-center gap-2 text-emerald-100 text-xs font-bold uppercase tracking-widest">
                    <Stethoscope className="w-4 h-4" />
                    TMC Camp Clinic &amp; Pharmacy
                </div>
                <h1 className="text-xl sm:text-2xl font-black mt-1">{data.programme.title}</h1>
                <p className="text-xs sm:text-sm text-emerald-100 mt-1">
                    Get your queue number, track your consultation live, and get notified the moment your medication is ready at the Pharmacy.
                </p>
            </div>

            {/* Queue Code Lookup Bar */}
            <Card>
                <CardContent className="p-3.5">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault()
                            reload(lookupCode)
                        }}
                        className="flex gap-2"
                    >
                        <div className="relative flex-1">
                            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <Input
                                value={lookupCode}
                                onChange={(e) => setLookupCode(e.target.value)}
                                placeholder="Track by Queue Code (e.g. SW1-CL-001)"
                                className="pl-9 uppercase"
                            />
                        </div>
                        <Button type="submit" variant="outline" className="shrink-0">
                            Track
                        </Button>
                    </form>
                </CardContent>
            </Card>

            {/* Active Visit Live Progress Card */}
            {activeVisit && (
                <Card className="border-2 border-emerald-600 shadow-lg overflow-hidden">
                    {/* Prominent Action Alert Banner */}
                    {activeVisit.status === "READY_FOR_PICKUP" && (
                        <div className="bg-emerald-600 text-white p-4 flex items-center gap-3 animate-pulse">
                            <div className="bg-white/20 p-2 rounded-full shrink-0">
                                <Bell className="w-6 h-6 text-amber-200" />
                            </div>
                            <div>
                                <p className="font-black text-base uppercase tracking-wide">
                                    Move to the Pharmacy Desk Now!
                                </p>
                                <p className="text-xs sm:text-sm text-emerald-50">
                                    Your medication for ticket <strong>{activeVisit.queueCode}</strong> is ready for pickup. Show this code at the Pharmacy counter.
                                </p>
                            </div>
                        </div>
                    )}

                    {activeVisit.status === "WITH_DOCTOR" && (
                        <div className="bg-blue-600 text-white p-3.5 flex items-center gap-3">
                            <Stethoscope className="w-5 h-5 shrink-0" />
                            <p className="text-xs sm:text-sm font-bold">
                                Doctor {activeVisit.doctorName ? `(${activeVisit.doctorName})` : ""} is attending to you now. Proceed to the Consultation Desk.
                            </p>
                        </div>
                    )}

                    {activeVisit.status === "SENT_TO_PHARMACY" && (
                        <div className="bg-purple-700 text-white p-3.5 flex items-center gap-3">
                            <Pill className="w-5 h-5 shrink-0" />
                            <p className="text-xs sm:text-sm font-bold">
                                Your prescription has been sent to the Pharmacy. Please wait — you will be alerted here as soon as it is ready for pickup.
                            </p>
                        </div>
                    )}

                    <CardHeader className="pb-3 bg-gray-50 border-b">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Your Clinic Queue Code</p>
                                <CardTitle className="text-3xl font-mono font-black text-emerald-800 tracking-wider">
                                    {activeVisit.queueCode}
                                </CardTitle>
                            </div>
                            <div className="text-right">
                                <p className="font-bold text-sm text-gray-900">{activeVisit.patientName}</p>
                                {activeVisit.zoneCode && (
                                    <Badge variant="outline" className="mt-1">{activeVisit.zoneCode} — {activeVisit.zoneName}</Badge>
                                )}
                            </div>
                        </div>
                    </CardHeader>

                    <CardContent className="p-4 sm:p-5 space-y-5">
                        {/* Stepper */}
                        <div className="grid grid-cols-5 gap-1 text-center">
                            {STEPS.map((st, idx) => {
                                const currentIdx = getStepIndex(activeVisit.status)
                                const done = idx < currentIdx || activeVisit.status === "COMPLETED"
                                const current = idx === currentIdx && activeVisit.status !== "COMPLETED"
                                return (
                                    <div key={st.key} className="flex flex-col items-center gap-1">
                                        <div
                                            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-black border-2 ${
                                                done
                                                    ? "bg-emerald-600 border-emerald-600 text-white"
                                                    : current
                                                    ? "bg-amber-100 border-amber-500 text-amber-900"
                                                    : "bg-gray-100 border-gray-200 text-gray-400"
                                            }`}
                                        >
                                            {done ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                                        </div>
                                        <span
                                            className={`text-[9px] sm:text-[10px] font-bold leading-tight ${
                                                done || current ? "text-gray-900" : "text-gray-400"
                                            }`}
                                        >
                                            {st.label}
                                        </span>
                                    </div>
                                )
                            })}
                        </div>

                        {activeVisit.status === "WAITING_FOR_DOCTOR" && (
                            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center justify-between text-sm">
                                <div className="flex items-center gap-2 text-amber-900 font-semibold">
                                    <Clock className="w-4 h-4 text-amber-600" />
                                    <span>Waiting for Doctor</span>
                                </div>
                                <span className="font-black text-amber-800">
                                    {activeVisit.aheadCount === 0
                                        ? "You are next!"
                                        : `${activeVisit.aheadCount} patient(s) ahead`}
                                </span>
                            </div>
                        )}

                        {activeVisit.complaint && (
                            <div className="bg-gray-50 rounded-xl p-3 border text-xs sm:text-sm space-y-1">
                                <p className="text-[10px] font-bold uppercase text-gray-400">Documented Complaint</p>
                                <p className="text-gray-800">{activeVisit.complaint}</p>
                            </div>
                        )}

                        {(activeVisit.prescriptions || []).length > 0 && (
                            <div className="bg-purple-50/60 border border-purple-200 rounded-xl p-3.5 space-y-2">
                                <p className="text-xs font-bold uppercase text-purple-800 flex items-center gap-1.5">
                                    <Pill className="w-4 h-4" />
                                    Your Prescribed Medication
                                </p>
                                <div className="divide-y divide-purple-100">
                                    {(activeVisit.prescriptions as ClinicPrescriptionItem[]).map((p, idx) => (
                                        <div key={idx} className="py-1.5 text-xs sm:text-sm">
                                            <p className="font-bold text-gray-900">
                                                {idx + 1}. {p.drug} <span className="text-emerald-700">{p.dosage}</span>
                                            </p>
                                            <p className="text-gray-600 text-xs">
                                                {p.frequency} • {p.duration}
                                                {p.instructions ? ` — ${p.instructions}` : ""}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                                {activeVisit.pharmacyNotes && (
                                    <p className="text-xs text-purple-900 bg-white/80 p-2 rounded-lg border border-purple-100">
                                        <strong>Pharmacist Note:</strong> {activeVisit.pharmacyNotes}
                                    </p>
                                )}
                            </div>
                        )}

                        <p className="text-[11px] text-center text-gray-400">
                            This page updates automatically every 12 seconds.
                        </p>
                    </CardContent>
                </Card>
            )}

            {/* Self Check-In Form */}
            {showCheckInForm && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg">Check In to Camp Clinic</CardTitle>
                        <CardDescription>
                            Submit your details to get a Queue Number/Code and track your visit live.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleSelfCheckIn} className="space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <Label>Full Name *</Label>
                                    <Input required value={name} onChange={(e) => setName(e.target.value)} />
                                </div>
                                <div>
                                    <Label>Camp Zone</Label>
                                    <select
                                        value={zoneId}
                                        onChange={(e) => setZoneId(e.target.value)}
                                        className="w-full h-9 border rounded-md px-2 text-sm bg-white"
                                    >
                                        <option value="">General / National</option>
                                        {data.zones.map((z) => (
                                            <option key={z.id} value={z.id}>{z.code} — {z.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <Label>Email (Optional for alerts)</Label>
                                    <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                                </div>
                                <div>
                                    <Label>Phone Number (Optional for SMS)</Label>
                                    <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
                                </div>
                            </div>

                            <div>
                                <Label>Brief Complaint / Symptoms</Label>
                                <Textarea
                                    rows={2}
                                    value={complaint}
                                    onChange={(e) => setComplaint(e.target.value)}
                                    placeholder="Briefly describe how you feel..."
                                />
                            </div>

                            <div className="flex flex-wrap gap-4 text-xs pt-1">
                                <label className="flex items-center gap-1.5 cursor-pointer">
                                    <input type="checkbox" checked={notifyEmail} onChange={(e) => setNotifyEmail(e.target.checked)} />
                                    <span>Email me when ready for Pharmacy</span>
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer">
                                    <input type="checkbox" checked={notifySms} onChange={(e) => setNotifySms(e.target.checked)} />
                                    <span>SMS alert (optional)</span>
                                </label>
                            </div>

                            <Button type="submit" disabled={submitting} className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold">
                                {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Stethoscope className="w-4 h-4 mr-2" />}
                                Get Clinic Queue Number
                            </Button>
                        </form>
                    </CardContent>
                </Card>
            )}
        </div>
    )
}
