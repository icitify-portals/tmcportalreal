"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import Link from "next/link"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
    ArrowLeft,
    MapPin,
    Phone,
    Plus,
    Trash2,
    Users,
    UserPlus,
    RefreshCw,
    Copy,
    Share2,
    Radio,
    CheckCircle2,
    Edit,
    Shield,
    Loader2,
} from "lucide-react"
import { toast } from "sonner"
import {
    getCampZoneStats,
    getCampZoneOfficers,
    createOrUpdateCampZone,
    deleteCampZone,
    assignCampZoneOfficer,
    removeCampZoneOfficer,
    autoAssignDelegatesToZones,
    type CampZone,
} from "@/lib/actions/programme-camp-zones"

const OFFICER_ROLES = [
    { value: "ZONE_COORDINATOR", label: "Zone Coordinator (Full Zone Ops)" },
    { value: "WELFARE", label: "Welfare / Meals Officer" },
    { value: "SECURITY", label: "Security / Gate Pass & Visitors" },
    { value: "BUSINESS", label: "Business / Vendors Officer" },
    { value: "SUPERVISORY", label: "Supervisory / KPI Committee" },
    { value: "MEDIA", label: "Media / Broadcasts & Virtual" },
    { value: "CHECKIN", label: "Check-In / Registration Officer" },
    { value: "MEDICAL", label: "Medical / Clinic & Pharmacy Officer" },
    { value: "EXAMINER", label: "Academic / Examiner & Grader" },
]

