"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { MapPin, Globe, Radio, Eye, Settings2, CheckCircle2 } from "lucide-react"
import { getProgrammeCampZones, type CampZone } from "@/lib/actions/programme-camp-zones"

interface CampZoneSwitcherProps {
    programmeId: string
    mode: "admin" | "delegate"
    initialZones?: CampZone[]
    homeZoneId?: string | null
    selectedZoneId?: string | null
    onZoneChange?: (zoneId: string | null, zone: CampZone | null) => void
    allowAll?: boolean
    showLiveCampsLink?: boolean
    className?: string
}

export function CampZoneSwitcher({
    programmeId,
    mode,
    initialZones,
    homeZoneId = null,
    selectedZoneId,
    onZoneChange,
    allowAll = true,
    showLiveCampsLink = true,
    className = "",
}: CampZoneSwitcherProps) {
    const router = useRouter()
    const pathname = usePathname()
    const searchParams = useSearchParams()

    const [zones, setZones] = useState<CampZone[]>(initialZones || [])
    const [loaded, setLoaded] = useState(Boolean(initialZones))
    const [internalZoneId, setInternalZoneId] = useState<string | null>(selectedZoneId ?? null)

    useEffect(() => {
        if (initialZones) {
            setZones(initialZones)
            setLoaded(true)
            return
        }
        let cancelled = false
        getProgrammeCampZones(programmeId).then((res) => {
            if (!cancelled && res.success) {
                setZones(res.data || [])
                setLoaded(true)
            }
        })
        return () => {
            cancelled = true
        }
    }, [programmeId, initialZones])

    // Sync from URL ?zone= param or homeZoneId/localStorage
    useEffect(() => {
        if (!loaded || zones.length === 0) return

        const urlZone = searchParams?.get("zone")
        let resolved: CampZone | null = null

        if (urlZone) {
            if (urlZone.toLowerCase() === "all" || urlZone.toLowerCase() === "national") {
                resolved = null
            } else {
                resolved = zones.find(
                    (z) => z.id === urlZone || z.code.toLowerCase() === urlZone.toLowerCase()
                ) || null
            }
        } else if (selectedZoneId !== undefined) {
            resolved = zones.find((z) => z.id === selectedZoneId) || null
        } else if (mode === "delegate") {
            const stored = typeof window !== "undefined" ? window.localStorage.getItem(`tmc_camp_zone_${programmeId}`) : null
            const preferredId = homeZoneId || stored
            resolved = zones.find((z) => z.id === preferredId || z.code === preferredId) || zones[0] || null
        }

        const nextId = resolved ? resolved.id : null
        setInternalZoneId(nextId)
        onZoneChange?.(nextId, resolved)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loaded, zones.length, searchParams?.get("zone"), homeZoneId])

    if (!loaded || zones.length === 0) return null

    const activeZoneId = selectedZoneId !== undefined ? selectedZoneId : internalZoneId
    const activeZone = zones.find((z) => z.id === activeZoneId) || null
    const homeZone = homeZoneId ? zones.find((z) => z.id === homeZoneId) || null : null
    const isExploringOtherZone = mode === "delegate" && Boolean(homeZone && activeZone && homeZone.id !== activeZone.id)

    function selectZone(zone: CampZone | null) {
        const nextId = zone ? zone.id : null
        setInternalZoneId(nextId)
        if (typeof window !== "undefined" && mode === "delegate" && zone) {
            window.localStorage.setItem(`tmc_camp_zone_${programmeId}`, zone.id)
        }
        onZoneChange?.(nextId, zone)

        const params = new URLSearchParams(searchParams?.toString() || "")
        if (zone) {
            params.set("zone", zone.code)
        } else {
            params.set("zone", "all")
        }
        router.replace(`${pathname}?${params.toString()}`, { scroll: false })
    }

    return (
        <div className={`space-y-2 ${className}`}>
            <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/60 rounded-xl p-3 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 uppercase tracking-wide">
                        <MapPin className="h-3.5 w-3.5" />
                        <span>{mode === "admin" ? "Camp Zone Scope" : "Camp Site Switcher"}</span>
                        {activeZone && (
                            <Badge variant="outline" className="text-[11px] bg-emerald-50 text-emerald-700 border-emerald-200">
                                {activeZone.venueName || activeZone.state || activeZone.name}
                            </Badge>
                        )}
                    </div>
                    <div className="flex items-center gap-2">
                        {mode === "delegate" && showLiveCampsLink && (
                            <Link href={`/programmes/${programmeId}/live-camps`}>
                                <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50">
                                    <Radio className="h-3.5 w-3.5 text-red-500 animate-pulse" />
                                    Live Across All Camps
                                </Button>
                            </Link>
                        )}
                        {mode === "admin" && (
                            <Link href={`/dashboard/admin/programmes/${programmeId}/zones`}>
                                <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5">
                                    <Settings2 className="h-3.5 w-3.5" />
                                    Manage Zones
                                </Button>
                            </Link>
                        )}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    {allowAll && mode === "admin" && (
                        <Button
                            type="button"
                            size="sm"
                            variant={activeZoneId === null ? "default" : "outline"}
                            className={`h-8 text-xs gap-1.5 ${activeZoneId === null ? "bg-emerald-700 hover:bg-emerald-800 text-white" : ""}`}
                            onClick={() => selectZone(null)}
                        >
                            <Globe className="h-3.5 w-3.5" />
                            All Zones (National)
                        </Button>
                    )}

                    {zones.map((z) => {
                        const isActive = activeZoneId === z.id
                        const isHome = homeZoneId === z.id
                        return (
                            <Button
                                key={z.id}
                                type="button"
                                size="sm"
                                variant={isActive ? "default" : "outline"}
                                className={`h-8 text-xs gap-1.5 ${
                                    isActive
                                        ? "bg-emerald-700 hover:bg-emerald-800 text-white"
                                        : "hover:border-emerald-400"
                                }`}
                                onClick={() => selectZone(z)}
                            >
                                <span className="font-bold">{z.code}</span>
                                <span className="hidden sm:inline">· {z.name}</span>
                                {isHome && mode === "delegate" && (
                                    <span className={`ml-0.5 text-[10px] px-1.5 py-0.5 rounded-full flex items-center gap-0.5 ${isActive ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-800"}`}>
                                        <CheckCircle2 className="h-2.5 w-2.5" />
                                        My Camp
                                    </span>
                                )}
                            </Button>
                        )
                    })}
                </div>
            </div>

            {isExploringOtherZone && homeZone && activeZone && (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                    <div className="flex items-center gap-2">
                        <Eye className="h-4 w-4 text-amber-600 shrink-0" />
                        <span>
                            Viewing <strong>{activeZone.name}</strong> ({activeZone.state || activeZone.venueName}) in read-only mode.
                            Switch back to your home camp (<strong>{homeZone.name}</strong>) to submit ratings or requests.
                        </span>
                    </div>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs border-amber-400 bg-white text-amber-900 hover:bg-amber-100"
                        onClick={() => selectZone(homeZone)}
                    >
                        Back to {homeZone.code}
                    </Button>
                </div>
            )}
        </div>
    )
}
