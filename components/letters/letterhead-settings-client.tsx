"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { ArrowLeft, Save, Upload, Trash2, Loader2, PenSquare } from "lucide-react"
import { toast } from "sonner"
import { TmcLetterheadHeader } from "@/components/letters/tmc-letterhead-header"
import {
    JURISDICTION_THEMES,
    JURISDICTION_ORDER,
    type JurisdictionTemplateType,
    type LetterheadProfile,
} from "@/lib/letterhead-templates"
import {
    getLetterheadForOrganization,
    saveOrganizationLetterhead,
} from "@/lib/actions/letters"

interface OrgOption {
    id: string
    name: string
    level: string
}

interface LetterheadSettingsClientProps {
    organizations: OrgOption[]
    initialOrganizationId: string
    initialLetterhead: LetterheadProfile
}

export function LetterheadSettingsClient({
    organizations,
    initialOrganizationId,
    initialLetterhead,
}: LetterheadSettingsClientProps) {
    const [isPending, startTransition] = useTransition()
    const [loadingOrg, setLoadingOrg] = useState(false)
    const [organizationId, setOrganizationId] = useState(initialOrganizationId)
    const [form, setForm] = useState<LetterheadProfile>(initialLetterhead)

    const handleOrgSwitch = async (newOrgId: string) => {
        setOrganizationId(newOrgId)
        setLoadingOrg(true)
        try {
            const res = await getLetterheadForOrganization(newOrgId)
            if (res.success && res.letterhead) {
                setForm(res.letterhead)
            } else {
                toast.error(res.error || "Failed to load letterhead")
            }
        } finally {
            setLoadingOrg(false)
        }
    }

    const handleSigUpload = (
        file: File | null,
        field: "defaultSignatory1Image" | "defaultSignatory2Image"
    ) => {
        if (!file) return
        if (!file.type.startsWith("image/")) {
            toast.error("Please select a PNG or JPG image.")
            return
        }
        if (file.size > 1024 * 1024) {
            toast.error("Signature image must be under 1 MB.")
            return
        }
        const reader = new FileReader()
        reader.onload = () => {
            if (typeof reader.result === "string") {
                setForm((prev) => ({ ...prev, [field]: reader.result as string }))
                toast.success("Default signature image loaded")
            }
        }
        reader.readAsDataURL(file)
    }

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault()
        startTransition(async () => {
            const res = await saveOrganizationLetterhead({
                ...form,
                organizationId,
            })
            if (!res.success) {
                toast.error(res.error || "Failed to save letterhead settings")
            } else {
                toast.success("Jurisdiction letterhead saved! All new letters will use these details.")
            }
        })
    }

    return (
        <div className="space-y-6 pb-12">
            {/* Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <Link
                        href="/dashboard/letters"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-1"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Back to Official Letters
                    </Link>
                    <h1 className="text-2xl font-bold text-slate-900">
                        Jurisdiction Letterhead Settings
                    </h1>
                    <p className="text-sm text-slate-600">
                        Customize your jurisdiction&apos;s address, phone numbers, template level color, and default signatories. The official TMC header structure stays locked.
                    </p>
                </div>

                <Link
                    href={`/dashboard/letters/new?orgId=${organizationId}`}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#009B4D] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                    <PenSquare className="h-4 w-4" />
                    Write Letter with This Template
                </Link>
            </div>

            {/* Live Letterhead Preview Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-8 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Live Official Letterhead Preview
                    </span>
                    <span
                        className="text-xs font-bold px-2.5 py-1 rounded-full text-white"
                        style={{
                            backgroundColor:
                                JURISDICTION_THEMES[form.jurisdictionType]?.accentHex || "#0099CC",
                        }}
                    >
                        {JURISDICTION_THEMES[form.jurisdictionType]?.label || "Branch"} Accent
                    </span>
                </div>
                <div className="mx-auto max-w-[780px] border border-dashed border-slate-200 p-4 sm:p-6 bg-white">
                    <TmcLetterheadHeader letterhead={form} />
                </div>
            </div>

            {/* Settings Form */}
            <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Left: Jurisdiction Identity & Contact Details */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 border-b pb-2">
                        1. Jurisdiction Identity &amp; Header Details
                    </h2>

                    {organizations.length > 1 && (
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Select Jurisdiction / Organization
                            </label>
                            <select
                                value={organizationId}
                                disabled={loadingOrg}
                                onChange={(e) => handleOrgSwitch(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-[#009B4D] focus:outline-none"
                            >
                                {organizations.map((org) => (
                                    <option key={org.id} value={org.id}>
                                        {org.name} ({org.level.replace("_", " ")})
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Official Jurisdiction Template (Sets Title &amp; Monogram Frame Color)
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {JURISDICTION_ORDER.map((jt) => {
                                const t = JURISDICTION_THEMES[jt]
                                const active = form.jurisdictionType === jt
                                return (
                                    <button
                                        key={jt}
                                        type="button"
                                        onClick={() =>
                                            setForm((prev) => ({
                                                ...prev,
                                                jurisdictionType: jt,
                                            }))
                                        }
                                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                                            active
                                                ? "border-slate-900 bg-slate-900 text-white"
                                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                        }`}
                                    >
                                        <span
                                            className="h-3 w-3 rounded-full shrink-0"
                                            style={{ backgroundColor: t.accentHex }}
                                        />
                                        <span className="truncate">{t.label}</span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Jurisdiction Display Title (Printed in Accent Color) *
                        </label>
                        <input
                            type="text"
                            required
                            value={form.displayTitle}
                            onChange={(e) =>
                                setForm((prev) => ({ ...prev, displayTitle: e.target.value }))
                            }
                            placeholder="e.g. LAGOS STATE / SHOMOLU LOCAL GOVERNMENT / OGIJO BRANCH"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold uppercase focus:border-[#009B4D] focus:outline-none"
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Bismillah Line
                            </label>
                            <input
                                type="text"
                                value={form.bismillahText}
                                onChange={(e) =>
                                    setForm((prev) => ({ ...prev, bismillahText: e.target.value }))
                                }
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#009B4D] focus:outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Motto Line
                            </label>
                            <input
                                type="text"
                                value={form.mottoText}
                                onChange={(e) =>
                                    setForm((prev) => ({ ...prev, mottoText: e.target.value }))
                                }
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#009B4D] focus:outline-none"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Secretariat Street Address (Line 1)
                        </label>
                        <input
                            type="text"
                            value={form.addressLine1}
                            onChange={(e) =>
                                setForm((prev) => ({ ...prev, addressLine1: e.target.value }))
                            }
                            placeholder="e.g. 1, Thanni Olodo Street, Off Moshood Abiola Way, Jibowu, Yaba, Lagos"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#009B4D] focus:outline-none"
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                P.O. Box / Address Line 2 (Optional)
                            </label>
                            <input
                                type="text"
                                value={form.addressLine2}
                                onChange={(e) =>
                                    setForm((prev) => ({ ...prev, addressLine2: e.target.value }))
                                }
                                placeholder="e.g. P.O.Box: Unilag 1232 Akoka."
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#009B4D] focus:outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Telephone Numbers
                            </label>
                            <input
                                type="text"
                                value={form.phoneNumbers}
                                onChange={(e) =>
                                    setForm((prev) => ({ ...prev, phoneNumbers: e.target.value }))
                                }
                                placeholder="e.g. 08023462555, 08023339976"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#009B4D] focus:outline-none"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Official Email (Footer)
                            </label>
                            <input
                                type="email"
                                value={form.email}
                                onChange={(e) =>
                                    setForm((prev) => ({ ...prev, email: e.target.value }))
                                }
                                placeholder="e.g. secretariat@tmcng.net"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#009B4D] focus:outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Website (Footer)
                            </label>
                            <input
                                type="text"
                                value={form.website}
                                onChange={(e) =>
                                    setForm((prev) => ({ ...prev, website: e.target.value }))
                                }
                                placeholder="https://tmcng.net"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#009B4D] focus:outline-none"
                            />
                        </div>
                    </div>
                </div>

                {/* Right: Default Dual Signatories */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-5 flex flex-col justify-between">
                    <div className="space-y-4">
                        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 border-b pb-2">
                            2. Default Signatories (Pre-filled on New Letters)
                        </h2>
                        <p className="text-xs text-slate-500">
                            Officials can choose to sign with just Signatory 1 or both Signatory 1 &amp; Signatory 2 when composing any letter.
                        </p>

                        {/* Default Signatory 1 */}
                        <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-3">
                            <p className="text-xs font-bold uppercase text-slate-700">
                                Default Primary Signatory (Left — e.g. Amir / Wali / Wakil)
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <input
                                    type="text"
                                    placeholder="Full Name"
                                    value={form.defaultSignatory1Name}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            defaultSignatory1Name: e.target.value,
                                        }))
                                    }
                                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-[#009B4D] focus:outline-none"
                                />
                                <input
                                    type="text"
                                    placeholder="Office / Title"
                                    value={form.defaultSignatory1Title}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            defaultSignatory1Title: e.target.value,
                                        }))
                                    }
                                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-[#009B4D] focus:outline-none"
                                />
                            </div>
                            <div className="flex items-center gap-3">
                                {form.defaultSignatory1Image && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={form.defaultSignatory1Image}
                                        alt="Default Signature 1"
                                        className="h-10 max-w-[130px] object-contain border rounded bg-white p-1"
                                    />
                                )}
                                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                                    <Upload className="h-3.5 w-3.5" />
                                    {form.defaultSignatory1Image ? "Replace Signature" : "Upload Signature PNG"}
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        className="hidden"
                                        onChange={(e) =>
                                            handleSigUpload(
                                                e.target.files?.[0] || null,
                                                "defaultSignatory1Image"
                                            )
                                        }
                                    />
                                </label>
                                {form.defaultSignatory1Image && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setForm((prev) => ({
                                                ...prev,
                                                defaultSignatory1Image: "",
                                            }))
                                        }
                                        className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        Remove
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Default Signatory 2 */}
                        <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-3">
                            <p className="text-xs font-bold uppercase text-slate-700">
                                Default Second Signatory (Right — e.g. Secretary General / Secretary)
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <input
                                    type="text"
                                    placeholder="Full Name"
                                    value={form.defaultSignatory2Name}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            defaultSignatory2Name: e.target.value,
                                        }))
                                    }
                                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-[#009B4D] focus:outline-none"
                                />
                                <input
                                    type="text"
                                    placeholder="Office / Title"
                                    value={form.defaultSignatory2Title}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            defaultSignatory2Title: e.target.value,
                                        }))
                                    }
                                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-[#009B4D] focus:outline-none"
                                />
                            </div>
                            <div className="flex items-center gap-3">
                                {form.defaultSignatory2Image && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={form.defaultSignatory2Image}
                                        alt="Default Signature 2"
                                        className="h-10 max-w-[130px] object-contain border rounded bg-white p-1"
                                    />
                                )}
                                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                                    <Upload className="h-3.5 w-3.5" />
                                    {form.defaultSignatory2Image ? "Replace Signature" : "Upload Signature PNG"}
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        className="hidden"
                                        onChange={(e) =>
                                            handleSigUpload(
                                                e.target.files?.[0] || null,
                                                "defaultSignatory2Image"
                                            )
                                        }
                                    />
                                </label>
                                {form.defaultSignatory2Image && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setForm((prev) => ({
                                                ...prev,
                                                defaultSignatory2Image: "",
                                            }))
                                        }
                                        className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        Remove
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="pt-4 border-t flex justify-end">
                        <button
                            type="submit"
                            disabled={isPending}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#009B4D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                            {isPending ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Save className="h-4 w-4" />
                            )}
                            Save Jurisdiction Letterhead
                        </button>
                    </div>
                </div>
            </form>
        </div>
    )
}
