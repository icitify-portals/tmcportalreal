"use client"

import { useEffect, useState, useRef, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
    CheckCircle2,
    XCircle,
    Loader2,
    User,
    Mail,
    CreditCard,
    ShieldCheck,
    Camera,
    CameraOff,
    RefreshCw,
    Search,
    Upload,
    MapPin,
    Clock,
    SwitchCamera,
} from "lucide-react"
import {
    getRegistrationDetails,
    lookupRegistrationForVerify,
    markAttendance,
} from "@/lib/actions/programmes"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ClientCurrency } from "@/components/ui/client-currency"
import { useSearchParams } from "next/navigation"

/**
 * Extracts a registration ID (and optional security hash) from any QR payload:
 * - https://tmcng.net/programmes/verify/<regId>?hash=<hash>
 * - https://tmcng.net/...?regId=<regId>
 * - https://tmcng.net/programmes/registrations/<regId>/slip
 * - Raw registration ID / email / 8-char security key
 */
function parseQrPayload(rawText: string): { query: string; hash?: string } {
    const trimmed = rawText.trim()
    try {
        const url = new URL(trimmed)
        const regIdParam = url.searchParams.get("regId") || url.searchParams.get("reg")
        const hashParam = url.searchParams.get("hash") || undefined
        if (regIdParam) {
            return { query: regIdParam.trim(), hash: hashParam?.trim() }
        }
        const segments = url.pathname.split("/").filter(Boolean)
        const verifyIdx = segments.indexOf("verify")
        if (verifyIdx !== -1 && segments[verifyIdx + 1]) {
            return { query: decodeURIComponent(segments[verifyIdx + 1]).trim(), hash: hashParam?.trim() }
        }
        const regIdx = segments.indexOf("registrations")
        if (regIdx !== -1 && segments[regIdx + 1]) {
            return { query: decodeURIComponent(segments[regIdx + 1]).trim(), hash: hashParam?.trim() }
        }
        if (segments.length > 0) {
            return { query: decodeURIComponent(segments[segments.length - 1]).trim(), hash: hashParam?.trim() }
        }
    } catch {
        // Not a URL — treat as raw ID, email, or security key
    }
    return { query: trimmed }
}

