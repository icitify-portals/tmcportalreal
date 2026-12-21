"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import Image from "next/image"
import Link from "next/link"
import { getAttendanceTokenAction } from "@/lib/actions/programmes"
import { Button } from "@/components/ui/button"
import {
    Loader2,
    RefreshCcw,
    Users,
    Clock,
    ShieldCheck,
    ArrowLeft,
    Maximize2,
    Minimize2,
    AlertCircle,
    Copy,
    Check,
    CalendarClock,
} from "lucide-react"

interface AttendanceKioskProps {
    programmeId: string
    programmeTitle: string
    startDate?: string
    endDate?: string
    attendanceWindow?: number
}

function buildQrUrl(data: string, useFallback: boolean) {
    if (useFallback) {
        return `https://quickchart.io/qr?size=400&margin=2&text=${encodeURIComponent(data)}`
    }
    return `https://api.qrserver.com/v1/create-qr-code/?size=400x400&margin=10&data=${encodeURIComponent(data)}`
}

export function AttendanceKiosk({
    programmeId,
    programmeTitle,
    startDate,
    endDate,
    attendanceWindow = 3,
}: AttendanceKioskProps) {
    const [attendanceUrl, setAttendanceUrl] = useState<string | null>(null)
    const [useFallbackQr, setUseFallbackQr] = useState(false)
    const [qrImgError, setQrImgError] = useState(false)
    const [timeLeft, setTimeLeft] = useState(60)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [isFullscreen, setIsFullscreen] = useState(false)
    const [copied, setCopied] = useState(false)
    const fetchingRef = useRef(false)

    const fetchToken = useCallback(async () => {
        if (fetchingRef.current) return
        fetchingRef.current = true
        setLoading(true)
        setError(null)
        setQrImgError(false)
        setUseFallbackQr(false)

        try {
            const result = await getAttendanceTokenAction(programmeId)
            if (result.success && result.url) {
                setAttendanceUrl(result.url)
                setTimeLeft(60)
            } else {
                setError(result.error || "Unable to generate attendance QR code. Please ensure you are signed in.")
            }
        } catch (err: any) {
            setError(err?.message || "Network error while refreshing QR code.")
        } finally {
            setLoading(false)
            fetchingRef.current = false
        }
    }, [programmeId])

    useEffect(() => {
        fetchToken()
        const interval = setInterval(() => {
            setTimeLeft((prev) => {
                if (prev <= 1) {
                    fetchToken()
                    return 60
                }
                return prev - 1
            })
        }, 1000)
        return () => clearInterval(interval)
    }, [fetchToken])

    useEffect(() => {
        const handleFsChange = () => {
            setIsFullscreen(!!document.fullscreenElement)
        }
        document.addEventListener("fullscreenchange", handleFsChange)
        return () => document.removeEventListener("fullscreenchange", handleFsChange)
    }, [])

    const toggleFullscreen = async () => {
        try {
            if (!document.fullscreenElement) {
                await document.documentElement.requestFullscreen()
            } else {
                await document.exitFullscreen()
            }
        } catch {
            // Ignore on unsupported mobile browsers (e.g. iOS Safari)
        }
    }

    const handleCopyUrl = async () => {
        if (!attendanceUrl) return
        try {
            await navigator.clipboard.writeText(attendanceUrl)
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
        } catch {
            // Clipboard may be unavailable on non-HTTPS contexts
        }
    }

    // Determine attendance window status
    let windowNotice: { tone: "amber" | "green" | "gray"; text: string } | null = null
    if (startDate) {
        const now = new Date()
        const start = new Date(startDate)
        const allowedStart = new Date(start.getTime() - attendanceWindow * 60 * 60 * 1000)
        const end = endDate ? new Date(endDate) : new Date(start.getTime() + 24 * 60 * 60 * 1000)

        if (now < allowedStart) {
            windowNotice = {
                tone: "amber",
                text: `Self check-in opens ${start.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} (${attendanceWindow}h before start)`,
            }
        } else if (now > end) {
            windowNotice = {
                tone: "gray",
                text: "Attendance window for this programme has concluded.",
            }
        } else {
            windowNotice = {
                tone: "green",
                text: "Attendance Window Live — Delegates can scan now",
            }
        }
    }

    const qrImageSrc = attendanceUrl ? buildQrUrl(attendanceUrl, useFallbackQr) : null

    return (
        <div className="w-full max-w-2xl mx-auto flex flex-col items-center justify-center space-y-5 sm:space-y-7 text-center py-2">
            {/* Top Controls Bar */}
            <div className="w-full flex items-center justify-between gap-2">
                <Button variant="outline" size="sm" asChild className="bg-white">
                    <Link href={`/dashboard/admin/programmes/${programmeId}/registrations`}>
                        <ArrowLeft className="w-4 h-4 mr-1.5" />
                        <span className="hidden sm:inline">Back to Registrations</span>
                        <span className="sm:hidden">Back</span>
                    </Link>
                </Button>

                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={fetchToken}
                        disabled={loading}
                        className="bg-white"
                        title="Refresh QR Code"
                    >
                        <RefreshCcw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                        <span className="hidden sm:inline ml-1.5">Refresh</span>
                    </Button>
                    {attendanceUrl && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleCopyUrl}
                            className="bg-white"
                            title="Copy Attendance Link"
                        >
                            {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                            <span className="hidden sm:inline ml-1.5">{copied ? "Copied" : "Copy Link"}</span>
                        </Button>
                    )}
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={toggleFullscreen}
                        className="bg-white hidden sm:inline-flex"
                        title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
                    >
                        {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                    </Button>
                </div>
            </div>

            {/* Title */}
            <div className="space-y-1.5 px-2">
                <h1 className="text-2xl sm:text-4xl md:text-5xl font-black text-gray-900 tracking-tight leading-tight">
                    {programmeTitle}
                </h1>
                <p className="text-sm sm:text-lg md:text-xl text-gray-500 font-medium">
                    Scan with your phone camera to record attendance
                </p>
                {windowNotice && (
                    <div
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs sm:text-sm font-semibold mt-1 ${
                            windowNotice.tone === "green"
                                ? "bg-emerald-100 text-emerald-800"
                                : windowNotice.tone === "amber"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-gray-200 text-gray-700"
                        }`}
                    >
                        <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                        <span>{windowNotice.text}</span>
                    </div>
                )}
            </div>

            {/* QR Container */}
            <div className="relative group w-full max-w-[300px] sm:max-w-[380px] md:max-w-[440px]">
                <div className="bg-white p-5 sm:p-8 md:p-10 rounded-3xl sm:rounded-[2.5rem] shadow-2xl border-4 sm:border-8 border-green-600 relative overflow-hidden transition-all duration-300">
                    {/* Status Badge */}
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-gray-400">
                            Dynamic Attendance QR
                        </span>
                        <div className="bg-green-100 text-green-700 px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-bold flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            SECURE
                        </div>
                    </div>

                    <div className="w-full aspect-square flex items-center justify-center bg-gray-50 rounded-xl overflow-hidden">
                        {loading ? (
                            <div className="flex flex-col items-center gap-2 text-green-700">
                                <Loader2 className="w-10 h-10 animate-spin" />
                                <span className="text-xs font-medium text-gray-500">Generating QR...</span>
                            </div>
                        ) : error ? (
                            <div className="p-4 text-center space-y-3">
                                <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
                                <p className="text-xs sm:text-sm text-red-600 font-medium">{error}</p>
                                <Button size="sm" variant="outline" onClick={fetchToken}>
                                    <RefreshCcw className="w-3.5 h-3.5 mr-1.5" />
                                    Try Again
                                </Button>
                            </div>
                        ) : qrImageSrc && !qrImgError ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={qrImageSrc}
                                alt="Attendance QR Code"
                                className="w-full h-full object-contain rounded-lg"
                                onError={() => {
                                    if (!useFallbackQr) {
                                        setUseFallbackQr(true)
                                    } else {
                                        setQrImgError(true)
                                    }
                                }}
                            />
                        ) : (
                            <div className="p-4 text-center space-y-3">
                                <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
                                <p className="text-xs sm:text-sm text-gray-600">
                                    Could not load QR image. Check internet connection.
                                </p>
                                <Button size="sm" variant="outline" onClick={fetchToken}>
                                    <RefreshCcw className="w-3.5 h-3.5 mr-1.5" />
                                    Reload QR
                                </Button>
                            </div>
                        )}
                    </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-4 mx-auto w-48 sm:w-64 h-2 bg-gray-200 rounded-full overflow-hidden shadow-inner">
                    <div
                        className="h-full bg-green-500 transition-all duration-1000 ease-linear"
                        style={{ width: `${(timeLeft / 60) * 100}%` }}
                    />
                </div>
            </div>

            {/* Info Row */}
            <div className="w-full max-w-md grid grid-cols-2 gap-3 sm:gap-6 pt-2">
                <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-gray-100 shadow-xs flex flex-col items-center">
                    <div className="bg-green-50 p-2.5 sm:p-3 rounded-xl mb-1.5 text-green-600">
                        <Clock className="w-5 h-5 sm:w-6 sm:h-6" />
                    </div>
                    <p className="text-[10px] sm:text-xs font-bold text-gray-400 uppercase tracking-widest">
                        Next Refresh
                    </p>
                    <p className="text-xl sm:text-3xl font-black text-gray-900">{timeLeft}s</p>
                </div>

                <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-gray-100 shadow-xs flex flex-col items-center">
                    <div className="bg-blue-50 p-2.5 sm:p-3 rounded-xl mb-1.5 text-blue-600">
                        <Users className="w-5 h-5 sm:w-6 sm:h-6" />
                    </div>
                    <p className="text-[10px] sm:text-xs font-bold text-gray-400 uppercase tracking-widest">
                        Instructions
                    </p>
                    <p className="text-xs sm:text-base font-bold text-gray-900 leading-snug mt-0.5">
                        Sign in to portal &amp; Scan
                    </p>
                </div>
            </div>

            {/* Footer Brand */}
            <div className="pt-4 flex items-center gap-3 opacity-40">
                <Image src="/images/logo.png" alt="TMC Logo" width={32} height={32} />
                <p className="text-xs sm:text-base font-bold tracking-widest uppercase">
                    THE MUSLIM CONGRESS
                </p>
            </div>
        </div>
    )
}
