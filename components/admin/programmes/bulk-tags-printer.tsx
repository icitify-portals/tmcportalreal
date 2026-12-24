"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { format } from "date-fns"
import {
    ArrowLeft,
    Printer,
    Search,
    Filter,
    LayoutGrid,
    Rows2,
    IdCard,
    ArrowUpDown,
    Calendar,
    X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
    DelegateTagCard,
    type DelegateTagData,
    type DelegateTagProgrammeInfo,
} from "@/components/programme/delegate-tag-card"
import {
    matchesRegistrationDateRange,
    resolveTimestampMs,
    sortDelegateTags,
    type DelegateTagSortMode,
} from "@/lib/delegate-tags-sort"

interface ZoneOption {
    id: string
    code: string
    name: string
}

type BulkTagItem = DelegateTagData & {
    campZoneId?: string | null
    campZoneSortOrder?: number | null
    registeredAtMs?: number | null
    paymentDateMs?: number | null
}

interface BulkTagsPrinterProps {
    programmeId: string
    programme: DelegateTagProgrammeInfo
    zones: ZoneOption[]
    tags: BulkTagItem[]
    preselectedCount: number
    appUrl: string
}

const SORT_LABELS: Record<DelegateTagSortMode, string> = {
    REG_DATE_ASC: "Registration Date (Oldest → Newest)",
    REG_DATE_DESC: "Registration Date (Newest → Oldest)",
    PAY_DATE_ASC: "Payment Date (Oldest → Newest)",
    PAY_DATE_DESC: "Payment Date (Newest → Oldest)",
    NAME_ASC: "Delegate Name (A → Z)",
    ZONE_NAME_ASC: "Camp Zone, then Name (A → Z)",
}

function formatExactTimestamp(ms: number | null): string | null {
    if (ms === null) return null
    const d = new Date(ms)
    if (Number.isNaN(d.getTime())) return null
    return format(d, "dd MMM yyyy, HH:mm")
}

