"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEditor, EditorContent } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import Placeholder from "@tiptap/extension-placeholder"
import {
    Bold,
    Italic,
    Strikethrough,
    Heading2,
    Heading3,
    List,
    ListOrdered,
    Quote,
    Minus,
    Undo2,
    Redo2,
    Save,
    CheckCircle2,
    Download,
    FileText,
    Printer,
    Share2,
    Mail,
    ArrowLeft,
    Settings2,
    Upload,
    Trash2,
    Sparkles,
    Users,
    Loader2,
    Copy,
    Check,
    X,
} from "lucide-react"
import { toast } from "sonner"
import { TmcLetterheadHeader } from "@/components/letters/tmc-letterhead-header"
import {
    JURISDICTION_THEMES,
    JURISDICTION_ORDER,
    QUICK_LETTER_TEMPLATES,
    type JurisdictionTemplateType,
    type LetterheadProfile,
} from "@/lib/letterhead-templates"
import {
    getLetterheadForOrganization,
    generateNextLetterReference,
    saveOfficialLetter,
    emailOfficialLetterAction,
} from "@/lib/actions/letters"

interface OrgOption {
    id: string
    name: string
    level: string
    code?: string | null
}

interface ExistingLetterData {
    id: string
    organizationId: string
    jurisdictionType: string
    letterheadSnapshot: LetterheadProfile | null
    referenceNo: string | null
    letterDate: string | null
    hijriDate: string | null
    recipientName: string | null
    recipientTitle: string | null
    recipientAddress: string | null
    salutation: string | null
    subject: string
    bodyHtml: string
    closing: string | null
    useSecondSignatory: boolean | null
    signatory1Name: string | null
    signatory1Title: string | null
    signatory1Image: string | null
    signatory2Name: string | null
    signatory2Title: string | null
    signatory2Image: string | null
    ccList: string | null
    status: string | null
    shareToken: string | null
}

interface LetterComposerProps {
    organizations: OrgOption[]
    initialOrganizationId: string
    initialLetterhead: LetterheadProfile
    initialReferenceNo: string
    existingLetter?: ExistingLetterData
}

function formatTodayDate(): string {
    return new Date().toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
    })
}