export function QRScanner({ programmeId }: { programmeId: string }) {
    const searchParams = useSearchParams()
    const [registration, setRegistration] = useState<any>(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [success, setSuccess] = useState<string | null>(null)
    const [manualQuery, setManualQuery] = useState("")

    // Camera state
    const [cameraActive, setCameraActive] = useState(false)
    const [cameraStarting, setCameraStarting] = useState(false)
    const [cameraError, setCameraError] = useState<string | null>(null)
    const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([])
    const [activeCameraIdx, setActiveCameraIdx] = useState(0)

    const scannerRef = useRef<any>(null)
    const processingRef = useRef(false)
    const fileInputRef = useRef<HTMLInputElement | null>(null)

    const stopCamera = useCallback(async () => {
        const instance = scannerRef.current
        if (!instance) {
            setCameraActive(false)
            return
        }
        try {
            if (instance.isScanning) {
                await instance.stop()
            }
        } catch {
            // Ignore stop errors if already stopped
        }
        try {
            instance.clear()
        } catch {
            // Ignore clear errors
        }
        setCameraActive(false)
    }, [])

    const handleVerify = useCallback(
        async (rawInput: string) => {
            if (processingRef.current) return
            const { query, hash } = parseQrPayload(rawInput)
            if (!query) {
                setError("Invalid QR code or empty lookup value.")
                return
            }

            processingRef.current = true
            setLoading(true)
            setError(null)
            setSuccess(null)
            setRegistration(null)

            try {
                // Try direct ID first, then fall back to email / security key lookup
                let details = await getRegistrationDetails(query)
                if (!details) {
                    const lookup = await lookupRegistrationForVerify(programmeId, query)
                    if (lookup.success && lookup.registration) {
                        details = lookup.registration
                    }
                }

                if (!details) {
                    setError("Registration not found or invalid QR code.")
                    return
                }

                if (details.programmeId !== programmeId) {
                    setError(`This registration belongs to another programme: ${details.programme?.title || "Unknown"}`)
                    return
                }

                if (hash && details.securityHash && hash.toUpperCase() !== details.securityHash.toUpperCase()) {
                    setError("Invalid security hash on this access slip. Possible tampered QR code.")
                    setRegistration(details)
                    return
                }

                setRegistration(details)

                const isEligibleForEntry =
                    details.status === "PAID" ||
                    details.status === "REGISTERED" ||
                    Boolean(details.checkInWaiver)

                if (details.status === "ATTENDED") {
                    setSuccess(`${details.name} was already checked in.`)
                } else if (isEligibleForEntry) {
                    const res = await markAttendance(details.id)
                    if (res.success) {
                        setRegistration({
                            ...details,
                            status: "ATTENDED",
                            checkInTime: res.checkInTime || new Date(),
                        })
                        setSuccess(`Access Granted! ${details.name} has been checked in.`)
                    } else {
                        setError(res.error || "Failed to mark attendance.")
                    }
                } else if (details.status === "PARTIALLY_PAID") {
                    setError("Partial payment only. Full payment (or check-in waiver) is required for entry.")
                } else {
                    setError("Payment is required for this registration before entry.")
                }
            } catch (err) {
                console.error("Verify entry error:", err)
                setError("An error occurred during verification. Please try again.")
            } finally {
                setLoading(false)
                processingRef.current = false
            }
        },
        [programmeId]
    )

    const startCamera = useCallback(
        async (preferredCameraId?: string) => {
            setCameraError(null)
            setCameraStarting(true)

            try {
                await stopCamera()

                const { Html5Qrcode } = await import("html5-qrcode")
                if (!scannerRef.current) {
                    scannerRef.current = new Html5Qrcode("reader")
                }

                // Enumerate cameras if possible (for front/back switching)
                let cameraConfig: any = { facingMode: "environment" }
                if (preferredCameraId) {
                    cameraConfig = preferredCameraId
                } else {
                    try {
                        const devices = await Html5Qrcode.getCameras()
                        if (devices && devices.length > 0) {
                            setCameras(devices)
                            // Prefer rear/back/environment camera on mobile
                            const backIdx = devices.findIndex((d) =>
                                /back|rear|environment/i.test(d.label || "")
                            )
                            const chosenIdx = backIdx !== -1 ? backIdx : devices.length - 1
                            setActiveCameraIdx(chosenIdx)
                            cameraConfig = devices[chosenIdx].id
                        }
                    } catch {
                        // Fall back to facingMode: "environment"
                    }
                }

                await scannerRef.current.start(
                    cameraConfig,
                    {
                        fps: 10,
                        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
                            const size = Math.max(
                                160,
                                Math.min(260, Math.floor(Math.min(viewfinderWidth, viewfinderHeight) * 0.72))
                            )
                            return { width: size, height: size }
                        },
                        aspectRatio: 1.0,
                    },
                    async (decodedText: string) => {
                        if (processingRef.current) return
                        await stopCamera()
                        await handleVerify(decodedText)
                    },
                    () => {
                        // Ignore per-frame decode misses
                    }
                )

                setCameraActive(true)
            } catch (err: any) {
                console.error("Camera start error:", err)
                const msg = err?.message || String(err)
                if (/NotAllowedError|Permission/i.test(msg)) {
                    setCameraError(
                        "Camera permission denied. Allow camera access in your browser settings, or use QR Image Upload / Manual Lookup below."
                    )
                } else if (/NotFoundError|Requested device not found/i.test(msg)) {
                    setCameraError("No camera detected on this device. Use QR Image Upload or Manual Lookup.")
                } else {
                    setCameraError(
                        "Could not start camera. Ensure you are on HTTPS and no other app is using the camera, or use Manual Lookup."
                    )
                }
                setCameraActive(false)
            } finally {
                setCameraStarting(false)
            }
        },
        [handleVerify, stopCamera]
    )

    const handleSwitchCamera = async () => {
        if (cameras.length < 2) return
        const nextIdx = (activeCameraIdx + 1) % cameras.length
        setActiveCameraIdx(nextIdx)
        await startCamera(cameras[nextIdx].id)
    }

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        setCameraError(null)
        try {
            await stopCamera()
            const { Html5Qrcode } = await import("html5-qrcode")
            const fileScanner = scannerRef.current || new Html5Qrcode("reader")
            scannerRef.current = fileScanner
            const decodedText = await fileScanner.scanFile(file, true)
            await handleVerify(decodedText)
        } catch {
            setError("Could not read a valid QR code from that image. Please try a clearer photo or Manual Lookup.")
        } finally {
            if (fileInputRef.current) fileInputRef.current.value = ""
        }
    }

    const handleManualSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!manualQuery.trim()) return
        await stopCamera()
        await handleVerify(manualQuery)
    }

    const handleScanNext = async () => {
        setRegistration(null)
        setSuccess(null)
        setError(null)
        setManualQuery("")
        await startCamera(cameras[activeCameraIdx]?.id)
    }

    // Check URL ?regId=... on mount, and auto-start camera if no regId is present
    useEffect(() => {
        const regId = searchParams.get("regId")
        if (regId) {
            handleVerify(regId)
        } else {
            startCamera()
        }

        return () => {
            stopCamera()
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Left Column: Camera Scanner & Manual Lookup */}
            <div className="space-y-4">
                <Card className="border-2">
                    <CardHeader className="pb-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <CardTitle className="text-lg">Scan Access Slip QR</CardTitle>
                                <CardDescription className="text-xs sm:text-sm">
                                    Point your camera at the QR code on the attendee&apos;s access slip.
                                </CardDescription>
                            </div>
                            <div className="flex items-center gap-1.5">
                                {cameras.length > 1 && cameraActive && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={handleSwitchCamera}
                                        title="Switch Front/Back Camera"
                                    >
                                        <SwitchCamera className="w-4 h-4 mr-1" />
                                        <span className="hidden sm:inline">Flip</span>
                                    </Button>
                                )}
                                {cameraActive ? (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={stopCamera}
                                        className="text-red-600 border-red-200 hover:bg-red-50"
                                    >
                                        <CameraOff className="w-4 h-4 mr-1.5" />
                                        Stop
                                    </Button>
                                ) : (
                                    <Button
                                        type="button"
                                        size="sm"
                                        onClick={() => startCamera(cameras[activeCameraIdx]?.id)}
                                        disabled={cameraStarting}
                                        className="bg-green-700 hover:bg-green-800 text-white"
                                    >
                                        {cameraStarting ? (
                                            <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                                        ) : (
                                            <Camera className="w-4 h-4 mr-1.5" />
                                        )}
                                        {cameraStarting ? "Starting..." : "Start Camera"}
                                    </Button>
                                )}
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="relative w-full min-h-[260px] sm:min-h-[300px] overflow-hidden rounded-xl bg-gray-950 border flex items-center justify-center">
                            <div id="reader" className="w-full" />
                            {!cameraActive && !cameraStarting && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-50/95 p-6 text-center space-y-3">
                                    <Camera className="w-10 h-10 text-gray-400" />
                                    <p className="text-sm text-gray-600 font-medium">
                                        {cameraError || "Camera is paused."}
                                    </p>
                                    <div className="flex flex-wrap items-center justify-center gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={() => startCamera(cameras[activeCameraIdx]?.id)}
                                            className="bg-green-700 hover:bg-green-800 text-white"
                                        >
                                            <Camera className="w-4 h-4 mr-1.5" />
                                            Open Camera
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => fileInputRef.current?.click()}
                                        >
                                            <Upload className="w-4 h-4 mr-1.5" />
                                            Scan QR Image
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>

                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleFileUpload}
                        />

                        {cameraActive && (
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                                <span>Align QR code inside the frame</span>
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="text-green-700 font-semibold hover:underline inline-flex items-center gap-1"
                                >
                                    <Upload className="w-3.5 h-3.5" />
                                    Upload QR Photo
                                </button>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Manual Lookup Fallback */}
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base">Manual Verification</CardTitle>
                        <CardDescription className="text-xs">
                            Enter attendee&apos;s Email, 8-character Security Key, Registration ID, or paste Slip URL.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2">
                            <Input
                                value={manualQuery}
                                onChange={(e) => setManualQuery(e.target.value)}
                                placeholder="e.g. attendee@email.com or A1B2C3D4"
                                className="flex-1"
                            />
                            <Button
                                type="submit"
                                disabled={loading || !manualQuery.trim()}
                                className="bg-green-700 hover:bg-green-800 text-white shrink-0"
                            >
                                {loading ? (
                                    <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
                                ) : (
                                    <Search className="w-4 h-4 mr-1.5" />
                                )}
                                Verify
                            </Button>
                        </form>
                    </CardContent>
                </Card>
            </div>

            {/* Right Column: Verification Result & Attendee Card */}
            <div className="space-y-4">
                {loading && (
                    <div className="flex items-center justify-center p-10 bg-white rounded-xl border border-dashed">
                        <Loader2 className="w-7 h-7 animate-spin text-green-700" />
                        <span className="ml-3 font-medium text-sm sm:text-base">Verifying Registration...</span>
                    </div>
                )}

                {success && (
                    <Alert className="bg-green-50 border-green-300 text-green-900">
                        <CheckCircle2 className="h-5 w-5 text-green-600" />
                        <AlertTitle className="font-bold text-base">Access Granted</AlertTitle>
                        <AlertDescription className="text-sm">{success}</AlertDescription>
                    </Alert>
                )}

                {error && (
                    <Alert variant="destructive" className="bg-red-50 border-red-300 text-red-900">
                        <XCircle className="h-5 w-5 text-red-600" />
                        <AlertTitle className="font-bold text-base">Verification Failed</AlertTitle>
                        <AlertDescription className="text-sm">{error}</AlertDescription>
                    </Alert>
                )}

                {registration ? (
                    <Card className="shadow-lg border-2">
                        <CardHeader className="bg-gray-50 border-b py-3.5 flex flex-row items-center justify-between">
                            <CardTitle className="text-xs font-bold uppercase tracking-wider text-gray-500">
                                Attendee Details
                            </CardTitle>
                            <Badge
                                variant={
                                    registration.status === "PAID" || registration.status === "ATTENDED"
                                        ? "default"
                                        : "destructive"
                                }
                                className={
                                    registration.status === "ATTENDED"
                                        ? "bg-green-600 hover:bg-green-700"
                                        : registration.status === "PAID"
                                        ? "bg-emerald-600 hover:bg-emerald-700"
                                        : ""
                                }
                            >
                                {registration.status}
                            </Badge>
                        </CardHeader>
                        <CardContent className="pt-5 space-y-3">
                            <div className="flex justify-center mb-2">
                                <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden border-4 border-green-100 shadow-inner bg-gray-50 flex items-center justify-center">
                                    {registration.user?.image ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={registration.user.image}
                                            alt={registration.name}
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        <User className="w-12 h-12 text-gray-300" />
                                    )}
                                </div>
                            </div>

                            <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-gray-100">
                                <div className="bg-green-50 p-2 rounded-full shrink-0">
                                    <User className="w-4 h-4 text-green-700" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase">Name</p>
                                    <p className="font-bold text-gray-900 truncate">{registration.name}</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-gray-100">
                                    <div className="bg-blue-50 p-2 rounded-full shrink-0">
                                        <ShieldCheck className="w-4 h-4 text-blue-700" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[10px] font-bold text-gray-400 uppercase">Membership ID</p>
                                        <p className="font-bold text-sm text-gray-900 truncate">
                                            {registration.member?.memberId || "Guest Attendee"}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-gray-100">
                                    <div className="bg-emerald-50 p-2 rounded-full shrink-0">
                                        <MapPin className="w-4 h-4 text-emerald-700" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[10px] font-bold text-gray-400 uppercase">Camp Zone / State</p>
                                        <p className="font-bold text-sm text-gray-900 truncate">
                                            {registration.campZone
                                                ? `${registration.campZone.code} (${registration.state || "N/A"})`
                                                : registration.state || "Unassigned"}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-gray-100">
                                <div className="bg-orange-50 p-2 rounded-full shrink-0">
                                    <Mail className="w-4 h-4 text-orange-700" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase">Email</p>
                                    <p className="font-medium text-sm text-gray-700 truncate">{registration.email}</p>
                                </div>
                            </div>

                            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
                                <div className="flex items-center gap-2">
                                    <CreditCard className="w-4 h-4 text-gray-400" />
                                    <ClientCurrency
                                        amount={parseFloat(registration.amountPaid || "0")}
                                        className="font-bold text-gray-900"
                                    />
                                </div>
                                {registration.checkInTime && (
                                    <div className="flex items-center gap-1.5 text-xs text-green-700 font-semibold">
                                        <Clock className="w-3.5 h-3.5" />
                                        <span>
                                            Checked in{" "}
                                            {new Date(registration.checkInTime).toLocaleTimeString([], {
                                                hour: "2-digit",
                                                minute: "2-digit",
                                            })}
                                        </span>
                                    </div>
                                )}
                            </div>

                            <Button
                                type="button"
                                className="w-full mt-2 bg-green-700 hover:bg-green-800 text-white font-semibold"
                                onClick={handleScanNext}
                            >
                                <RefreshCw className="w-4 h-4 mr-2" />
                                Scan Next Attendee
                            </Button>
                        </CardContent>
                    </Card>
                ) : !loading && !error ? (
                    <Card className="border-dashed bg-gray-50/50">
                        <CardContent className="p-8 text-center text-sm text-muted-foreground space-y-2">
                            <ShieldCheck className="w-10 h-10 text-gray-300 mx-auto" />
                            <p className="font-medium text-gray-600">Ready to verify entry</p>
                            <p className="text-xs">
                                Scan an attendee&apos;s access slip QR code or search by email / security key to verify payment and record check-in.
                            </p>
                        </CardContent>
                    </Card>
                ) : (
                    error && (
                        <Button type="button" variant="outline" className="w-full" onClick={handleScanNext}>
                            <RefreshCw className="w-4 h-4 mr-2" />
                            Scan Next Attendee
                        </Button>
                    )
                )}
            </div>
        </div>
    )
}