export function BulkTagsPrinter({
    programmeId,
    programme,
    zones,
    tags,
    preselectedCount,
    appUrl,
}: BulkTagsPrinterProps) {
    const [zoneFilter, setZoneFilter] = useState<string>("ALL")
    const [statusFilter, setStatusFilter] = useState<string>(preselectedCount > 0 ? "ALL" : "PAID_OR_WAIVED")
    const [sortBy, setSortBy] = useState<DelegateTagSortMode>("REG_DATE_ASC")
    const [regDateFrom, setRegDateFrom] = useState<string>("")
    const [regDateTo, setRegDateTo] = useState<string>("")
    const [search, setSearch] = useState("")
    const [layout, setLayout] = useState<"4_PER_PAGE" | "2_PER_PAGE">("4_PER_PAGE")
    const [batchSize, setBatchSize] = useState<number>(100)
    const [batchIndex, setBatchIndex] = useState<number>(0)

    const filteredAndSortedTags = useMemo(() => {
        const q = search.trim().toLowerCase()
        const filtered = tags.filter((t) => {
            if (zoneFilter === "UNASSIGNED") {
                if (t.campZoneId) return false
            } else if (zoneFilter !== "ALL") {
                if (t.campZoneCode !== zoneFilter && t.campZoneId !== zoneFilter) return false
            }

            if (statusFilter === "PAID_ONLY") {
                if (t.status !== "PAID" && t.status !== "ATTENDED" && t.status !== "REGISTERED") return false
            } else if (statusFilter === "PAID_OR_WAIVED") {
                const ok =
                    t.status === "PAID" ||
                    t.status === "ATTENDED" ||
                    t.status === "REGISTERED" ||
                    Boolean(t.checkInWaiver)
                if (!ok) return false
            }

            if (regDateFrom || regDateTo) {
                if (!matchesRegistrationDateRange(t, regDateFrom, regDateTo)) return false
            }

            if (q) {
                const hay = [
                    t.name,
                    t.email,
                    t.phone,
                    t.state,
                    t.lga,
                    t.branch,
                    t.memberId,
                    t.campZoneCode,
                    t.securityHash,
                ]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase()
                if (!hay.includes(q)) return false
            }

            return true
        })

        return sortDelegateTags(filtered, sortBy)
    }, [tags, zoneFilter, statusFilter, regDateFrom, regDateTo, search, sortBy])

    const totalBatches = batchSize === 0 ? 1 : Math.max(1, Math.ceil(filteredAndSortedTags.length / batchSize))
    const safeBatchIndex = Math.min(batchIndex, totalBatches - 1)

    const visibleTags = useMemo(() => {
        if (batchSize === 0) return filteredAndSortedTags
        const start = safeBatchIndex * batchSize
        return filteredAndSortedTags.slice(start, start + batchSize)
    }, [filteredAndSortedTags, batchSize, safeBatchIndex])

    const startNum = filteredAndSortedTags.length === 0 ? 0 : batchSize === 0 ? 1 : safeBatchIndex * batchSize + 1
    const endNum =
        batchSize === 0
            ? filteredAndSortedTags.length
            : Math.min(filteredAndSortedTags.length, (safeBatchIndex + 1) * batchSize)

    const batchDateSpan = useMemo(() => {
        if (visibleTags.length === 0) return null
        if (sortBy !== "REG_DATE_ASC" && sortBy !== "REG_DATE_DESC" && sortBy !== "PAY_DATE_ASC" && sortBy !== "PAY_DATE_DESC") {
            return null
        }
        const isPay = sortBy === "PAY_DATE_ASC" || sortBy === "PAY_DATE_DESC"
        const getMs = (t: BulkTagItem) =>
            isPay
                ? resolveTimestampMs(t.paymentDateMs, t.paymentDate)
                : resolveTimestampMs(t.registeredAtMs, t.registeredAt)
        const firstMs = getMs(visibleTags[0])
        const lastMs = getMs(visibleTags[visibleTags.length - 1])
        const firstStr = formatExactTimestamp(firstMs)
        const lastStr = formatExactTimestamp(lastMs)
        if (!firstStr && !lastStr) return null
        return {
            label: isPay ? "Payment span" : "Registration span",
            range: firstStr && lastStr && firstStr !== lastStr ? `${firstStr} → ${lastStr}` : firstStr || lastStr,
        }
    }, [visibleTags, sortBy])

    return (
        <div className="min-h-screen bg-gray-100 print:bg-white">
            <style
                dangerouslySetInnerHTML={{
                    __html: `
                @media print {
                    @page {
                        size: A4 portrait;
                        margin: 8mm;
                    }
                    body {
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                        background: white !important;
                    }
                    .no-print {
                        display: none !important;
                    }
                    .bulk-print-container {
                        padding: 0 !important;
                        max-width: 100% !important;
                    }
                    .bulk-tags-grid-4 {
                        display: grid !important;
                        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
                        gap: 6mm !important;
                    }
                    .bulk-tags-grid-2 {
                        display: grid !important;
                        grid-template-columns: minmax(0, 1fr) !important;
                        gap: 8mm !important;
                        max-width: 115mm !important;
                        margin: 0 auto !important;
                    }
                    .delegate-tag-card {
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                    }
                }
            `,
                }}
            />

            {/* Sticky Admin Control Bar (Hidden on Print) */}
            <div className="sticky top-0 z-30 bg-white border-b border-gray-200 shadow-xs no-print">
                <div className="max-w-7xl mx-auto px-4 py-3 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <Button variant="outline" size="sm" asChild>
                                <Link href={`/dashboard/admin/programmes/${programmeId}/registrations`}>
                                    <ArrowLeft className="w-4 h-4 mr-1.5" />
                                    Back
                                </Link>
                            </Button>
                            <div className="min-w-0">
                                <h1 className="text-base sm:text-lg font-extrabold text-gray-900 flex items-center gap-2 truncate">
                                    <IdCard className="w-5 h-5 text-emerald-700 shrink-0" />
                                    <span className="truncate">Bulk Print Delegate Tags</span>
                                    {preselectedCount > 0 && (
                                        <Badge className="bg-blue-600 text-white text-[10px]">
                                            {preselectedCount} Selected
                                        </Badge>
                                    )}
                                </h1>
                                <p className="text-xs text-muted-foreground truncate">{programme.title}</p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            {preselectedCount > 0 && (
                                <Button variant="outline" size="sm" asChild>
                                    <Link href={`/dashboard/admin/programmes/${programmeId}/tags`}>
                                        Show All Delegates
                                    </Link>
                                </Button>
                            )}
                            <Button
                                onClick={() => window.print()}
                                disabled={visibleTags.length === 0}
                                className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold shadow-sm"
                            >
                                <Printer className="w-4 h-4 mr-2" />
                                Print {visibleTags.length} Tag{visibleTags.length === 1 ? "" : "s"}
                            </Button>
                        </div>
                    </div>

                    {/* Filters Row 1: Search, Zone, Status, Layout */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 items-center">
                        <div className="relative lg:col-span-2">
                            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <Input
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value)
                                    setBatchIndex(0)
                                }}
                                placeholder="Search name, email, state, LGA, member ID..."
                                className="pl-9 h-9 text-sm"
                            />
                        </div>

                        <select
                            value={zoneFilter}
                            onChange={(e) => {
                                setZoneFilter(e.target.value)
                                setBatchIndex(0)
                            }}
                            className="h-9 border rounded-md px-2.5 text-sm bg-white"
                            aria-label="Filter by Camp Zone"
                        >
                            <option value="ALL">All Camp Zones</option>
                            {zones.map((z) => (
                                <option key={z.id} value={z.code}>
                                    {z.code} — {z.name}
                                </option>
                            ))}
                            <option value="UNASSIGNED">Unassigned Zone</option>
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(e) => {
                                setStatusFilter(e.target.value)
                                setBatchIndex(0)
                            }}
                            className="h-9 border rounded-md px-2.5 text-sm bg-white"
                            aria-label="Filter by Payment Status"
                        >
                            <option value="PAID_OR_WAIVED">Paid, Attended &amp; Waived</option>
                            <option value="PAID_ONLY">Paid &amp; Attended Only</option>
                            <option value="ALL">All Registrations</option>
                        </select>

                        <div className="flex items-center gap-1.5">
                            <Button
                                type="button"
                                size="sm"
                                variant={layout === "4_PER_PAGE" ? "default" : "outline"}
                                onClick={() => setLayout("4_PER_PAGE")}
                                className={`flex-1 h-9 text-xs ${
                                    layout === "4_PER_PAGE" ? "bg-emerald-700 hover:bg-emerald-800 text-white" : ""
                                }`}
                                title="4 Tags per A4 Page (2x2)"
                            >
                                <LayoutGrid className="w-3.5 h-3.5 mr-1" />
                                4 / Page
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant={layout === "2_PER_PAGE" ? "default" : "outline"}
                                onClick={() => setLayout("2_PER_PAGE")}
                                className={`flex-1 h-9 text-xs ${
                                    layout === "2_PER_PAGE" ? "bg-emerald-700 hover:bg-emerald-800 text-white" : ""
                                }`}
                                title="2 Large Tags per A4 Page"
                            >
                                <Rows2 className="w-3.5 h-3.5 mr-1" />
                                2 / Page
                            </Button>
                        </div>
                    </div>

                    {/* Filters Row 2: Accurate Sort Order & Registration Date Range */}
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-gray-100 text-xs">
                        <div className="flex items-center gap-1.5">
                            <ArrowUpDown className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span className="font-semibold text-gray-700">Sort by:</span>
                            <select
                                value={sortBy}
                                onChange={(e) => {
                                    setSortBy(e.target.value as DelegateTagSortMode)
                                    setBatchIndex(0)
                                }}
                                className="h-8 border rounded-md px-2.5 text-xs bg-white font-medium text-gray-900"
                                aria-label="Sort Delegate Tags"
                            >
                                <option value="REG_DATE_ASC">Registration Date: Oldest → Newest</option>
                                <option value="REG_DATE_DESC">Registration Date: Newest → Oldest</option>
                                <option value="PAY_DATE_ASC">Payment Date: Oldest → Newest</option>
                                <option value="PAY_DATE_DESC">Payment Date: Newest → Oldest</option>
                                <option value="NAME_ASC">Delegate Name (A → Z)</option>
                                <option value="ZONE_NAME_ASC">Camp Zone, then Name (A → Z)</option>
                            </select>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto">
                            <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span className="font-semibold text-gray-700">Registered:</span>
                            <input
                                type="date"
                                value={regDateFrom}
                                onChange={(e) => {
                                    setRegDateFrom(e.target.value)
                                    setBatchIndex(0)
                                }}
                                className="h-8 border rounded-md px-2 text-xs bg-white text-gray-900"
                                aria-label="Registration Date From"
                                title="Registered on or after this date"
                            />
                            <span className="text-gray-400">to</span>
                            <input
                                type="date"
                                value={regDateTo}
                                onChange={(e) => {
                                    setRegDateTo(e.target.value)
                                    setBatchIndex(0)
                                }}
                                className="h-8 border rounded-md px-2 text-xs bg-white text-gray-900"
                                aria-label="Registration Date To"
                                title="Registered on or before this date"
                            />
                            {(regDateFrom || regDateTo) && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 px-2 text-xs text-gray-600 hover:text-gray-900"
                                    onClick={() => {
                                        setRegDateFrom("")
                                        setRegDateTo("")
                                        setBatchIndex(0)
                                    }}
                                >
                                    <X className="w-3.5 h-3.5 mr-1" />
                                    Clear
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* Batch Controls & Summary */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600 pt-1 border-t border-gray-100">
                        <div className="flex flex-wrap items-center gap-2">
                            <Filter className="w-3.5 h-3.5 text-emerald-700" />
                            <span>
                                Showing <strong>{startNum}–{endNum}</strong> of{" "}
                                <strong>{filteredAndSortedTags.length}</strong> matching delegate(s)
                            </span>
                            <span className="text-gray-300">|</span>
                            <span className="text-emerald-800 font-medium">{SORT_LABELS[sortBy]}</span>
                            {batchDateSpan?.range && (
                                <>
                                    <span className="text-gray-300">|</span>
                                    <span className="text-gray-500">
                                        {batchDateSpan.label}: <strong className="text-gray-700">{batchDateSpan.range}</strong>
                                    </span>
                                </>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <label className="flex items-center gap-1.5">
                                <span>Batch size:</span>
                                <select
                                    value={batchSize}
                                    onChange={(e) => {
                                        setBatchSize(Number(e.target.value))
                                        setBatchIndex(0)
                                    }}
                                    className="h-7 border rounded px-2 bg-white text-xs"
                                >
                                    <option value={40}>40 tags (10 pages)</option>
                                    <option value={100}>100 tags (25 pages)</option>
                                    <option value={200}>200 tags (50 pages)</option>
                                    <option value={0}>All ({filteredAndSortedTags.length})</option>
                                </select>
                            </label>

                            {totalBatches > 1 && (
                                <div className="flex items-center gap-1">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="h-7 px-2 text-xs"
                                        disabled={safeBatchIndex === 0}
                                        onClick={() => setBatchIndex((b) => Math.max(0, b - 1))}
                                    >
                                        Prev Batch
                                    </Button>
                                    <span className="px-2 font-semibold">
                                        Batch {safeBatchIndex + 1} / {totalBatches}
                                    </span>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="h-7 px-2 text-xs"
                                        disabled={safeBatchIndex >= totalBatches - 1}
                                        onClick={() => setBatchIndex((b) => Math.min(totalBatches - 1, b + 1))}
                                    >
                                        Next Batch
                                    </Button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Tags Grid */}
            <div className="bulk-print-container max-w-6xl mx-auto p-4 sm:p-6">
                {visibleTags.length === 0 ? (
                    <div className="bg-white rounded-2xl border-2 border-dashed p-12 text-center text-gray-500 no-print">
                        <IdCard className="w-10 h-10 mx-auto text-gray-300 mb-3" />
                        <p className="font-semibold text-gray-700">No delegate tags match your current filters.</p>
                        <p className="text-xs mt-1">
                            Try switching the camp zone, status filter, registration date range, or search term.
                        </p>
                    </div>
                ) : (
                    <div
                        className={
                            layout === "4_PER_PAGE"
                                ? "bulk-tags-grid-4 grid grid-cols-1 sm:grid-cols-2 gap-4"
                                : "bulk-tags-grid-2 grid grid-cols-1 max-w-md mx-auto gap-6"
                        }
                    >
                        {visibleTags.map((tag) => (
                            <DelegateTagCard
                                key={tag.id}
                                tag={tag}
                                programme={programme}
                                appUrl={appUrl}
                                compact={layout === "4_PER_PAGE"}
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}
