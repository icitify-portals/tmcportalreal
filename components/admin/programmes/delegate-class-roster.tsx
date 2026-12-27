"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import {
    CheckSquare,
    Loader2,
    MapPin,
    RefreshCw,
    Search,
    Sparkles,
    Users,
} from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
    assignDelegateToClass,
    autoAssignDelegatesByProfession,
    bulkAssignDelegatesToClass,
    getDelegateClassRoster,
} from "@/lib/actions/programme-assessments"

interface DelegateClassRosterProps {
    programmeId: string
}

export function DelegateClassRoster({ programmeId }: DelegateClassRosterProps) {
    const [loading, setLoading] = useState(true)
    const [busy, setBusy] = useState<string | null>(null)
    const [zoneFilter, setZoneFilter] = useState<string>("")
    const [classFilter, setClassFilter] = useState<string>("")
    const [search, setSearch] = useState("")
    const [debouncedSearch, setDebouncedSearch] = useState("")
    const [page, setPage] = useState(1)

    const [includeEldersByAge, setIncludeEldersByAge] = useState(true)
    const [overwriteExisting, setOverwriteExisting] = useState(false)

    const [selectedIds, setSelectedIds] = useState<string[]>([])
    const [bulkTargetClassId, setBulkTargetClassId] = useState<string>("")

    const [data, setData] = useState<any>(null)

    useEffect(() => {
        const t = setTimeout(() => {
            setDebouncedSearch(search)
            setPage(1)
        }, 300)
        return () => clearTimeout(t)
    }, [search])

    const loadRoster = useCallback(async () => {
        setLoading(true)
        const res = await getDelegateClassRoster(programmeId, {
            campZoneId: zoneFilter || null,
            campClassId: classFilter || null,
            search: debouncedSearch,
            page,
            pageSize: 50,
        })
        if (res.success) {
            setData(res)
            setSelectedIds([])
        } else {
            toast.error(res.error || "Failed to load delegate class roster")
        }
        setLoading(false)
    }, [programmeId, zoneFilter, classFilter, debouncedSearch, page])

    useEffect(() => {
        loadRoster()
    }, [loadRoster])

    async function handleSingleAssign(registrationId: string, newClassId: string) {
        setBusy(`row-${registrationId}`)
        const res = await assignDelegateToClass(registrationId, newClassId || null)
        setBusy(null)
        if (res.success) {
            toast.success("Delegate class updated!")
            loadRoster()
        } else {
            toast.error(res.error || "Failed to update class")
        }
    }

    async function handleBulkAssign() {
        if (selectedIds.length === 0) {
            toast.error("Select at least one delegate first.")
            return
        }
        setBusy("bulk")
        const res = await bulkAssignDelegatesToClass(
            programmeId,
            selectedIds,
            bulkTargetClassId === "__UNASSIGN__" ? null : bulkTargetClassId || null
        )
        setBusy(null)
        if (res.success) {
            toast.success(`Updated class for ${res.updatedCount} delegate(s)!`)
            loadRoster()
        } else {
            toast.error(res.error || "Bulk assignment failed")
        }
    }

    async function handleAutoAssign() {
        const scopeLabel = zoneFilter
            ? zoneFilter === "UNASSIGNED"
                ? "Unassigned Zone delegates"
                : data?.zones?.find((z: any) => z.id === zoneFilter)?.name || "selected zone"
            : "ALL Camp Zones"

        if (
            overwriteExisting &&
            !window.confirm(`This will overwrite existing class assignments for ${scopeLabel}. Continue?`)
        ) {
            return
        }

        setBusy("auto")
        const res = await autoAssignDelegatesByProfession(programmeId, {
            campZoneId: zoneFilter || null,
            includeEldersByAge,
            overwriteExisting,
        })
        setBusy(null)
        if (res.success) {
            toast.success(
                `Auto-assigned ${res.assignedCount} delegate(s) by profession! (${res.unmatchedNoProfession} left unassigned without a recorded profession)`
            )
            loadRoster()
        } else {
            toast.error(res.error || "Auto-assignment failed")
        }
    }

    const delegates: any[] = data?.delegates || []
    const zones: any[] = data?.zones || []
    const classes: any[] = data?.classes || []
    const allVisibleSelected = delegates.length > 0 && delegates.every((d) => selectedIds.includes(d.id))

    const toggleSelectAllVisible = () => {
        if (allVisibleSelected) {
            setSelectedIds([])
        } else {
            setSelectedIds(delegates.map((d) => d.id))
        }
    }

    const toggleOne = (id: string) => {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
    }

    return (
        <div className="space-y-4">
            {/* Per-Zone Assignment Progress Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <button
                    type="button"
                    onClick={() => {
                        setZoneFilter("")
                        setPage(1)
                    }}
                    className={`p-3 rounded-xl border text-left transition ${
                        zoneFilter === ""
                            ? "bg-emerald-700 text-white border-emerald-800 shadow-xs"
                            : "bg-white hover:border-emerald-300"
                    }`}
                >
                    <p className="text-[10px] font-bold uppercase opacity-80">All Zones</p>
                    <p className="text-lg font-black">
                        {data?.totalAssigned ?? 0} / {data?.totalAll ?? 0}
                    </p>
                    <p className="text-[10px] opacity-80">{data?.totalUnassigned ?? 0} unassigned</p>
                </button>

                {zones.map((z) => {
                    const active = zoneFilter === z.id
                    return (
                        <button
                            key={z.id}
                            type="button"
                            onClick={() => {
                                setZoneFilter(z.id)
                                setPage(1)
                            }}
                            className={`p-3 rounded-xl border text-left transition ${
                                active
                                    ? "bg-emerald-700 text-white border-emerald-800 shadow-xs"
                                    : "bg-white hover:border-emerald-300"
                            }`}
                        >
                            <p className="text-[10px] font-bold uppercase flex items-center gap-1 opacity-80">
                                <MapPin className="w-3 h-3" /> {z.code}
                            </p>
                            <p className="text-lg font-black">
                                {z.assigned} / {z.total}
                            </p>
                            <p className="text-[10px] truncate opacity-80">{z.name}</p>
                        </button>
                    )
                })}

                {(data?.unassignedZoneStats?.total || 0) > 0 && (
                    <button
                        type="button"
                        onClick={() => {
                            setZoneFilter("UNASSIGNED")
                            setPage(1)
                        }}
                        className={`p-3 rounded-xl border text-left transition ${
                            zoneFilter === "UNASSIGNED"
                                ? "bg-amber-600 text-white border-amber-700"
                                : "bg-amber-50/60 border-amber-200 hover:border-amber-400"
                        }`}
                    >
                        <p className="text-[10px] font-bold uppercase opacity-80">No Zone</p>
                        <p className="text-lg font-black">
                            {data.unassignedZoneStats.assigned} / {data.unassignedZoneStats.total}
                        </p>
                        <p className="text-[10px] opacity-80">Unassigned Zone</p>
                    </button>
                )}
            </div>

            {/* Auto-Assign by Profession Control Panel */}
            <Card className="border-indigo-200 bg-indigo-50/40">
                <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 max-w-2xl">
                        <h3 className="text-sm font-extrabold text-indigo-950 flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-indigo-600" />
                            Auto-Assign Delegates by Portal Profession
                        </h3>
                        <p className="text-xs text-indigo-900/80">
                            Maps Civil Servants, IT, Engineering, Education, Healthcare &amp; Legal to <strong>Professional</strong>;
                            Private Sector, Students &amp; Unemployed to <strong>Mini-Professional</strong>; Self-Employed, Artisans &amp; Farmers to{" "}
                            <strong>Artisan</strong>; and optionally Age 60+ to <strong>Elders</strong>. Admins can override any delegate below.
                        </p>
                        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-indigo-950">
                            <label className="flex items-center gap-1.5 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={includeEldersByAge}
                                    onChange={(e) => setIncludeEldersByAge(e.target.checked)}
                                />
                                <span>Assign Age 60+ to Elders</span>
                            </label>
                            <label className="flex items-center gap-1.5 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={overwriteExisting}
                                    onChange={(e) => setOverwriteExisting(e.target.checked)}
                                />
                                <span>Overwrite existing class assignments</span>
                            </label>
                        </div>
                    </div>

                    <Button
                        type="button"
                        disabled={busy === "auto"}
                        onClick={handleAutoAssign}
                        className="bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs shrink-0"
                    >
                        {busy === "auto" ? (
                            <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                        ) : (
                            <Sparkles className="w-4 h-4 mr-1.5" />
                        )}
                        Auto-Assign {zoneFilter ? (zoneFilter === "UNASSIGNED" ? "No-Zone" : zones.find((z) => z.id === zoneFilter)?.code || "Zone") : "All Zones"}
                    </Button>
                </CardContent>
            </Card>

            {/* Filter & Bulk Re-Assign Bar */}
            <Card>
                <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <CardTitle className="text-base flex items-center gap-2">
                                <Users className="w-4 h-4 text-emerald-700" />
                                Delegate Class Assignment Roster ({data?.total ?? 0} matching)
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Filter by camp zone or class, search by name/profession, and edit any delegate&apos;s class individually or in bulk.
                            </CardDescription>
                        </div>
                        <Button variant="ghost" size="sm" onClick={loadRoster} disabled={loading} className="text-xs">
                            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? "animate-spin" : ""}`} /> Refresh
                        </Button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                        <div className="relative">
                            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <Input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search name, email, phone, profession..."
                                className="pl-9 h-9 text-xs"
                            />
                        </div>

                        <select
                            value={classFilter}
                            onChange={(e) => {
                                setClassFilter(e.target.value)
                                setPage(1)
                            }}
                            className="h-9 border rounded-md px-2.5 text-xs bg-white"
                        >
                            <option value="">All Classes ({data?.totalAll ?? 0})</option>
                            <option value="UNASSIGNED">Unassigned Only ({data?.unassignedClassCount ?? 0})</option>
                            {classes.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name} ({c.assignedCount})
                                </option>
                            ))}
                        </select>

                        <div className="flex items-center gap-1.5">
                            <select
                                value={bulkTargetClassId}
                                onChange={(e) => setBulkTargetClassId(e.target.value)}
                                className="flex-1 h-9 border rounded-md px-2 text-xs bg-white"
                                disabled={selectedIds.length === 0}
                            >
                                <option value="">Move {selectedIds.length} selected to...</option>
                                {classes.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name} ({c.code})
                                    </option>
                                ))}
                                <option value="__UNASSIGN__">Unassigned (Clear Class)</option>
                            </select>
                            <Button
                                type="button"
                                size="sm"
                                disabled={selectedIds.length === 0 || !bulkTargetClassId || busy === "bulk"}
                                onClick={handleBulkAssign}
                                className="h-9 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shrink-0"
                            >
                                <CheckSquare className="w-3.5 h-3.5 mr-1" /> Apply
                            </Button>
                        </div>
                    </div>
                </CardHeader>

                <CardContent className="p-0">
                    {loading ? (
                        <div className="py-12 text-center text-xs text-gray-500 flex items-center justify-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin text-emerald-700" /> Loading delegates...
                        </div>
                    ) : delegates.length === 0 ? (
                        <div className="py-12 text-center text-xs text-gray-500">
                            No delegates match your current zone, class, or search filters.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                                <thead>
                                    <tr className="border-y bg-gray-50 text-gray-600">
                                        <th className="p-2.5 w-8 text-center">
                                            <input
                                                type="checkbox"
                                                checked={allVisibleSelected}
                                                onChange={toggleSelectAllVisible}
                                                aria-label="Select all visible delegates"
                                            />
                                        </th>
                                        <th className="p-2.5 text-left font-bold">Delegate</th>
                                        <th className="p-2.5 text-left font-bold">Zone</th>
                                        <th className="p-2.5 text-left font-bold">Portal Profession</th>
                                        <th className="p-2.5 text-left font-bold">Assigned Class (Edit)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {delegates.map((d) => (
                                        <tr key={d.id} className="border-b hover:bg-gray-50/70">
                                            <td className="p-2.5 text-center">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedIds.includes(d.id)}
                                                    onChange={() => toggleOne(d.id)}
                                                    aria-label={`Select ${d.name}`}
                                                />
                                            </td>
                                            <td className="p-2.5">
                                                <div className="font-bold text-gray-900">{d.name}</div>
                                                <div className="text-[11px] text-gray-500">
                                                    {d.email} {d.phone ? `• ${d.phone}` : ""}
                                                </div>
                                            </td>
                                            <td className="p-2.5">
                                                {d.campZoneCode ? (
                                                    <Badge className="bg-emerald-800 text-white text-[10px]">
                                                        {d.campZoneCode}
                                                    </Badge>
                                                ) : (
                                                    <span className="text-gray-400">Unassigned</span>
                                                )}
                                            </td>
                                            <td className="p-2.5 text-gray-700">
                                                {d.occupation || <span className="text-gray-400 italic">Not specified</span>}
                                            </td>
                                            <td className="p-2.5">
                                                <select
                                                    value={d.campClassId || ""}
                                                    disabled={busy === `row-${d.id}`}
                                                    onChange={(e) => handleSingleAssign(d.id, e.target.value)}
                                                    className={`h-8 border rounded-md px-2 text-xs font-semibold ${
                                                        d.campClassId
                                                            ? "bg-emerald-50/60 border-emerald-300 text-emerald-900"
                                                            : "bg-amber-50/60 border-amber-300 text-amber-900"
                                                    }`}
                                                >
                                                    <option value="">-- Unassigned --</option>
                                                    {classes.map((c) => (
                                                        <option key={c.id} value={c.id}>
                                                            {c.name} ({c.code})
                                                        </option>
                                                    ))}
                                                </select>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {/* Pagination */}
                    {(data?.totalPages || 1) > 1 && (
                        <div className="flex items-center justify-between px-4 py-3 border-t text-xs text-gray-600">
                            <span>
                                Page <strong>{data.page}</strong> of <strong>{data.totalPages}</strong> ({data.total} delegates)
                            </span>
                            <div className="flex items-center gap-1.5">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs"
                                    disabled={page <= 1}
                                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                                >
                                    Previous
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs"
                                    disabled={page >= data.totalPages}
                                    onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                                >
                                    Next
                                </Button>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
