"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { useParams } from "next/navigation"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
    Users,
    ArrowLeft,
    UserCheck,
    LogOut,
    Clock,
    Search,
    Plus,
    Printer,
    AlertTriangle,
    Camera,
    Upload,
    RotateCcw,
    Moon,
    Megaphone,
    Copy,
    Check,
    ShieldAlert,
    SwitchCamera,
    X,
} from "lucide-react"
import Link from "next/link"
import { toast } from "sonner"
import {
    getProgrammeVisitors,
    createProgrammeVisitor,
    checkOutProgrammeVisitor,
    updateVisitorOvernightExemption,
    broadcastVisitorCurfewAnnouncement,
} from "@/lib/actions/programme-camp-ops"
import { CampZoneSwitcher } from "@/components/programmes/camp-zone-switcher"

function getDefaultExpectedExitInput(): string {
    const now = new Date()
    const yyyy = now.getFullYear()
    const mm = String(now.getMonth() + 1).padStart(2, "0")
    const dd = String(now.getDate()).padStart(2, "0")
    // Default planned exit to 6:30 PM today (before 7:00 PM curfew)
    return `${yyyy}-${mm}-${dd}T18:30`
}

function getVisitorCurfewInfo(v: any, now: Date) {
    if (v.status !== "CHECKED_IN") {
        return { isFlagged7pm: false, isPastExpectedExit: false, needsDeparture: false }
    }
    if (v.overnightApproved) {
        return { isFlagged7pm: false, isPastExpectedExit: false, needsDeparture: false }
    }

    const checkIn = new Date(v.checkInTime)
    const isDifferentDay =
        checkIn.getFullYear() !== now.getFullYear() ||
        checkIn.getMonth() !== now.getMonth() ||
        checkIn.getDate() !== now.getDate()

    const isAtOrAfter7pm = now.getHours() >= 19
    const isFlagged7pm = isAtOrAfter7pm || isDifferentDay

    const expectedExit = v.expectedExitTime ? new Date(v.expectedExitTime) : null
    const isPastExpectedExit = !!expectedExit && !isNaN(expectedExit.getTime()) && now > expectedExit

    return {
        isFlagged7pm,
        isPastExpectedExit,
        needsDeparture: isFlagged7pm || isPastExpectedExit,
    }
}

