"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import {
    PenSquare,
    Settings2,
    Search,
    Download,
    FileText,
    Trash2,
    ExternalLink,
    Edit3,
    FileSignature,
} from "lucide-react"
import { toast } from "sonner"
import { getJurisdictionTheme } from "@/lib/letterhead-templates"
import { deleteOfficialLetter } from "@/lib/actions/letters"

interface LetterRow {
    id: string
    organizationId: string
    orgName: string
    authorName: string
    jurisdictionType: string
    referenceNo: string | null
    letterDate: string | null
    recipientName: string | null
    subject: string
    status: string | null
    useSecondSignatory: boolean | null
    shareToken: string | null
    updatedAt: string | null
}

interface LettersArchiveClientProps {
    initialLetters: LetterRow[]
    canCompose: boolean
}

export function LettersArchiveClient({
    initialLetters,
    canCompose,
}: LettersArchiveClientProps) {
    const [letters, setLetters] = useState<LetterRow[]>(initialLetters)
    const [query, setQuery] = useState("")
    const [statusFilter, setStatusFilter] = useState<"ALL" | "DRAFT" | "FINALIZED">("ALL")
    const [isPending, startTransition] = useTransition()

    const filtered = letters.filter((l) => {
        if (statusFilter !== "ALL" && (l.status || "DRAFT") !== statusFilter) return false
        if (!query.trim()) return true
        const q = query.toLowerCase()
        return (
            l.subject.toLowerCase().includes(q) ||
            (l.referenceNo || "").toLowerCase().includes(q) ||
            (l.recipientName || "").toLowerCase().includes(q) ||
            (l.orgName || "").toLowerCase().includes(q)
        )
    })

    const handleDelete = (id: string, subject: string) => {
        if (!confirm(`Delete official letter "${subject}"? This cannot be undone.`)) return
        startTransition(async () => {
            const res = await deleteOfficialLetter(id)
            if (!res.success) {
                toast.error(res.error || "Failed to delete letter")
            } else {
                setLetters((prev) => prev.filter((item) => item.id !== id))
                toast.success("Letter deleted")
            }
        })
    }

    return (
        <div className="space-y-6 pb-10">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                        <FileSignature className="h-6 w-6 text-[#009B4D]" />
                        Official Letters &amp; Letterheads
                    </h1>
                    <p className="text-sm text-slate-600 mt-0.5">
                        Compose, sign, archive, and export official TMC correspondence in PDF or Word (.docx) using your jurisdiction&apos;s official letterhead.
                    </p>
                </div>

                {canCompose && (
                    <div className="flex flex-wrap items-center gap-2.5">
                        <Link
                            href="/dashboard/letters/settings"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Settings2 className="h-4 w-4" />
                            Letterhead Settings
                        </Link>
                        <Link
                            href="/dashboard/letters/new"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#009B4D] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                        >
                            <PenSquare className="h-4 w-4" />
                            New Official Letter
                        </Link>
                    </div>
                )}
            </div>

            {/* Search & Status Filter */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
                <div className="relative flex-1 min-w-[220px]">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search by subject, reference number, recipient, or jurisdiction..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-[#009B4D] focus:outline-none"
                    />
                </div>
                <div className="flex items-center gap-1.5">
                    {(["ALL", "FINALIZED", "DRAFT"] as const).map((st) => (
                        <button
                            key={st}
                            type="button"
                            onClick={() => setStatusFilter(st)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                                statusFilter === st
                                    ? "bg-slate-900 text-white"
                                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                            }`}
                        >
                            {st === "ALL" ? "All" : st === "FINALIZED" ? "Finalized" : "Drafts"}
                        </button>
                    ))}
                </div>
            </div>

            {/* Letters List */}
            {filtered.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center space-y-3">
                    <FileSignature className="h-10 w-10 text-slate-300 mx-auto" />
                    <h3 className="text-base font-bold text-slate-800">
                        {letters.length === 0 ? "No official letters yet" : "No matching letters"}
                    </h3>
                    <p className="text-sm text-slate-500 max-w-md mx-auto">
                        {letters.length === 0
                            ? "Configure your jurisdiction letterhead details or start drafting your first official TMC letter right away."
                            : "Try adjusting your search query or status filter."}
                    </p>
                    {canCompose && letters.length === 0 && (
                        <div className="pt-2 flex items-center justify-center gap-3">
                            <Link
                                href="/dashboard/letters/settings"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                <Settings2 className="h-3.5 w-3.5" />
                                Customize Letterhead
                            </Link>
                            <Link
                                href="/dashboard/letters/new"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#009B4D] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                                <PenSquare className="h-3.5 w-3.5" />
                                Compose First Letter
                            </Link>
                        </div>
                    )}
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-3">
                    {filtered.map((letter) => {
                        const theme = getJurisdictionTheme(letter.jurisdictionType)
                        return (
                            <div
                                key={letter.id}
                                className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:border-slate-300 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                            >
                                <div className="space-y-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span
                                            className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full text-white"
                                            style={{ backgroundColor: theme.accentHex }}
                                        >
                                            {theme.label}
                                        </span>
                                        <span
                                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                                letter.status === "FINALIZED"
                                                    ? "bg-emerald-100 text-emerald-800"
                                                    : "bg-amber-100 text-amber-800"
                                            }`}
                                        >
                                            {letter.status || "DRAFT"}
                                        </span>
                                        {letter.referenceNo && (
                                            <span className="text-xs font-mono text-slate-500">
                                                {letter.referenceNo}
                                            </span>
                                        )}
                                        {letter.useSecondSignatory && (
                                            <span className="text-[10px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                                                Dual Signatory
                                            </span>
                                        )}
                                    </div>

                                    <Link
                                        href={`/dashboard/letters/${letter.id}`}
                                        className="block text-base font-bold text-slate-900 hover:text-[#009B4D] truncate"
                                    >
                                        {letter.subject}
                                    </Link>

                                    <p className="text-xs text-slate-500">
                                        {letter.orgName}
                                        {letter.recipientName ? ` • To: ${letter.recipientName}` : ""}
                                        {letter.letterDate ? ` • ${letter.letterDate}` : ""}
                                        {` • By ${letter.authorName}`}
                                    </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                    <Link
                                        href={`/dashboard/letters/${letter.id}`}
                                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                    >
                                        <Edit3 className="h-3.5 w-3.5" />
                                        Open
                                    </Link>
                                    <a
                                        href={`/api/letters/${letter.id}/pdf`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                                    >
                                        <Download className="h-3.5 w-3.5" />
                                        PDF
                                    </a>
                                    <a
                                        href={`/api/letters/${letter.id}/docx`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                                    >
                                        <FileText className="h-3.5 w-3.5" />
                                        Word
                                    </a>
                                    {letter.shareToken && (
                                        <a
                                            href={`/letters/view/${letter.shareToken}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            title="Open Shareable View"
                                            className="inline-flex items-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                                        >
                                            <ExternalLink className="h-3.5 w-3.5" />
                                        </a>
                                    )}
                                    <button
                                        type="button"
                                        disabled={isPending}
                                        onClick={() => handleDelete(letter.id, letter.subject)}
                                        title="Delete Letter"
                                        className="inline-flex items-center rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 disabled:opacity-50"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </div>
                        )
                    })}
                </div>
            )}
        </div>
    )
}