export function LetterComposer({
    organizations,
    initialOrganizationId,
    initialLetterhead,
    initialReferenceNo,
    existingLetter,
}: LetterComposerProps) {
    const router = useRouter()
    const [isPending, startTransition] = useTransition()
    const [isSwitchingOrg, setIsSwitchingOrg] = useState(false)

    const [letterId, setLetterId] = useState<string | undefined>(existingLetter?.id)
    const [shareToken, setShareToken] = useState<string | null>(existingLetter?.shareToken || null)
    const [status, setStatus] = useState<"DRAFT" | "FINALIZED">(
        existingLetter?.status === "FINALIZED" ? "FINALIZED" : "DRAFT"
    )

    const [organizationId, setOrganizationId] = useState<string>(
        existingLetter?.organizationId || initialOrganizationId
    )
    const [letterhead, setLetterhead] = useState<LetterheadProfile>(
        existingLetter?.letterheadSnapshot || initialLetterhead
    )

    const [referenceNo, setReferenceNo] = useState<string>(
        existingLetter?.referenceNo ?? initialReferenceNo
    )
    const [letterDate, setLetterDate] = useState<string>(
        existingLetter?.letterDate ?? formatTodayDate()
    )
    const [hijriDate, setHijriDate] = useState<string>(existingLetter?.hijriDate ?? "")

    const [recipientName, setRecipientName] = useState<string>(existingLetter?.recipientName ?? "")
    const [recipientTitle, setRecipientTitle] = useState<string>(existingLetter?.recipientTitle ?? "")
    const [recipientAddress, setRecipientAddress] = useState<string>(
        existingLetter?.recipientAddress ?? ""
    )

    const [salutation, setSalutation] = useState<string>(
        existingLetter?.salutation ?? "Assalamu alaykum warahmatullahi wabarakatuh,"
    )
    const [subject, setSubject] = useState<string>(existingLetter?.subject ?? "")
    const [closing, setClosing] = useState<string>(
        existingLetter?.closing ?? "Wassalamu alaykum,"
    )

    // Dual Signatories (user can use 1 or both)
    const [useSecondSignatory, setUseSecondSignatory] = useState<boolean>(
        existingLetter?.useSecondSignatory ?? false
    )
    const [signatory1Name, setSignatory1Name] = useState<string>(
        existingLetter?.signatory1Name ?? initialLetterhead.defaultSignatory1Name ?? ""
    )
    const [signatory1Title, setSignatory1Title] = useState<string>(
        existingLetter?.signatory1Title ?? initialLetterhead.defaultSignatory1Title ?? ""
    )
    const [signatory1Image, setSignatory1Image] = useState<string>(
        existingLetter?.signatory1Image ?? initialLetterhead.defaultSignatory1Image ?? ""
    )

    const [signatory2Name, setSignatory2Name] = useState<string>(
        existingLetter?.signatory2Name ?? initialLetterhead.defaultSignatory2Name ?? ""
    )
    const [signatory2Title, setSignatory2Title] = useState<string>(
        existingLetter?.signatory2Title ?? initialLetterhead.defaultSignatory2Title ?? ""
    )
    const [signatory2Image, setSignatory2Image] = useState<string>(
        existingLetter?.signatory2Image ?? initialLetterhead.defaultSignatory2Image ?? ""
    )

    const [ccList, setCcList] = useState<string>(existingLetter?.ccList ?? "")

    // Share / Email Modal State
    const [copiedLink, setCopiedLink] = useState(false)
    const [emailDialogOpen, setEmailDialogOpen] = useState(false)
    const [emailRecipients, setEmailRecipients] = useState("")
    const [emailCoverNote, setEmailCoverNote] = useState("")
    const [sendingEmail, setSendingEmail] = useState(false)

    const editor = useEditor({
        extensions: [
            StarterKit.configure({
                heading: { levels: [2, 3] },
            }),
            Placeholder.configure({
                placeholder:
                    "Write the body of your official letter here... Use the toolbar above for bold, italic, headings, numbered/bulleted lists, and quotes.",
            }),
        ],
        content: existingLetter?.bodyHtml || "<p></p>",
        immediatelyRender: false,
        editorProps: {
            attributes: {
                class:
                    "prose prose-sm sm:prose-base max-w-none font-serif text-slate-900 min-h-[260px] focus:outline-none leading-relaxed",
            },
        },
    })

    const handleOrganizationChange = async (newOrgId: string) => {
        setOrganizationId(newOrgId)
        setIsSwitchingOrg(true)
        try {
            const [lhRes, nextRef] = await Promise.all([
                getLetterheadForOrganization(newOrgId),
                letterId ? Promise.resolve(referenceNo) : generateNextLetterReference(newOrgId),
            ])
            if (lhRes.success && lhRes.letterhead) {
                setLetterhead(lhRes.letterhead)
                if (!letterId) {
                    setReferenceNo(nextRef)
                    setSignatory1Name(lhRes.letterhead.defaultSignatory1Name || "")
                    setSignatory1Title(lhRes.letterhead.defaultSignatory1Title || "")
                    setSignatory1Image(lhRes.letterhead.defaultSignatory1Image || "")
                    setSignatory2Name(lhRes.letterhead.defaultSignatory2Name || "")
                    setSignatory2Title(lhRes.letterhead.defaultSignatory2Title || "")
                    setSignatory2Image(lhRes.letterhead.defaultSignatory2Image || "")
                }
                toast.success(`Switched letterhead to ${lhRes.letterhead.displayTitle}`)
            } else {
                toast.error(lhRes.error || "Failed to load jurisdiction letterhead")
            }
        } finally {
            setIsSwitchingOrg(false)
        }
    }

    const handleTemplateSelect = (templateKey: string) => {
        if (!templateKey) return
        const tpl = QUICK_LETTER_TEMPLATES.find((t) => t.key === templateKey)
        if (!tpl) return
        setSubject(tpl.subject)
        editor?.commands.setContent(tpl.bodyHtml)
        toast.info(`Loaded "${tpl.name}" template`)
    }

    const handleSignatureUpload = (
        file: File | null,
        setter: (dataUrl: string) => void
    ) => {
        if (!file) return
        if (!file.type.startsWith("image/")) {
            toast.error("Please select a PNG or JPG image for the signature.")
            return
        }
        if (file.size > 1024 * 1024) {
            toast.error("Signature image must be under 1 MB.")
            return
        }
        const reader = new FileReader()
        reader.onload = () => {
            if (typeof reader.result === "string") {
                setter(reader.result)
                toast.success("Signature image attached")
            }
        }
        reader.readAsDataURL(file)
    }

    const handleSave = (targetStatus: "DRAFT" | "FINALIZED") => {
        if (!subject.trim()) {
            toast.error("Please enter a Letter Subject / Heading before saving.")
            return
        }
        startTransition(async () => {
            const res = await saveOfficialLetter({
                id: letterId,
                organizationId,
                letterhead,
                referenceNo,
                letterDate,
                hijriDate,
                recipientName,
                recipientTitle,
                recipientAddress,
                salutation,
                subject,
                bodyHtml: editor?.getHTML() || "<p></p>",
                closing,
                useSecondSignatory,
                signatory1Name,
                signatory1Title,
                signatory1Image,
                signatory2Name,
                signatory2Title,
                signatory2Image,
                ccList,
                status: targetStatus,
            })

            if (!res.success) {
                toast.error(res.error || "Failed to save letter")
                return
            }

            setStatus(targetStatus)
            if (res.id) setLetterId(res.id)
            if (res.shareToken) setShareToken(res.shareToken)
            toast.success(
                targetStatus === "FINALIZED"
                    ? "Letter finalized! You can now export PDF, Word (.docx), print, or share."
                    : "Draft saved successfully."
            )

            if (!existingLetter && res.id) {
                router.replace(`/dashboard/letters/${res.id}`)
            }
        })
    }

    const handleCopyShareLink = async () => {
        if (!shareToken) {
            toast.error("Save the letter first to generate a shareable link.")
            return
        }
        const url = `${window.location.origin}/letters/view/${shareToken}`
        try {
            await navigator.clipboard.writeText(url)
            setCopiedLink(true)
            toast.success("Shareable read-only link copied to clipboard!")
            setTimeout(() => setCopiedLink(false), 2500)
        } catch {
            toast.info(url)
        }
    }

    const handleSendEmail = async () => {
        if (!letterId) {
            toast.error("Save the letter first before emailing.")
            return
        }
        if (!emailRecipients.trim()) {
            toast.error("Enter at least one recipient email address.")
            return
        }
        setSendingEmail(true)
        try {
            const res = await emailOfficialLetterAction(letterId, emailRecipients, emailCoverNote)
            if (!res.success) {
                toast.error(res.error || "Failed to send email")
            } else {
                toast.success(`Official letter emailed to ${res.count} recipient(s)!`)
                setEmailDialogOpen(false)
                setEmailRecipients("")
                setEmailCoverNote("")
            }
        } finally {
            setSendingEmail(false)
        }
    }

    const activeTheme = JURISDICTION_THEMES[letterhead.jurisdictionType] || JURISDICTION_THEMES.BRANCH

    return (
        <div className="space-y-4 pb-12">
            {/* Print-only cleanup */}
            <style>{`
                @media print {
                    body * { visibility: hidden; }
                    #tmc-letter-sheet, #tmc-letter-sheet * { visibility: visible; }
                    #tmc-letter-sheet {
                        position: absolute;
                        left: 0;
                        top: 0;
                        width: 100%;
                        box-shadow: none !important;
                        border: none !important;
                        margin: 0 !important;
                        padding: 12mm 14mm !important;
                    }
                    .no-print { display: none !important; }
                }
            `}</style>

            {/* Top Action & Export Bar */}
            <div className="no-print sticky top-0 z-20 bg-white/95 backdrop-blur border border-slate-200 rounded-xl px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <Link
                        href="/dashboard/letters"
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Archive
                    </Link>
                    <span className="text-slate-300">|</span>
                    <span
                        className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full text-white"
                        style={{ backgroundColor: activeTheme.accentHex }}
                    >
                        {activeTheme.label} Template
                    </span>
                    <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                            status === "FINALIZED"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                        }`}
                    >
                        {status === "FINALIZED" ? "Finalized" : "Draft"}
                    </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleSave("DRAFT")}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                        {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                        Save Draft
                    </button>
                    <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleSave("FINALIZED")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#009B4D] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                        {isPending ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Finalize Letter
                    </button>

                    {letterId && (
                        <>
                            <span className="hidden sm:inline text-slate-300">|</span>
                            <a
                                href={`/api/letters/${letterId}/pdf`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                            >
                                <Download className="h-3.5 w-3.5" />
                                PDF
                            </a>
                            <a
                                href={`/api/letters/${letterId}/docx`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                            >
                                <FileText className="h-3.5 w-3.5" />
                                Word (.docx)
                            </a>
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                <Printer className="h-3.5 w-3.5" />
                                Print
                            </button>
                            <button
                                type="button"
                                onClick={handleCopyShareLink}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                {copiedLink ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                    <Share2 className="h-3.5 w-3.5" />
                                )}
                                {copiedLink ? "Copied" : "Share Link"}
                            </button>
                            <button
                                type="button"
                                onClick={() => setEmailDialogOpen(true)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                            >
                                <Mail className="h-3.5 w-3.5" />
                                Email
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Main 2-Column Layout: Left Controls + Right Live A4 Letterhead Canvas */}
            <div className="grid grid-cols-1 xl:grid-cols-[320px_1fr] gap-5 items-start">
                {/* Left Sidebar: Jurisdiction, Template, Signatories */}
                <div className="no-print space-y-4">
                    {/* Jurisdiction Picker */}
                    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                Issuing Jurisdiction
                            </h3>
                            <Link
                                href={`/dashboard/letters/settings?orgId=${organizationId}`}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#009B4D] hover:underline"
                            >
                                <Settings2 className="h-3 w-3" />
                                Edit Letterhead
                            </Link>
                        </div>

                        {organizations.length > 1 ? (
                            <select
                                value={organizationId}
                                disabled={isSwitchingOrg}
                                onChange={(e) => handleOrganizationChange(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-[#009B4D] focus:outline-none"
                            >
                                {organizations.map((org) => (
                                    <option key={org.id} value={org.id}>
                                        {org.name} ({org.level.replace("_", " ")})
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-800">
                                {organizations[0]?.name || letterhead.displayTitle}
                            </div>
                        )}

                        <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Template Color Level
                            </label>
                            <div className="grid grid-cols-2 gap-1.5">
                                {JURISDICTION_ORDER.map((jt) => {
                                    const t = JURISDICTION_THEMES[jt]
                                    const active = letterhead.jurisdictionType === jt
                                    return (
                                        <button
                                            key={jt}
                                            type="button"
                                            onClick={() =>
                                                setLetterhead((prev) => ({
                                                    ...prev,
                                                    jurisdictionType: jt,
                                                }))
                                            }
                                            className={`flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-semibold transition ${
                                                active
                                                    ? "border-slate-900 bg-slate-900 text-white"
                                                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                            }`}
                                        >
                                            <span
                                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                                style={{ backgroundColor: t.accentHex }}
                                            />
                                            <span className="truncate">{t.label}</span>
                                        </button>
                                    )
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Quick-Start Letter Templates */}
                    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-2.5">
                        <div className="flex items-center gap-1.5">
                            <Sparkles className="h-3.5 w-3.5 text-[#009B4D]" />
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                Quick-Start Templates
                            </h3>
                        </div>
                        <select
                            defaultValue=""
                            onChange={(e) => {
                                handleTemplateSelect(e.target.value)
                                e.target.value = ""
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#009B4D] focus:outline-none"
                        >
                            <option value="">Insert a formal letter template...</option>
                            {QUICK_LETTER_TEMPLATES.map((tpl) => (
                                <option key={tpl.key} value={tpl.key}>
                                    {tpl.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Signatories Configuration (1 or 2) */}
                    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-4">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                                <Users className="h-3.5 w-3.5 text-[#009B4D]" />
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                    Signatories
                                </h3>
                            </div>
                            <span className="text-[11px] font-semibold text-slate-500">
                                {useSecondSignatory ? "Dual (2)" : "Single (1)"}
                            </span>
                        </div>

                        {/* Signatory 1 */}
                        <div className="space-y-2 rounded-lg bg-slate-50 p-3 border border-slate-200">
                            <p className="text-[11px] font-bold text-slate-700 uppercase">
                                Primary Signatory (Left)
                            </p>
                            <input
                                type="text"
                                placeholder="Full Name (e.g. Alhaji AbdulWasi'i...)"
                                value={signatory1Name}
                                onChange={(e) => setSignatory1Name(e.target.value)}
                                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[#009B4D] focus:outline-none"
                            />
                            <input
                                type="text"
                                placeholder="Title / Office (e.g. Amir / Wali / Coordinator)"
                                value={signatory1Title}
                                onChange={(e) => setSignatory1Title(e.target.value)}
                                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[#009B4D] focus:outline-none"
                            />
                            <div className="flex items-center gap-2 pt-1">
                                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                                    <Upload className="h-3 w-3" />
                                    {signatory1Image ? "Change Signature" : "Upload Signature"}
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        className="hidden"
                                        onChange={(e) =>
                                            handleSignatureUpload(
                                                e.target.files?.[0] || null,
                                                setSignatory1Image
                                            )
                                        }
                                    />
                                </label>
                                {signatory1Image && (
                                    <button
                                        type="button"
                                        onClick={() => setSignatory1Image("")}
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline"
                                    >
                                        <Trash2 className="h-3 w-3" />
                                        Remove
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Toggle Second Signatory */}
                        <label className="flex items-center gap-2.5 cursor-pointer select-none rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5">
                            <input
                                type="checkbox"
                                checked={useSecondSignatory}
                                onChange={(e) => setUseSecondSignatory(e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300 text-[#009B4D] focus:ring-[#009B4D]"
                            />
                            <div>
                                <p className="text-xs font-bold text-emerald-950">
                                    Include Second Signatory
                                </p>
                                <p className="text-[10.5px] text-emerald-800">
                                    e.g. Secretary / Co-Signatory on the right side
                                </p>
                            </div>
                        </label>

                        {/* Signatory 2 */}
                        {useSecondSignatory && (
                            <div className="space-y-2 rounded-lg bg-slate-50 p-3 border border-slate-200">
                                <p className="text-[11px] font-bold text-slate-700 uppercase">
                                    Second Signatory (Right)
                                </p>
                                <input
                                    type="text"
                                    placeholder="Full Name (e.g. Ustadh Ibrahim...)"
                                    value={signatory2Name}
                                    onChange={(e) => setSignatory2Name(e.target.value)}
                                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[#009B4D] focus:outline-none"
                                />
                                <input
                                    type="text"
                                    placeholder="Title / Office (e.g. Secretary General)"
                                    value={signatory2Title}
                                    onChange={(e) => setSignatory2Title(e.target.value)}
                                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[#009B4D] focus:outline-none"
                                />
                                <div className="flex items-center gap-2 pt-1">
                                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                                        <Upload className="h-3 w-3" />
                                        {signatory2Image ? "Change Signature" : "Upload Signature"}
                                        <input
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp"
                                            className="hidden"
                                            onChange={(e) =>
                                                handleSignatureUpload(
                                                    e.target.files?.[0] || null,
                                                    setSignatory2Image
                                                )
                                            }
                                        />
                                    </label>
                                    {signatory2Image && (
                                        <button
                                            type="button"
                                            onClick={() => setSignatory2Image("")}
                                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline"
                                        >
                                            <Trash2 className="h-3 w-3" />
                                            Remove
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Column: Word-Processing Toolbar + Live A4 Official Letterhead Sheet */}
                <div className="space-y-3">
                    {/* Word Processing Formatting Toolbar */}
                    {editor && (
                        <div className="no-print bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-sm flex flex-wrap items-center gap-1">
                            <ToolbarBtn
                                active={editor.isActive("bold")}
                                onClick={() => editor.chain().focus().toggleBold().run()}
                                title="Bold"
                            >
                                <Bold className="h-4 w-4" />
                            </ToolbarBtn>
                            <ToolbarBtn
                                active={editor.isActive("italic")}
                                onClick={() => editor.chain().focus().toggleItalic().run()}
                                title="Italic"
                            >
                                <Italic className="h-4 w-4" />
                            </ToolbarBtn>
                            <ToolbarBtn
                                active={editor.isActive("strike")}
                                onClick={() => editor.chain().focus().toggleStrike().run()}
                                title="Strikethrough"
                            >
                                <Strikethrough className="h-4 w-4" />
                            </ToolbarBtn>
                            <span className="mx-1 h-5 w-px bg-slate-200" />
                            <ToolbarBtn
                                active={editor.isActive("heading", { level: 2 })}
                                onClick={() =>
                                    editor.chain().focus().toggleHeading({ level: 2 }).run()
                                }
                                title="Section Heading (H2)"
                            >
                                <Heading2 className="h-4 w-4" />
                            </ToolbarBtn>
                            <ToolbarBtn
                                active={editor.isActive("heading", { level: 3 })}
                                onClick={() =>
                                    editor.chain().focus().toggleHeading({ level: 3 }).run()
                                }
                                title="Subheading (H3)"
                            >
                                <Heading3 className="h-4 w-4" />
                            </ToolbarBtn>
                            <span className="mx-1 h-5 w-px bg-slate-200" />
                            <ToolbarBtn
                                active={editor.isActive("bulletList")}
                                onClick={() => editor.chain().focus().toggleBulletList().run()}
                                title="Bullet List"
                            >
                                <List className="h-4 w-4" />
                            </ToolbarBtn>
                            <ToolbarBtn
                                active={editor.isActive("orderedList")}
                                onClick={() => editor.chain().focus().toggleOrderedList().run()}
                                title="Numbered List"
                            >
                                <ListOrdered className="h-4 w-4" />
                            </ToolbarBtn>
                            <ToolbarBtn
                                active={editor.isActive("blockquote")}
                                onClick={() => editor.chain().focus().toggleBlockquote().run()}
                                title="Quote Block"
                            >
                                <Quote className="h-4 w-4" />
                            </ToolbarBtn>
                            <ToolbarBtn
                                active={false}
                                onClick={() => editor.chain().focus().setHorizontalRule().run()}
                                title="Horizontal Divider"
                            >
                                <Minus className="h-4 w-4" />
                            </ToolbarBtn>
                            <span className="mx-1 h-5 w-px bg-slate-200" />
                            <ToolbarBtn
                                active={false}
                                onClick={() => editor.chain().focus().undo().run()}
                                title="Undo"
                            >
                                <Undo2 className="h-4 w-4" />
                            </ToolbarBtn>
                            <ToolbarBtn
                                active={false}
                                onClick={() => editor.chain().focus().redo().run()}
                                title="Redo"
                            >
                                <Redo2 className="h-4 w-4" />
                            </ToolbarBtn>
                        </div>
                    )}

                    {/* A4 Letterhead Paper Sheet */}
                    <div
                        id="tmc-letter-sheet"
                        className="mx-auto max-w-[820px] bg-white border border-slate-200 shadow-lg rounded-sm p-6 sm:p-10 min-h-[1040px] flex flex-col justify-between"
                    >
                        <div>
                            {/* Official Locked 3-Column TMC Letterhead Header */}
                            <TmcLetterheadHeader letterhead={letterhead} />

                            {/* Ref & Date Row */}
                            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-serif text-slate-800">
                                <div className="flex items-center gap-1.5">
                                    <span className="font-bold shrink-0">Our Ref:</span>
                                    <input
                                        type="text"
                                        value={referenceNo}
                                        onChange={(e) => setReferenceNo(e.target.value)}
                                        placeholder="TMC/LAG/2026/001"
                                        className="w-full border-b border-dashed border-slate-300 bg-transparent px-1 py-0.5 text-xs font-serif focus:border-[#009B4D] focus:outline-none"
                                    />
                                </div>
                                <div className="space-y-1 sm:text-right">
                                    <div className="flex items-center sm:justify-end gap-1.5">
                                        <span className="font-bold shrink-0">Date:</span>
                                        <input
                                            type="text"
                                            value={letterDate}
                                            onChange={(e) => setLetterDate(e.target.value)}
                                            placeholder="22 December 2026"
                                            className="w-44 border-b border-dashed border-slate-300 bg-transparent px-1 py-0.5 text-xs font-serif sm:text-right focus:border-[#009B4D] focus:outline-none"
                                        />
                                    </div>
                                    <div className="flex items-center sm:justify-end gap-1.5">
                                        <span className="text-slate-500 text-[11px] shrink-0">
                                            Hijri (optional):
                                        </span>
                                        <input
                                            type="text"
                                            value={hijriDate}
                                            onChange={(e) => setHijriDate(e.target.value)}
                                            placeholder="e.g. 22 Jumada II 1448 AH"
                                            className="w-44 border-b border-dashed border-slate-300 bg-transparent px-1 py-0.5 text-[11px] font-serif text-slate-600 sm:text-right focus:border-[#009B4D] focus:outline-none"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Recipient Block */}
                            <div className="mt-5 max-w-md space-y-1 font-serif">
                                <input
                                    type="text"
                                    value={recipientName}
                                    onChange={(e) => setRecipientName(e.target.value)}
                                    placeholder="Recipient Name (e.g. The Chairman / Alhaji...)"
                                    className="w-full border-b border-dashed border-transparent hover:border-slate-300 focus:border-[#009B4D] bg-transparent text-sm font-bold text-slate-900 py-0.5 focus:outline-none"
                                />
                                <input
                                    type="text"
                                    value={recipientTitle}
                                    onChange={(e) => setRecipientTitle(e.target.value)}
                                    placeholder="Recipient Title / Organization (optional)"
                                    className="w-full border-b border-dashed border-transparent hover:border-slate-300 focus:border-[#009B4D] bg-transparent text-xs text-slate-700 py-0.5 focus:outline-none"
                                />
                                <textarea
                                    rows={2}
                                    value={recipientAddress}
                                    onChange={(e) => setRecipientAddress(e.target.value)}
                                    placeholder="Recipient Address (optional)"
                                    className="w-full resize-none border-b border-dashed border-transparent hover:border-slate-300 focus:border-[#009B4D] bg-transparent text-xs text-slate-700 py-0.5 focus:outline-none"
                                />
                            </div>

                            {/* Salutation */}
                            <div className="mt-4">
                                <input
                                    type="text"
                                    value={salutation}
                                    onChange={(e) => setSalutation(e.target.value)}
                                    className="w-full border-b border-dashed border-transparent hover:border-slate-300 focus:border-[#009B4D] bg-transparent font-serif text-sm text-slate-900 py-0.5 focus:outline-none"
                                />
                            </div>

                            {/* Subject / Heading */}
                            <div className="mt-4">
                                <input
                                    type="text"
                                    value={subject}
                                    onChange={(e) => setSubject(e.target.value)}
                                    placeholder="LETTER SUBJECT / HEADING (REQUIRED)"
                                    className="w-full border-b-2 border-slate-900 bg-transparent font-serif text-sm sm:text-base font-extrabold uppercase tracking-wide text-slate-900 py-1 focus:border-[#009B4D] focus:outline-none"
                                />
                            </div>

                            {/* TipTap Rich Text Body */}
                            <div className="mt-4 rounded-md border border-dashed border-slate-200/80 p-2 sm:p-3 focus-within:border-[#009B4D]/60">
                                <EditorContent editor={editor} />
                            </div>

                            {/* Closing */}
                            <div className="mt-6">
                                <input
                                    type="text"
                                    value={closing}
                                    onChange={(e) => setClosing(e.target.value)}
                                    className="w-72 border-b border-dashed border-transparent hover:border-slate-300 focus:border-[#009B4D] bg-transparent font-serif text-sm text-slate-900 py-0.5 focus:outline-none"
                                />
                            </div>

                            {/* Signatories Block (Live 1 or 2 Preview) */}
                            <div
                                className={`mt-6 grid gap-8 font-serif ${
                                    useSecondSignatory ? "grid-cols-2" : "grid-cols-1 max-w-xs"
                                }`}
                            >
                                {/* Signatory 1 */}
                                <div>
                                    <div className="h-14 flex items-end pb-1">
                                        {signatory1Image ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                                src={signatory1Image}
                                                alt="Primary Signature"
                                                className="max-h-12 max-w-[150px] object-contain"
                                            />
                                        ) : (
                                            <span className="text-[10px] italic text-slate-400 no-print">
                                                (Signature space)
                                            </span>
                                        )}
                                    </div>
                                    <div className="border-t border-slate-700 pt-1.5">
                                        <p className="text-sm font-bold text-slate-900">
                                            {signatory1Name || "Primary Signatory Name"}
                                        </p>
                                        <p className="text-xs italic text-slate-600">
                                            {signatory1Title || "Official Title"}
                                        </p>
                                    </div>
                                </div>

                                {/* Signatory 2 (Optional) */}
                                {useSecondSignatory && (
                                    <div>
                                        <div className="h-14 flex items-end pb-1">
                                            {signatory2Image ? (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img
                                                    src={signatory2Image}
                                                    alt="Second Signature"
                                                    className="max-h-12 max-w-[150px] object-contain"
                                                />
                                            ) : (
                                                <span className="text-[10px] italic text-slate-400 no-print">
                                                    (Second signature space)
                                                </span>
                                            )}
                                        </div>
                                        <div className="border-t border-slate-700 pt-1.5">
                                            <p className="text-sm font-bold text-slate-900">
                                                {signatory2Name || "Second Signatory Name"}
                                            </p>
                                            <p className="text-xs italic text-slate-600">
                                                {signatory2Title || "Official Title"}
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Cc: Block */}
                            <div className="mt-6 flex items-center gap-2 font-serif text-xs text-slate-700">
                                <span className="font-bold shrink-0">Cc:</span>
                                <input
                                    type="text"
                                    value={ccList}
                                    onChange={(e) => setCcList(e.target.value)}
                                    placeholder="Optional copy list (e.g. National Secretariat, File)"
                                    className="w-full border-b border-dashed border-transparent hover:border-slate-300 focus:border-[#009B4D] bg-transparent py-0.5 focus:outline-none"
                                />
                            </div>
                        </div>

                        {/* Subtle Footer */}
                        <div className="mt-10 pt-3 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-400 font-sans">
                            <span>
                                {letterhead.displayTitle} — The Muslim Congress (TMC)
                            </span>
                            <span>
                                {[letterhead.email, letterhead.website].filter(Boolean).join(" • ") ||
                                    "tmcng.net"}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Email Letter Modal */}
            {emailDialogOpen && (
                <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-bold text-slate-900">
                                Email Official Letter
                            </h3>
                            <button
                                type="button"
                                onClick={() => setEmailDialogOpen(false)}
                                className="text-slate-400 hover:text-slate-600"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="space-y-3">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                    Recipient Email(s) (comma-separated)
                                </label>
                                <input
                                    type="text"
                                    value={emailRecipients}
                                    onChange={(e) => setEmailRecipients(e.target.value)}
                                    placeholder="recipient1@example.com, recipient2@example.com"
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#009B4D] focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                    Optional Cover Note
                                </label>
                                <textarea
                                    rows={3}
                                    value={emailCoverNote}
                                    onChange={(e) => setEmailCoverNote(e.target.value)}
                                    placeholder="Assalamu alaykum, please find our official correspondence attached/below..."
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#009B4D] focus:outline-none"
                                />
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setEmailDialogOpen(false)}
                                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={sendingEmail}
                                onClick={handleSendEmail}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#009B4D] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                                {sendingEmail ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <Mail className="h-3.5 w-3.5" />
                                )}
                                Send Email
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

function ToolbarBtn({
    active,
    onClick,
    title,
    children,
}: {
    active: boolean
    onClick: () => void
    title: string
    children: React.ReactNode
}) {
    return (
        <button
            type="button"
            title={title}
            onClick={onClick}
            className={`rounded-md p-1.5 transition ${
                active
                    ? "bg-[#009B4D] text-white"
                    : "text-slate-700 hover:bg-slate-100"
            }`}
        >
            {children}
        </button>
    )
}