export default function AdminProgrammeVisitorsPage() {
    const params = useParams()
    const id = params.id as string

    const [visitors, setVisitors] = useState<any[]>([])
    const [loading, setLoading] = useState(true)
    const [activeZoneId, setActiveZoneId] = useState<string | null>(null)
    const [now, setNow] = useState<Date>(() => new Date())
    const [searchQuery, setSearchQuery] = useState("")
    const [statusFilter, setStatusFilter] = useState<
        "ALL" | "CHECKED_IN" | "FLAGGED" | "OVERNIGHT" | "CHECKED_OUT" | "ANNOUNCEMENT"
    >("ALL")

    const [showCreateModal, setShowCreateModal] = useState(false)
    const [activeVisitorBadge, setActiveVisitorBadge] = useState<any | null>(null)
    const [overnightModalVisitor, setOvernightModalVisitor] = useState<any | null>(null)
    const [overnightModalReason, setOvernightModalReason] = useState("")
    const [isUpdatingOvernight, setIsUpdatingOvernight] = useState(false)
    const [isBroadcasting, setIsBroadcasting] = useState(false)
    const [copiedScript, setCopiedScript] = useState(false)

    // Form state
    const [visitorName, setVisitorName] = useState("")
    const [phoneNumber, setPhoneNumber] = useState("")
    const [email, setEmail] = useState("")
    const [organization, setOrganization] = useState("")
    const [purpose, setPurpose] = useState("Visiting Delegate")
    const [hostDelegateName, setHostDelegateName] = useState("")
    const [hostDelegatePhone, setHostDelegatePhone] = useState("")
    const [tagNumber, setTagNumber] = useState("")
    const [expectedExitTime, setExpectedExitTime] = useState(getDefaultExpectedExitInput)
    const [overnightApproved, setOvernightApproved] = useState(false)
    const [overnightReason, setOvernightReason] = useState("")
    const [securityNotes, setSecurityNotes] = useState("")
    const [photoUrl, setPhotoUrl] = useState<string>("")
    const [isSubmitting, setIsSubmitting] = useState(false)

    // Camera capture state
    const videoRef = useRef<HTMLVideoElement | null>(null)
    const streamRef = useRef<MediaStream | null>(null)
    const [cameraActive, setCameraActive] = useState(false)
    const [facingMode, setFacingMode] = useState<"user" | "environment">("environment")
    const [cameraError, setCameraError] = useState("")

    const stopCamera = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((track) => track.stop())
            streamRef.current = null
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null
        }
        setCameraActive(false)
    }, [])

    const startCamera = useCallback(
        async (mode: "user" | "environment" = facingMode) => {
            setCameraError("")
            stopCamera()
            try {
                if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                    setCameraError("Camera API is not supported on this device/browser. Please use Upload Photo.")
                    return
                }
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: mode, width: { ideal: 640 }, height: { ideal: 640 } },
                    audio: false,
                })
                streamRef.current = stream
                setCameraActive(true)
                requestAnimationFrame(() => {
                    if (videoRef.current) {
                        videoRef.current.srcObject = stream
                        videoRef.current.play().catch(() => {})
                    }
                })
            } catch (err: any) {
                setCameraError(err?.message || "Unable to access camera. Check permissions or upload a photo.")
            }
        },
        [facingMode, stopCamera]
    )

    const capturePhoto = () => {
        const video = videoRef.current
        if (!video) return
        const size = 320
        const canvas = document.createElement("canvas")
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext("2d")
        if (!ctx) return

        const vw = video.videoWidth || size
        const vh = video.videoHeight || size
        const minSide = Math.min(vw, vh)
        const sx = (vw - minSide) / 2
        const sy = (vh - minSide) / 2
        ctx.drawImage(video, sx, sy, minSide, minSide, 0, 0, size, size)
        const dataUrl = canvas.toDataURL("image/jpeg", 0.78)
        setPhotoUrl(dataUrl)
        stopCamera()
        toast.success("Visitor face photo captured!")
    }

    const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        const reader = new FileReader()
        reader.onload = () => {
            const img = new Image()
            img.onload = () => {
                const size = 320
                const canvas = document.createElement("canvas")
                canvas.width = size
                canvas.height = size
                const ctx = canvas.getContext("2d")
                if (!ctx) return
                const minSide = Math.min(img.width, img.height)
                const sx = (img.width - minSide) / 2
                const sy = (img.height - minSide) / 2
                ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
                setPhotoUrl(canvas.toDataURL("image/jpeg", 0.78))
                stopCamera()
            }
            img.src = String(reader.result)
        }
        reader.readAsDataURL(file)
    }

    useEffect(() => {
        return () => stopCamera()
    }, [stopCamera])

    // Update current clock every 30s so 7:00 PM curfew flags activate live automatically
    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 30000)
        return () => clearInterval(timer)
    }, [])

    const loadData = async (zoneId: string | null = activeZoneId) => {
        setLoading(true)
        const res = await getProgrammeVisitors(id, zoneId)
        if (res.success) {
            setVisitors(res.data)
        } else {
            toast.error(res.error || "Failed to load visitors")
        }
        setLoading(false)
    }

    useEffect(() => {
        if (id) loadData(activeZoneId)
    }, [id, activeZoneId])

    const closeCreateModal = () => {
        stopCamera()
        setShowCreateModal(false)
    }

    const handleCreateVisitor = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!visitorName.trim() || !phoneNumber.trim()) {
            toast.error("Visitor name and phone number are required")
            return
        }
        if (!expectedExitTime) {
            toast.error("Please enter the visitor's expected exit time from camp")
            return
        }
        if (overnightApproved && !overnightReason.trim()) {
            toast.error("Please provide the approved reason for overnight stay")
            return
        }

        setIsSubmitting(true)
        const res = await createProgrammeVisitor({
            programmeId: id,
            visitorName,
            phoneNumber,
            email,
            organization,
            purpose,
            hostDelegateName,
            hostDelegatePhone,
            tagNumber,
            expectedExitTime: new Date(expectedExitTime).toISOString(),
            photoUrl: photoUrl || undefined,
            overnightApproved,
            overnightReason: overnightApproved ? overnightReason : undefined,
            securityNotes,
        })

        if (res.success) {
            toast.success(`Visitor checked in! Number: ${res.tagNumber}`)
            stopCamera()
            setShowCreateModal(false)
            // Reset form
            setVisitorName("")
            setPhoneNumber("")
            setEmail("")
            setOrganization("")
            setPurpose("Visiting Delegate")
            setHostDelegateName("")
            setHostDelegatePhone("")
            setTagNumber("")
            setExpectedExitTime(getDefaultExpectedExitInput())
            setOvernightApproved(false)
            setOvernightReason("")
            setSecurityNotes("")
            setPhotoUrl("")
            await loadData()
            // Immediately display the generated Visitor Pass for printing
            if (res.visitor) {
                setActiveVisitorBadge(res.visitor)
            }
        } else {
            toast.error(res.error || "Failed to check in visitor")
        }
        setIsSubmitting(false)
    }

    const handleCheckOut = async (visitorId: string, name: string) => {
        if (!confirm(`Confirm check-out for visitor: ${name}?`)) return
        const res = await checkOutProgrammeVisitor(visitorId)
        if (res.success) {
            toast.success(`${name} checked out successfully`)
            loadData()
        } else {
            toast.error(res.error || "Failed to check out visitor")
        }
    }

    const openOvernightModal = (v: any) => {
        setOvernightModalVisitor(v)
        setOvernightModalReason(v.overnightReason || "")
    }

    const handleSaveOvernightExemption = async (approved: boolean) => {
        if (!overnightModalVisitor) return
        if (approved && !overnightModalReason.trim()) {
            toast.error("Please state the valid reason for sleeping on camp")
            return
        }
        setIsUpdatingOvernight(true)
        const res = await updateVisitorOvernightExemption(
            overnightModalVisitor.id,
            approved,
            overnightModalReason
        )
        if (res.success) {
            toast.success(
                approved
                    ? `Overnight stay approved for ${overnightModalVisitor.visitorName}`
                    : `Overnight exemption revoked for ${overnightModalVisitor.visitorName}`
            )
            setOvernightModalVisitor(null)
            loadData()
        } else {
            toast.error(res.error || "Failed to update overnight status")
        }
        setIsUpdatingOvernight(false)
    }

    const checkedInVisitors = visitors.filter((v) => v.status === "CHECKED_IN")
    const nonExemptOnCamp = checkedInVisitors.filter((v) => !v.overnightApproved)
    const overnightOnCamp = checkedInVisitors.filter((v) => !!v.overnightApproved)
    const flaggedVisitors = checkedInVisitors.filter((v) => getVisitorCurfewInfo(v, now).needsDeparture)
    const checkedOutCount = visitors.filter((v) => v.status === "CHECKED_OUT").length
    const isPast7pm = now.getHours() >= 19

    const buildAnnouncementScript = () => {
        if (nonExemptOnCamp.length === 0) return ""
        const lines = nonExemptOnCamp.map(
            (v, idx) =>
                `${idx + 1}. ${v.visitorName} (Tag: ${v.tagNumber || "N/A"})${v.hostDelegateName ? ` — visiting ${v.hostDelegateName}` : ""}${v.expectedExitTime ? ` [Planned Exit: ${new Date(v.expectedExitTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}]` : ""}`
        )
        return `Assalamu alaykum. Attention please! Camp Security reminds all non-residential day visitors that visiting hours end at 7:00 PM. The following ${nonExemptOnCamp.length} visitor(s) are still registered on camp and are kindly requested to proceed to the Security Gate for check-out immediately (unless granted approved overnight clearance):\n\n${lines.join("\n")}\n\nJazakumullahu khayran for your cooperation.`
    }

    const handleCopyAnnouncement = async () => {
        const script = buildAnnouncementScript()
        if (!script) {
            toast.error("No non-exempted visitors currently on camp")
            return
        }
        try {
            await navigator.clipboard.writeText(script)
            setCopiedScript(true)
            toast.success("PA Announcement script copied!")
            setTimeout(() => setCopiedScript(false), 2500)
        } catch {
            toast.error("Failed to copy script")
        }
    }

    const handleBroadcastCurfew = async () => {
        if (!confirm(`Publish the list of ${nonExemptOnCamp.length} visitor(s) on camp to the official Broadcast Notices Hub?`)) return
        setIsBroadcasting(true)
        const res = await broadcastVisitorCurfewAnnouncement(id)
        if (res.success) {
            toast.success(`Curfew announcement published for ${res.count} visitor(s)!`)
        } else {
            toast.error(res.error || "Failed to broadcast announcement")
        }
        setIsBroadcasting(false)
    }

    const filteredVisitors = visitors.filter((v) => {
        const q = searchQuery.toLowerCase()
        const matchesQuery =
            v.visitorName.toLowerCase().includes(q) ||
            v.phoneNumber.includes(searchQuery) ||
            (v.tagNumber && v.tagNumber.toLowerCase().includes(q)) ||
            (v.organization && v.organization.toLowerCase().includes(q)) ||
            (v.hostDelegateName && v.hostDelegateName.toLowerCase().includes(q))

        if (!matchesQuery) return false
        if (statusFilter === "ALL") return true
        if (statusFilter === "CHECKED_IN") return v.status === "CHECKED_IN"
        if (statusFilter === "CHECKED_OUT") return v.status === "CHECKED_OUT"
        if (statusFilter === "OVERNIGHT") return v.status === "CHECKED_IN" && !!v.overnightApproved
        if (statusFilter === "FLAGGED") return getVisitorCurfewInfo(v, now).needsDeparture
        if (statusFilter === "ANNOUNCEMENT") return v.status === "CHECKED_IN" && !v.overnightApproved
        return true
    })

    return (
        <DashboardLayout>
            <div className="space-y-6 max-w-7xl mx-auto pb-12 print:hidden">
                <CampZoneSwitcher
                    programmeId={id}
                    mode="admin"
                    selectedZoneId={activeZoneId}
                    onZoneChange={(zId) => setActiveZoneId(zId)}
                />
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
                    <div className="flex items-center gap-3">
                        <Link href={`/dashboard/admin/programmes/${id}/registrations`}>
                            <Button variant="ghost" size="icon" className="rounded-xl">
                                <ArrowLeft className="w-5 h-5" />
                            </Button>
                        </Link>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <h1 className="text-2xl font-black text-gray-900 tracking-tight">Camp Visitor Management</h1>
                                <Badge className="bg-emerald-600 text-white font-bold text-xs">Security Desk</Badge>
                                <Badge className={`font-bold text-xs ${isPast7pm ? "bg-red-600 text-white animate-pulse" : "bg-amber-100 text-amber-800"}`}>
                                    <Clock className="w-3 h-3 mr-1" />
                                    {isPast7pm ? "7:00 PM Curfew Active" : "Curfew: 7:00 PM"}
                                </Badge>
                            </div>
                            <p className="text-xs text-gray-500 mt-0.5">
                                Capture visitor face photos, log expected exit times, enforce 7:00 PM curfew, issue printable passes, and publish on-camp announcements.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            variant="outline"
                            onClick={() => setStatusFilter("ANNOUNCEMENT")}
                            className="border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 font-bold rounded-xl gap-1.5 text-xs"
                        >
                            <Megaphone className="w-4 h-4" />
                            On-Camp Announcement ({nonExemptOnCamp.length})
                        </Button>
                        <Button
                            onClick={() => {
                                setExpectedExitTime(getDefaultExpectedExitInput())
                                setShowCreateModal(true)
                            }}
                            className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl gap-2 shadow-sm text-xs"
                        >
                            <Plus className="w-4 h-4" /> Check In New Visitor
                        </Button>
                    </div>
                </div>

                {/* 7:00 PM Curfew / Overdue Alert Banner */}
                {flaggedVisitors.length > 0 && (
                    <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
                        <div className="flex items-start gap-3">
                            <div className="p-2 bg-red-600 text-white rounded-xl shrink-0">
                                <ShieldAlert className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="text-sm font-black text-red-900">
                                    {flaggedVisitors.length} Visitor{flaggedVisitors.length === 1 ? "" : "s"} Flagged for Departure ({isPast7pm ? "7:00 PM Curfew Reached" : "Past Expected Exit Time"})
                                </h3>
                                <p className="text-xs text-red-800 mt-0.5">
                                    Announce their names so they exit the camp immediately, or grant an Overnight Stay Exemption if they have a valid reason to sleep on camp.
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={handleCopyAnnouncement}
                                className="rounded-xl text-xs font-bold border-red-300 bg-white text-red-800 hover:bg-red-100 gap-1.5"
                            >
                                {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                Copy PA Script
                            </Button>
                            <Button
                                size="sm"
                                disabled={isBroadcasting}
                                onClick={handleBroadcastCurfew}
                                className="rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white gap-1.5"
                            >
                                <Megaphone className="w-3.5 h-3.5" />
                                {isBroadcasting ? "Broadcasting..." : "Push to Noticeboard"}
                            </Button>
                        </div>
                    </div>
                )}

                {/* Metrics Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <Card className="rounded-2xl border border-gray-200/80 shadow-xs bg-white">
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">On Camp Now</p>
                                <p className="text-2xl font-black text-emerald-700 mt-1">{checkedInVisitors.length}</p>
                            </div>
                            <div className="w-11 h-11 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600">
                                <UserCheck className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>

                    <Card className={`rounded-2xl border shadow-xs ${flaggedVisitors.length > 0 ? "border-red-300 bg-red-50/40" : "border-gray-200/80 bg-white"}`}>
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <p className="text-[11px] font-semibold text-red-700 uppercase tracking-wider">Flagged (7PM / Overdue)</p>
                                <p className="text-2xl font-black text-red-700 mt-1">{flaggedVisitors.length}</p>
                            </div>
                            <div className="w-11 h-11 bg-red-100 rounded-2xl flex items-center justify-center text-red-600">
                                <AlertTriangle className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="rounded-2xl border border-gray-200/80 shadow-xs bg-white">
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <p className="text-[11px] font-semibold text-indigo-700 uppercase tracking-wider">Overnight Cleared</p>
                                <p className="text-2xl font-black text-indigo-700 mt-1">{overnightOnCamp.length}</p>
                            </div>
                            <div className="w-11 h-11 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600">
                                <Moon className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="rounded-2xl border border-gray-200/80 shadow-xs bg-white">
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Departed / Total</p>
                                <p className="text-2xl font-black text-gray-800 mt-1">
                                    {checkedOutCount} <span className="text-sm font-semibold text-gray-400">/ {visitors.length}</span>
                                </p>
                            </div>
                            <div className="w-11 h-11 bg-gray-100 rounded-2xl flex items-center justify-center text-gray-600">
                                <LogOut className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Search & Filter Toolbar */}
                <div className="bg-white p-3 rounded-2xl border border-gray-200 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
                    <div className="relative w-full lg:w-72">
                        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search name, VIS #, phone, host..."
                            className="pl-9 h-9 text-xs rounded-xl"
                        />
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                        {(
                            [
                                { key: "ALL", label: `All (${visitors.length})` },
                                { key: "CHECKED_IN", label: `On Camp (${checkedInVisitors.length})` },
                                { key: "ANNOUNCEMENT", label: `Announcement List (${nonExemptOnCamp.length})` },
                                { key: "FLAGGED", label: `Flagged (${flaggedVisitors.length})` },
                                { key: "OVERNIGHT", label: `Overnight (${overnightOnCamp.length})` },
                                { key: "CHECKED_OUT", label: `Departed (${checkedOutCount})` },
                            ] as const
                        ).map((tab) => (
                            <Button
                                key={tab.key}
                                size="sm"
                                variant={statusFilter === tab.key ? "default" : "outline"}
                                onClick={() => setStatusFilter(tab.key)}
                                className={`rounded-xl text-xs h-8 font-semibold ${
                                    statusFilter === tab.key && tab.key === "FLAGGED"
                                        ? "bg-red-600 hover:bg-red-700 text-white"
                                        : ""
                                }`}
                            >
                                {tab.label}
                            </Button>
                        ))}
                    </div>
                </div>

                {/* Dedicated Announcement Panel when viewing ANNOUNCEMENT tab */}
                {statusFilter === "ANNOUNCEMENT" && (
                    <Card className="rounded-2xl border-2 border-amber-300 bg-amber-50/60 shadow-xs">
                        <CardContent className="p-5 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-base font-black text-amber-950 flex items-center gap-2">
                                        <Megaphone className="w-5 h-5 text-amber-700" />
                                        Visitors On Camp — PA Announcement List ({nonExemptOnCamp.length})
                                    </h2>
                                    <p className="text-xs text-amber-900/80 mt-0.5">
                                        Lists all checked-in day visitors who must depart camp by 7:00 PM. Visitors with approved overnight reasons ({overnightOnCamp.length}) are automatically excluded.
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={handleCopyAnnouncement}
                                        disabled={nonExemptOnCamp.length === 0}
                                        className="rounded-xl text-xs font-bold bg-white border-amber-300 text-amber-900 gap-1.5"
                                    >
                                        {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                        Copy PA Script
                                    </Button>
                                    <Button
                                        size="sm"
                                        onClick={handleBroadcastCurfew}
                                        disabled={isBroadcasting || nonExemptOnCamp.length === 0}
                                        className="rounded-xl text-xs font-bold bg-amber-700 hover:bg-amber-800 text-white gap-1.5"
                                    >
                                        <Megaphone className="w-3.5 h-3.5" />
                                        {isBroadcasting ? "Publishing..." : "Publish to Broadcast Notices"}
                                    </Button>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Visitors Table */}
                {loading ? (
                    <div className="bg-white rounded-2xl p-12 text-center text-gray-400 text-xs">
                        Loading camp visitor records...
                    </div>
                ) : filteredVisitors.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center space-y-3">
                        <Users className="w-10 h-10 text-gray-300 mx-auto" />
                        <p className="text-sm font-semibold text-gray-700">No visitor records match this view</p>
                        <Button
                            onClick={() => setShowCreateModal(true)}
                            size="sm"
                            className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs mt-2"
                        >
                            <Plus className="w-3.5 h-3.5 mr-1.5" /> Check In Visitor
                        </Button>
                    </div>
                ) : (
                    <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-gray-50/80 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                                        <th className="py-3 px-4">Visitor / Photo / #</th>
                                        <th className="py-3 px-4">Contact & Org</th>
                                        <th className="py-3 px-4">Purpose / Host</th>
                                        <th className="py-3 px-4">In & Planned Exit</th>
                                        <th className="py-3 px-4">Curfew / Status</th>
                                        <th className="py-3 px-4 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 text-xs">
                                    {filteredVisitors.map((v) => {
                                        const curfew = getVisitorCurfewInfo(v, now)
                                        return (
                                            <tr
                                                key={v.id}
                                                className={`transition-colors ${
                                                    curfew.needsDeparture ? "bg-red-50/60 hover:bg-red-50" : "hover:bg-gray-50/50"
                                                }`}
                                            >
                                                <td className="py-3.5 px-4">
                                                    <div className="flex items-center gap-3">
                                                        {v.photoUrl ? (
                                                            // eslint-disable-next-line @next/next/no-img-element
                                                            <img
                                                                src={v.photoUrl}
                                                                alt={v.visitorName}
                                                                className="w-11 h-11 rounded-xl object-cover border border-gray-200 shrink-0"
                                                            />
                                                        ) : (
                                                            <div className="w-11 h-11 rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 font-black text-sm shrink-0">
                                                                {v.visitorName?.charAt(0)?.toUpperCase() || "V"}
                                                            </div>
                                                        )}
                                                        <div>
                                                            <div className="font-bold text-gray-900">{v.visitorName}</div>
                                                            <span className="inline-block mt-0.5 px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono text-[10px] rounded-md font-black">
                                                                {v.tagNumber || "NO TAG"}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="py-3.5 px-4 text-gray-600">
                                                    <div className="font-medium text-gray-800">{v.phoneNumber}</div>
                                                    <div className="text-[11px] text-gray-400">{v.organization || "Independent"}</div>
                                                </td>
                                                <td className="py-3.5 px-4">
                                                    <div className="font-semibold text-gray-800">{v.purpose}</div>
                                                    {v.hostDelegateName && (
                                                        <div className="text-[11px] text-gray-500">
                                                            Host: <span className="font-medium text-gray-700">{v.hostDelegateName}</span>
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-3.5 px-4 text-gray-600">
                                                    <div className="text-[11px]">
                                                        In: <span className="font-semibold text-gray-800">{new Date(v.checkInTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                                                    </div>
                                                    {v.expectedExitTime ? (
                                                        <div className={`text-[11px] mt-0.5 ${curfew.isPastExpectedExit ? "text-red-700 font-bold" : "text-gray-500"}`}>
                                                            Exit: {new Date(v.expectedExitTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                                                        </div>
                                                    ) : (
                                                        <div className="text-[10px] text-gray-400">Exit: By 7:00 PM</div>
                                                    )}
                                                </td>
                                                <td className="py-3.5 px-4 space-y-1">
                                                    {v.status === "CHECKED_OUT" ? (
                                                        <Badge className="bg-gray-100 text-gray-600 border-gray-200 font-bold text-[10px]">
                                                            Departed
                                                        </Badge>
                                                    ) : v.overnightApproved ? (
                                                        <div>
                                                            <Badge className="bg-indigo-100 text-indigo-800 border-indigo-200 font-bold text-[10px] gap-1">
                                                                <Moon className="w-3 h-3" /> Overnight Cleared
                                                            </Badge>
                                                            {v.overnightReason && (
                                                                <p className="text-[10px] text-indigo-700 mt-0.5 max-w-[160px] line-clamp-2">
                                                                    {v.overnightReason}
                                                                </p>
                                                            )}
                                                        </div>
                                                    ) : curfew.isFlagged7pm ? (
                                                        <Badge className="bg-red-600 text-white font-black text-[10px] gap-1 animate-pulse">
                                                            <AlertTriangle className="w-3 h-3" /> 7 PM CURFEW
                                                        </Badge>
                                                    ) : curfew.isPastExpectedExit ? (
                                                        <Badge className="bg-amber-600 text-white font-black text-[10px] gap-1">
                                                            <Clock className="w-3 h-3" /> EXIT OVERDUE
                                                        </Badge>
                                                    ) : (
                                                        <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 font-bold text-[10px]">
                                                            ● On Camp
                                                        </Badge>
                                                    )}
                                                </td>
                                                <td className="py-3.5 px-4 text-right">
                                                    <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => setActiveVisitorBadge(v)}
                                                            className="h-8 px-2.5 text-xs rounded-lg font-semibold"
                                                            title="View & Print Visitor Pass"
                                                        >
                                                            <Printer className="w-3.5 h-3.5 mr-1" /> Pass
                                                        </Button>

                                                        {v.status === "CHECKED_IN" && (
                                                            <>
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline"
                                                                    onClick={() => openOvernightModal(v)}
                                                                    className="h-8 px-2.5 text-xs rounded-lg font-semibold border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                                                                    title="Approve or update overnight stay reason"
                                                                >
                                                                    <Moon className="w-3.5 h-3.5 mr-1" />
                                                                    {v.overnightApproved ? "Edit Sleep" : "Overnight"}
                                                                </Button>
                                                                <Button
                                                                    size="sm"
                                                                    onClick={() => handleCheckOut(v.id, v.visitorName)}
                                                                    className="h-8 px-2.5 text-xs rounded-lg font-bold bg-amber-600 hover:bg-amber-700 text-white"
                                                                >
                                                                    <LogOut className="w-3.5 h-3.5 mr-1" /> Check Out
                                                                </Button>
                                                            </>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* Check In Visitor Modal (with Live Camera Face Capture & Expected Exit Time) */}
            {showCreateModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto print:hidden">
                    <div className="bg-white rounded-3xl max-w-2xl w-full p-6 space-y-5 shadow-2xl border border-gray-100 my-8 max-h-[92vh] overflow-y-auto">
                        <div className="flex items-center justify-between border-b pb-3">
                            <div className="flex items-center gap-2">
                                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                                    <UserCheck className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-gray-900 text-base">Check In Camp Visitor</h3>
                                    <p className="text-xs text-gray-500">
                                        Capture face photo, record expected exit time, and auto-generate printable Visitor Number.
                                    </p>
                                </div>
                            </div>
                            <Button variant="ghost" size="sm" onClick={closeCreateModal} className="rounded-full h-8 w-8 p-0">
                                <X className="w-4 h-4" />
                            </Button>
                        </div>

                        <form onSubmit={handleCreateVisitor} className="space-y-4">
                            {/* Face Capture Panel */}
                            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                                <div className="flex items-center justify-between flex-wrap gap-2">
                                    <div>
                                        <Label className="text-xs font-black text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                                            <Camera className="w-4 h-4 text-emerald-700" />
                                            Visitor Face Capture (Identity Verification)
                                        </Label>
                                        <p className="text-[11px] text-emerald-800/80">
                                            Snap a live photo with the camera or upload one so identity is unmistakable on the printed pass.
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {!cameraActive && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                onClick={() => startCamera(facingMode)}
                                                className="h-8 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold gap-1.5"
                                            >
                                                <Camera className="w-3.5 h-3.5" />
                                                {photoUrl ? "Retake Photo" : "Open Camera"}
                                            </Button>
                                        )}
                                        <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer">
                                            <Upload className="w-3.5 h-3.5" />
                                            Upload
                                            <input type="file" accept="image/*" capture="user" onChange={handlePhotoUpload} className="hidden" />
                                        </label>
                                    </div>
                                </div>

                                {cameraError && (
                                    <p className="text-xs text-red-600 font-semibold bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                                        {cameraError}
                                    </p>
                                )}

                                {cameraActive && (
                                    <div className="flex flex-col items-center gap-3">
                                        <video
                                            ref={videoRef}
                                            autoPlay
                                            playsInline
                                            muted
                                            className="w-56 h-56 rounded-2xl object-cover border-4 border-emerald-600 bg-black shadow-md"
                                        />
                                        <div className="flex items-center gap-2">
                                            <Button
                                                type="button"
                                                size="sm"
                                                onClick={capturePhoto}
                                                className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs gap-1.5"
                                            >
                                                <Camera className="w-4 h-4" /> Capture Face
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => {
                                                    const next = facingMode === "user" ? "environment" : "user"
                                                    setFacingMode(next)
                                                    startCamera(next)
                                                }}
                                                className="rounded-xl text-xs font-bold gap-1"
                                            >
                                                <SwitchCamera className="w-3.5 h-3.5" /> Flip
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                onClick={stopCamera}
                                                className="rounded-xl text-xs text-gray-600"
                                            >
                                                Cancel
                                            </Button>
                                        </div>
                                    </div>
                                )}

                                {photoUrl && !cameraActive && (
                                    <div className="flex items-center gap-4 bg-white p-3 rounded-xl border border-emerald-200">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                            src={photoUrl}
                                            alt="Captured visitor"
                                            className="w-20 h-20 rounded-xl object-cover border-2 border-emerald-600"
                                        />
                                        <div className="space-y-1">
                                            <p className="text-xs font-bold text-emerald-800">Face Photo Ready for Pass</p>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => setPhotoUrl("")}
                                                className="h-7 rounded-lg text-[11px] text-red-600 border-red-200 gap-1"
                                            >
                                                <RotateCcw className="w-3 h-3" /> Clear Photo
                                            </Button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1 sm:col-span-2">
                                    <Label className="text-xs font-bold text-gray-700">Visitor Full Name *</Label>
                                    <Input
                                        required
                                        value={visitorName}
                                        onChange={(e) => setVisitorName(e.target.value)}
                                        placeholder="e.g. Alhaji Mustapha Bello"
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">Phone Number *</Label>
                                    <Input
                                        required
                                        value={phoneNumber}
                                        onChange={(e) => setPhoneNumber(e.target.value)}
                                        placeholder="08012345678"
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">
                                        Expected Camp Exit Time *
                                    </Label>
                                    <Input
                                        required
                                        type="datetime-local"
                                        value={expectedExitTime}
                                        onChange={(e) => setExpectedExitTime(e.target.value)}
                                        className="h-9 text-xs rounded-xl font-semibold"
                                    />
                                    <p className="text-[10px] text-amber-700 font-medium">
                                        Note: Non-exempted visitors are automatically flagged at 7:00 PM.
                                    </p>
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">Organization / Branch</Label>
                                    <Input
                                        value={organization}
                                        onChange={(e) => setOrganization(e.target.value)}
                                        placeholder="e.g. Lagos Island Branch / Press"
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">Purpose of Visit *</Label>
                                    <select
                                        value={purpose}
                                        onChange={(e) => setPurpose(e.target.value)}
                                        className="w-full h-9 rounded-xl border border-gray-300 bg-white px-3 text-xs focus:ring-2 focus:ring-emerald-500"
                                    >
                                        <option value="Visiting Delegate">Visiting Delegate / Family</option>
                                        <option value="Guest Speaker / Dignitary">Guest Speaker / Dignitary</option>
                                        <option value="Official Inspection">Official Inspection</option>
                                        <option value="Day Participation">Day Participation</option>
                                        <option value="Vendor / Supply Delivery">Vendor / Supply Delivery</option>
                                        <option value="Media / Coverage">Media / Coverage</option>
                                        <option value="Other">Other</option>
                                    </select>
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">Host Delegate Name (If any)</Label>
                                    <Input
                                        value={hostDelegateName}
                                        onChange={(e) => setHostDelegateName(e.target.value)}
                                        placeholder="e.g. Brother Kabir Ahmed"
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">Host Delegate Phone</Label>
                                    <Input
                                        value={hostDelegatePhone}
                                        onChange={(e) => setHostDelegatePhone(e.target.value)}
                                        placeholder="08098765432"
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">Visitor Number (Auto-generated)</Label>
                                    <Input
                                        value={tagNumber}
                                        onChange={(e) => setTagNumber(e.target.value)}
                                        placeholder="Leave blank for auto VIS-001"
                                        className="h-9 text-xs rounded-xl font-mono"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-bold text-gray-700">Security Notes</Label>
                                    <Input
                                        value={securityNotes}
                                        onChange={(e) => setSecurityNotes(e.target.value)}
                                        placeholder="Vehicle plate, items declared..."
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>

                                {/* Overnight Stay Exemption Toggle */}
                                <div className="sm:col-span-2 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={overnightApproved}
                                            onChange={(e) => setOvernightApproved(e.target.checked)}
                                            className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                                        />
                                        <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                                            <Moon className="w-3.5 h-3.5 text-indigo-700" />
                                            Grant Overnight Stay Exemption (Valid Reason to Sleep on Camp)
                                        </span>
                                    </label>
                                    {overnightApproved && (
                                        <Textarea
                                            value={overnightReason}
                                            onChange={(e) => setOvernightReason(e.target.value)}
                                            placeholder="State approved reason (e.g. Guest lecturer arriving late, medical/family emergency, official escort)..."
                                            rows={2}
                                            className="text-xs rounded-xl bg-white"
                                            required
                                        />
                                    )}
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-3 pt-3 border-t">
                                <Button type="button" variant="outline" onClick={closeCreateModal} className="rounded-xl text-xs h-9 font-semibold">
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold h-9 gap-1.5"
                                >
                                    <Printer className="w-3.5 h-3.5" />
                                    {isSubmitting ? "Generating Pass..." : "Check In & Generate Printable Pass"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Overnight Exemption Modal */}
            {overnightModalVisitor && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 print:hidden">
                    <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-gray-100">
                        <div className="flex items-center justify-between border-b pb-3">
                            <div className="flex items-center gap-2">
                                <div className="p-2 bg-indigo-100 text-indigo-700 rounded-xl">
                                    <Moon className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-gray-900 text-base">Overnight Stay Clearance</h3>
                                    <p className="text-xs text-gray-500">
                                        {overnightModalVisitor.visitorName} ({overnightModalVisitor.tagNumber})
                                    </p>
                                </div>
                            </div>
                            <Button variant="ghost" size="sm" onClick={() => setOvernightModalVisitor(null)} className="rounded-full h-8 w-8 p-0">
                                <X className="w-4 h-4" />
                            </Button>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-xs font-bold text-gray-700">Valid Reason for Sleeping on Camp *</Label>
                            <Textarea
                                value={overnightModalReason}
                                onChange={(e) => setOvernightModalReason(e.target.value)}
                                placeholder="e.g. Guest speaker scheduled for morning session / approved by Camp Commandant..."
                                rows={3}
                                className="text-xs rounded-xl"
                            />
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t">
                            {overnightModalVisitor.overnightApproved ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={isUpdatingOvernight}
                                    onClick={() => handleSaveOvernightExemption(false)}
                                    className="rounded-xl text-xs font-bold text-red-600 border-red-200 hover:bg-red-50"
                                >
                                    Revoke Clearance
                                </Button>
                            ) : (
                                <div />
                            )}
                            <div className="flex items-center gap-2">
                                <Button variant="outline" onClick={() => setOvernightModalVisitor(null)} className="rounded-xl text-xs">
                                    Cancel
                                </Button>
                                <Button
                                    disabled={isUpdatingOvernight}
                                    onClick={() => handleSaveOvernightExemption(true)}
                                    className="bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-bold"
                                >
                                    {isUpdatingOvernight ? "Saving..." : "Approve Overnight Stay"}
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Printable Visitor Pass Modal */}
            {activeVisitorBadge && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 print:static print:bg-white print:p-0">
                    <div className="bg-white rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl border-2 border-emerald-700 text-center print:shadow-none print:rounded-xl print:max-w-md print:mx-auto">
                        <div className="border-b pb-3">
                            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-700">The Muslim Congress</p>
                            <h3 className="font-black text-gray-900 text-xl tracking-tight">OFFICIAL VISITOR PASS</h3>
                            <p className="text-[11px] text-gray-500">Camp Security Gate Clearance</p>
                        </div>

                        <div className="p-4 bg-gray-50 rounded-2xl border border-gray-200 space-y-2.5">
                            {activeVisitorBadge.photoUrl && (
                                <div className="flex justify-center">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={activeVisitorBadge.photoUrl}
                                        alt={activeVisitorBadge.visitorName}
                                        className="w-28 h-28 rounded-2xl object-cover border-4 border-emerald-600 shadow-sm"
                                    />
                                </div>
                            )}

                            <div className="inline-block px-4 py-1 rounded-xl bg-emerald-700 text-white text-2xl font-black font-mono tracking-wider">
                                {activeVisitorBadge.tagNumber}
                            </div>

                            <div className="font-black text-gray-900 text-lg leading-tight">
                                {activeVisitorBadge.visitorName}
                            </div>
                            <div className="text-xs font-medium text-gray-600">
                                {activeVisitorBadge.phoneNumber} • {activeVisitorBadge.organization || "Day Guest"}
                            </div>

                            <div className="text-left text-xs bg-white rounded-xl border border-gray-200 p-3 space-y-1">
                                <p>
                                    <span className="text-gray-500 font-semibold">Purpose:</span>{" "}
                                    <span className="font-bold text-gray-900">{activeVisitorBadge.purpose}</span>
                                </p>
                                {activeVisitorBadge.hostDelegateName && (
                                    <p>
                                        <span className="text-gray-500 font-semibold">Host Delegate:</span>{" "}
                                        <span className="font-bold text-gray-900">{activeVisitorBadge.hostDelegateName}</span>
                                    </p>
                                )}
                                <p>
                                    <span className="text-gray-500 font-semibold">Checked In:</span>{" "}
                                    <span className="font-bold text-gray-900">
                                        {new Date(activeVisitorBadge.checkInTime).toLocaleString()}
                                    </span>
                                </p>
                                <p>
                                    <span className="text-gray-500 font-semibold">Expected Exit:</span>{" "}
                                    <span className="font-bold text-amber-800">
                                        {activeVisitorBadge.expectedExitTime
                                            ? new Date(activeVisitorBadge.expectedExitTime).toLocaleString()
                                            : "Before 7:00 PM Today"}
                                    </span>
                                </p>
                                {activeVisitorBadge.overnightApproved && (
                                    <p className="text-indigo-800 font-bold pt-1 border-t border-gray-100">
                                        ✓ Overnight Cleared: {activeVisitorBadge.overnightReason}
                                    </p>
                                )}
                            </div>

                            <p className="text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-1.5">
                                CURFEW NOTICE: All day visitors must exit the camp by 7:00 PM unless granted official overnight clearance.
                            </p>
                        </div>

                        <div className="flex items-center justify-center gap-2 pt-1 print:hidden">
                            <Button
                                onClick={() => window.print()}
                                className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl gap-1.5"
                            >
                                <Printer className="w-3.5 h-3.5" /> Print Visitor Pass
                            </Button>
                            <Button
                                variant="outline"
                                onClick={() => setActiveVisitorBadge(null)}
                                className="font-semibold text-xs rounded-xl"
                            >
                                Close
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </DashboardLayout>
    )
}