export default function AdminProgrammeCampZonesPage() {
    const params = useParams()
    const id = params.id as string

    const [loading, setLoading] = useState(true)
    const [zones, setZones] = useState<CampZone[]>([])
    const [statsByZone, setStatsByZone] = useState<Record<string, { total: number; paid: number; attended: number; pending: number }>>({})
    const [unassigned, setUnassigned] = useState(0)
    const [totalRegs, setTotalRegs] = useState(0)
    const [officers, setOfficers] = useState<any[]>([])

    // Zone form state
    const [showZoneForm, setShowZoneForm] = useState(false)
    const [editingZoneId, setEditingZoneId] = useState<string | null>(null)
    const [code, setCode] = useState("")
    const [name, setName] = useState("")
    const [venueName, setVenueName] = useState("")
    const [address, setAddress] = useState("")
    const [state, setState] = useState("")
    const [contactPhone, setContactPhone] = useState("")
    const [assignedStatesCsv, setAssignedStatesCsv] = useState("")
    const [sortOrder, setSortOrder] = useState(1)
    const [savingZone, setSavingZone] = useState(false)

    // Officer form state
    const [officerZoneId, setOfficerZoneId] = useState("")
    const [officerEmail, setOfficerEmail] = useState("")
    const [officerRole, setOfficerRole] = useState("ZONE_COORDINATOR")
    const [assigningOfficer, setAssigningOfficer] = useState(false)

    const [autoAssigning, setAutoAssigning] = useState(false)

    async function loadAll() {
        setLoading(true)
        const [statsRes, offRes] = await Promise.all([
            getCampZoneStats(id),
            getCampZoneOfficers(id),
        ])
        if (statsRes.success) {
            setZones(statsRes.zones || [])
            setStatsByZone(statsRes.statsByZone || {})
            setUnassigned(statsRes.unassigned || 0)
            setTotalRegs(statsRes.totalRegistrations || 0)
            if (!officerZoneId && statsRes.zones?.length) {
                setOfficerZoneId(statsRes.zones[0].id)
            }
        }
        if (offRes.success) {
            setOfficers(offRes.data || [])
        }
        setLoading(false)
    }

    useEffect(() => {
        if (id) loadAll()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id])

    function startEdit(z: CampZone) {
        setEditingZoneId(z.id)
        setCode(z.code)
        setName(z.name)
        setVenueName(z.venueName || "")
        setAddress(z.address || "")
        setState(z.state || "")
        setContactPhone(z.contactPhone || "")
        setAssignedStatesCsv(Array.isArray(z.assignedStates) ? z.assignedStates.join(", ") : "")
        setSortOrder(z.sortOrder || 1)
        setShowZoneForm(true)
    }

    function resetZoneForm() {
        setEditingZoneId(null)
        setCode("")
        setName("")
        setVenueName("")
        setAddress("")
        setState("")
        setContactPhone("")
        setAssignedStatesCsv("")
        setSortOrder(zones.length + 1)
        setShowZoneForm(false)
    }

    async function handleSaveZone(e: React.FormEvent) {
        e.preventDefault()
        setSavingZone(true)
        const states = assignedStatesCsv
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)

        const res = await createOrUpdateCampZone({
            id: editingZoneId || undefined,
            programmeId: id,
            code,
            name,
            venueName,
            address,
            state,
            contactPhone,
            assignedStates: states,
            sortOrder,
        })
        setSavingZone(false)
        if (res.success) {
            toast.success(editingZoneId ? "Camp zone updated" : "Camp zone created")
            resetZoneForm()
            loadAll()
        } else {
            toast.error(res.error || "Failed to save camp zone")
        }
    }

    async function handleDeleteZone(zoneId: string, zoneName: string) {
        if (!confirm(`Delete camp zone "${zoneName}"? Existing records will remain unassigned (not deleted).`)) return
        const res = await deleteCampZone(zoneId, id)
        if (res.success) {
            toast.success("Camp zone deleted")
            loadAll()
        } else {
            toast.error(res.error || "Failed to delete zone")
        }
    }

    async function handleAutoAssign(overwrite = false) {
        setAutoAssigning(true)
        const res = await autoAssignDelegatesToZones(id, overwrite)
        setAutoAssigning(false)
        if (res.success) {
            toast.success(`Assigned ${res.totalUpdated} delegate(s) to camp zones by state.`)
            loadAll()
        } else {
            toast.error(res.error || "Auto-assignment failed")
        }
    }

    async function handleAssignOfficer(e: React.FormEvent) {
        e.preventDefault()
        if (!officerZoneId || !officerEmail.trim()) {
            toast.error("Select a zone and enter officer email")
            return
        }
        setAssigningOfficer(true)
        const res = await assignCampZoneOfficer({
            programmeId: id,
            campZoneId: officerZoneId,
            emailOrQuery: officerEmail,
            role: officerRole,
        })
        setAssigningOfficer(false)
        if (res.success) {
            toast.success(`Assigned ${res.user?.name || officerEmail} as zone officer`)
            setOfficerEmail("")
            loadAll()
        } else {
            toast.error(res.error || "Failed to assign officer")
        }
    }

    async function handleRemoveOfficer(officerId: string) {
        const res = await removeCampZoneOfficer(officerId, id)
        if (res.success) {
            toast.success("Officer removed")
            loadAll()
        } else {
            toast.error(res.error || "Failed to remove officer")
        }
    }

    function copyZoneLink(zoneCode: string) {
        const origin = typeof window !== "undefined" ? window.location.origin : "https://tmcng.net"
        const url = `${origin}/programmes/${id}/schedule?zone=${zoneCode}`
        navigator.clipboard.writeText(url)
        toast.success(`Copied ${zoneCode} camp link`)
    }

    function shareZoneWhatsApp(z: CampZone) {
        const origin = typeof window !== "undefined" ? window.location.origin : "https://tmcng.net"
        const msg = `Assalamu alaykum.\n\n🏕️ *${z.name} (${z.code})*\n📍 ${z.address || z.venueName || ""}\n📞 ${z.contactPhone || ""}\n\nAccess your zone's Live Schedule, Meals, Broadcasts & Cross-Camp Feed:\n${origin}/programmes/${id}/schedule?zone=${z.code}\n\nLive Across All Camps:\n${origin}/programmes/${id}/live-camps`
        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank")
    }

    return (
        <DashboardLayout>
            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <Link href={`/dashboard/admin/programmes/${id}/registrations`}>
                            <Button variant="ghost" size="sm" className="gap-1.5">
                                <ArrowLeft className="h-4 w-4" />
                                Back
                            </Button>
                        </Link>
                        <div>
                            <h1 className="text-2xl font-bold flex items-center gap-2">
                                <MapPin className="h-6 w-6 text-emerald-700" />
                                Multi-Zone Camp Operations
                            </h1>
                            <p className="text-sm text-muted-foreground">
                                Configure camp zones, assign zonal officers, auto-route delegates by state, and share zone deep-links.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/programmes/${id}/live-camps`} target="_blank">
                            <Button variant="outline" size="sm" className="gap-1.5 border-emerald-300 text-emerald-700">
                                <Radio className="h-4 w-4 text-red-500" />
                                Live Across All Camps
                            </Button>
                        </Link>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleAutoAssign(false)}
                            disabled={autoAssigning || zones.length === 0}
                            className="gap-1.5"
                        >
                            {autoAssigning ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                            Auto-Assign Delegates ({unassigned} unassigned)
                        </Button>
                        <Button
                            size="sm"
                            className="bg-emerald-700 hover:bg-emerald-800 text-white gap-1.5"
                            onClick={() => {
                                resetZoneForm()
                                setShowZoneForm(true)
                            }}
                        >
                            <Plus className="h-4 w-4" />
                            Add Camp Zone
                        </Button>
                    </div>
                </div>

                {/* Summary stats */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Card>
                        <CardContent className="p-4">
                            <p className="text-xs text-muted-foreground">Active Camp Zones</p>
                            <p className="text-2xl font-bold text-emerald-700">{zones.length}</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="p-4">
                            <p className="text-xs text-muted-foreground">Total Registrations</p>
                            <p className="text-2xl font-bold">{totalRegs}</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="p-4">
                            <p className="text-xs text-muted-foreground">Assigned to Zones</p>
                            <p className="text-2xl font-bold text-blue-700">{totalRegs - unassigned}</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="p-4">
                            <p className="text-xs text-muted-foreground">Unassigned Delegates</p>
                            <p className="text-2xl font-bold text-amber-600">{unassigned}</p>
                        </CardContent>
                    </Card>
                </div>

                {/* Add/Edit Zone Form */}
                {showZoneForm && (
                    <Card className="border-emerald-300">
                        <CardHeader>
                            <CardTitle className="text-lg">{editingZoneId ? "Edit Camp Zone" : "Create New Camp Zone"}</CardTitle>
                            <CardDescription>Define camp site details and the states automatically routed to this zone.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleSaveZone} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <Label>Zone Code *</Label>
                                    <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. SW1, SW2, SS, NORTH" required />
                                </div>
                                <div>
                                    <Label>Zone Name *</Label>
                                    <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. South West Zone 1" required />
                                </div>
                                <div>
                                    <Label>Venue Name</Label>
                                    <Input value={venueName} onChange={(e) => setVenueName(e.target.value)} placeholder="e.g. Vanguards Academy, Odosengolu" />
                                </div>
                                <div>
                                    <Label>Host State</Label>
                                    <Input value={state} onChange={(e) => setState(e.target.value)} placeholder="e.g. Ogun" />
                                </div>
                                <div>
                                    <Label>Contact Phone</Label>
                                    <Input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="e.g. 08034978695" />
                                </div>
                                <div>
                                    <Label>Display Order</Label>
                                    <Input type="number" value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value) || 0)} />
                                </div>
                                <div className="md:col-span-2">
                                    <Label>Full Venue Address</Label>
                                    <Textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} placeholder="Full street address, town, state" />
                                </div>
                                <div className="md:col-span-2">
                                    <Label>Assigned States (comma-separated, for auto-routing delegates)</Label>
                                    <Input
                                        value={assignedStatesCsv}
                                        onChange={(e) => setAssignedStatesCsv(e.target.value)}
                                        placeholder="e.g. Lagos, Ogun"
                                    />
                                </div>
                                <div className="md:col-span-2 flex justify-end gap-2">
                                    <Button type="button" variant="outline" onClick={resetZoneForm}>Cancel</Button>
                                    <Button type="submit" disabled={savingZone} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                                        {savingZone ? "Saving..." : editingZoneId ? "Update Zone" : "Create Zone"}
                                    </Button>
                                </div>
                            </form>
                        </CardContent>
                    </Card>
                )}

                {/* Zones Grid */}
                {loading ? (
                    <div className="flex items-center justify-center py-12">
                        <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
                    </div>
                ) : zones.length === 0 ? (
                    <Card>
                        <CardContent className="p-8 text-center text-muted-foreground">
                            No camp zones configured yet. Click <strong>Add Camp Zone</strong> to enable multi-site Camp Operations.
                        </CardContent>
                    </Card>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {zones.map((z) => {
                            const st = statsByZone[z.id] || { total: 0, paid: 0, attended: 0, pending: 0 }
                            const zOfficers = officers.filter((o) => o.campZoneId === z.id)
                            return (
                                <Card key={z.id} className="border-emerald-100">
                                    <CardHeader className="pb-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <Badge className="bg-emerald-700 text-white">{z.code}</Badge>
                                                    <CardTitle className="text-lg">{z.name}</CardTitle>
                                                </div>
                                                <CardDescription className="mt-1">
                                                    {z.address || z.venueName || "Venue not set"}
                                                </CardDescription>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => startEdit(z)}>
                                                    <Edit className="h-4 w-4" />
                                                </Button>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 text-red-600" onClick={() => handleDeleteZone(z.id, z.name)}>
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="space-y-3">
                                        {z.contactPhone && (
                                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                                <Phone className="h-3.5 w-3.5 text-emerald-700" />
                                                <span>{z.contactPhone}</span>
                                            </div>
                                        )}

                                        <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 dark:bg-slate-900 rounded-lg p-2">
                                            <div>
                                                <p className="text-[11px] text-muted-foreground">Delegates</p>
                                                <p className="text-base font-bold">{st.total}</p>
                                            </div>
                                            <div>
                                                <p className="text-[11px] text-muted-foreground">Paid</p>
                                                <p className="text-base font-bold text-emerald-700">{st.paid + st.attended}</p>
                                            </div>
                                            <div>
                                                <p className="text-[11px] text-muted-foreground">Officers</p>
                                                <p className="text-base font-bold text-blue-700">{zOfficers.length}</p>
                                            </div>
                                        </div>

                                        {Array.isArray(z.assignedStates) && z.assignedStates.length > 0 && (
                                            <div className="flex flex-wrap gap-1">
                                                {z.assignedStates.slice(0, 8).map((s) => (
                                                    <Badge key={s} variant="secondary" className="text-[10px]">{s}</Badge>
                                                ))}
                                                {z.assignedStates.length > 8 && (
                                                    <Badge variant="outline" className="text-[10px]">+{z.assignedStates.length - 8} more</Badge>
                                                )}
                                            </div>
                                        )}

                                        {/* Quick Zone Operations Links */}
                                        <div className="flex flex-wrap gap-1.5 pt-2 border-t">
                                            <Link href={`/dashboard/admin/programmes/${id}/clinic?zone=${z.code}`}>
                                                <Button variant="outline" size="sm" className="h-7 text-xs text-rose-700 border-rose-200">Clinic</Button>
                                            </Link>
                                            <Link href={`/dashboard/admin/programmes/${id}/meals?zone=${z.code}`}>
                                                <Button variant="outline" size="sm" className="h-7 text-xs">Meals</Button>
                                            </Link>
                                            <Link href={`/dashboard/admin/programmes/${id}/schedule?zone=${z.code}`}>
                                                <Button variant="outline" size="sm" className="h-7 text-xs">Schedule</Button>
                                            </Link>
                                            <Link href={`/dashboard/admin/programmes/${id}/departments?zone=${z.code}`}>
                                                <Button variant="outline" size="sm" className="h-7 text-xs">KPIs</Button>
                                            </Link>
                                            <Link href={`/dashboard/admin/programmes/${id}/as-i-see-it?zone=${z.code}`}>
                                                <Button variant="outline" size="sm" className="h-7 text-xs">As I See It</Button>
                                            </Link>
                                            <Link href={`/dashboard/admin/programmes/${id}/announcements?zone=${z.code}`}>
                                                <Button variant="outline" size="sm" className="h-7 text-xs">Broadcasts</Button>
                                            </Link>
                                            <Link href={`/dashboard/admin/programmes/${id}/gate-pass?zone=${z.code}`}>
                                                <Button variant="outline" size="sm" className="h-7 text-xs">Gate Pass</Button>
                                            </Link>
                                            <Link href={`/dashboard/admin/programmes/${id}/visitors?zone=${z.code}`}>
                                                <Button variant="outline" size="sm" className="h-7 text-xs">Visitors</Button>
                                            </Link>
                                            <Link href={`/dashboard/admin/programmes/${id}/vendors?zone=${z.code}`}>
                                                <Button variant="outline" size="sm" className="h-7 text-xs">Business</Button>
                                            </Link>
                                        </div>

                                        <div className="flex items-center gap-2 pt-1">
                                            <Button variant="secondary" size="sm" className="h-7 text-xs gap-1" onClick={() => copyZoneLink(z.code)}>
                                                <Copy className="h-3 w-3" /> Copy Delegate Link
                                            </Button>
                                            <Button variant="secondary" size="sm" className="h-7 text-xs gap-1 text-emerald-700" onClick={() => shareZoneWhatsApp(z)}>
                                                <Share2 className="h-3 w-3" /> Share on WhatsApp
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            )
                        })}
                    </div>
                )}

                {/* Zonal Officers Assignment */}
                {zones.length > 0 && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg flex items-center gap-2">
                                <Shield className="h-5 w-5 text-emerald-700" />
                                Zonal Camp Officers
                            </CardTitle>
                            <CardDescription>
                                Assign coordinators and unit officers to each camp zone. Zonal officers can manage their own zone&apos;s meals, schedule, KPIs, gate passes, and broadcasts.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <form onSubmit={handleAssignOfficer} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                                <div>
                                    <Label>Camp Zone</Label>
                                    <select
                                        value={officerZoneId}
                                        onChange={(e) => setOfficerZoneId(e.target.value)}
                                        className="w-full h-9 border rounded-md px-3 text-sm bg-background"
                                    >
                                        {zones.map((z) => (
                                            <option key={z.id} value={z.id}>{z.code} — {z.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <Label>Officer Email</Label>
                                    <Input
                                        type="email"
                                        value={officerEmail}
                                        onChange={(e) => setOfficerEmail(e.target.value)}
                                        placeholder="officer@email.com"
                                        required
                                    />
                                </div>
                                <div>
                                    <Label>Role</Label>
                                    <select
                                        value={officerRole}
                                        onChange={(e) => setOfficerRole(e.target.value)}
                                        className="w-full h-9 border rounded-md px-3 text-sm bg-background"
                                    >
                                        {OFFICER_ROLES.map((r) => (
                                            <option key={r.value} value={r.value}>{r.label}</option>
                                        ))}
                                    </select>
                                </div>
                                <Button type="submit" disabled={assigningOfficer} className="bg-emerald-700 hover:bg-emerald-800 text-white gap-1.5">
                                    <UserPlus className="h-4 w-4" />
                                    {assigningOfficer ? "Assigning..." : "Assign Officer"}
                                </Button>
                            </form>

                            {officers.length > 0 && (
                                <div className="divide-y border rounded-lg">
                                    {officers.map((o) => (
                                        <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                                            <div className="flex items-center gap-2">
                                                <Badge variant="outline" className="font-bold">{o.zoneCode}</Badge>
                                                <span className="font-medium">{o.userName}</span>
                                                <span className="text-xs text-muted-foreground">({o.userEmail})</span>
                                                <Badge variant="secondary" className="text-[11px]">{o.role}</Badge>
                                            </div>
                                            <Button variant="ghost" size="sm" className="text-red-600 h-7" onClick={() => handleRemoveOfficer(o.id)}>
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                )}
            </div>
        </DashboardLayout>
    )
}
