import { getOfficialLetterByShareToken } from "@/lib/actions/letters"
import { TmcLetterheadHeader } from "@/components/letters/tmc-letterhead-header"
import { PrintButton } from "@/components/programmes/print-button"
import { Button } from "@/components/ui/button"
import { Download, FileText } from "lucide-react"
import { notFound } from "next/navigation"
import type { LetterheadProfile } from "@/lib/letterhead-templates"

export const dynamic = "force-dynamic"

export default async function PublicOfficialLetterViewPage({
    params,
}: {
    params: Promise<{ token: string }>
}) {
    const { token } = await params
    const letter = await getOfficialLetterByShareToken(token)
    if (!letter) return notFound()

    const lh = (letter.letterheadSnapshot as LetterheadProfile | null) || {
        organizationId: letter.organizationId,
        jurisdictionType: (letter.jurisdictionType as any) || "BRANCH",
        displayTitle: "THE MUSLIM CONGRESS",
        bismillahText: "In the name of Allah, The Beneficent, The Merciful",
        mottoText: "Motto: Intansurullah Yansur'kum",
        addressLine1: "",
        addressLine2: "",
        phoneNumbers: "",
        email: "",
        website: "",
        defaultSignatory1Name: "",
        defaultSignatory1Title: "",
        defaultSignatory1Image: "",
        defaultSignatory2Name: "",
        defaultSignatory2Title: "",
        defaultSignatory2Image: "",
    }

    return (
        <div className="min-h-screen bg-slate-100 py-8 px-4 print:bg-white print:p-0">
            <style
                dangerouslySetInnerHTML={{
                    __html: `
                @media print {
                    @page { size: A4 portrait; margin: 14mm; }
                    body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; background: white !important; }
                    .no-print { display: none !important; }
                }
            `,
                }}
            />

            {/* Top Action Bar */}
            <div className="max-w-[210mm] mx-auto mb-4 flex flex-wrap items-center justify-end gap-2 no-print">
                <Button variant="outline" size="sm" asChild className="bg-white">
                    <a href={`/api/letters/${letter.id}/pdf?token=${encodeURIComponent(token)}`}>
                        <Download className="w-4 h-4 mr-1.5 text-red-600" />
                        Download PDF
                    </a>
                </Button>
                <Button variant="outline" size="sm" asChild className="bg-white">
                    <a href={`/api/letters/${letter.id}/docx?token=${encodeURIComponent(token)}`}>
                        <FileText className="w-4 h-4 mr-1.5 text-blue-600" />
                        Download Word (.docx)
                    </a>
                </Button>
                <PrintButton label="Print Letter" />
            </div>

            {/* A4 Official Letter Canvas */}
            <div className="max-w-[210mm] min-h-[297mm] mx-auto bg-white shadow-xl border border-slate-200 p-8 sm:p-12 print:shadow-none print:border-none print:p-0 font-serif text-slate-900">
                <TmcLetterheadHeader letterhead={lh} />

                <div className="mt-6 flex flex-wrap justify-between gap-2 text-sm font-bold">
                    <div>{letter.referenceNo ? `Our Ref: ${letter.referenceNo}` : ""}</div>
                    <div className="text-right">
                        <div>{letter.letterDate || ""}</div>
                        {letter.hijriDate && <div className="font-normal italic text-xs text-slate-600">{letter.hijriDate}</div>}
                    </div>
                </div>

                {(letter.recipientName || letter.recipientTitle || letter.recipientAddress) && (
                    <div className="mt-5 text-sm leading-relaxed">
                        {letter.recipientName && <p className="font-bold">{letter.recipientName}</p>}
                        {letter.recipientTitle && <p>{letter.recipientTitle}</p>}
                        {letter.recipientAddress && <p className="whitespace-pre-line">{letter.recipientAddress}</p>}
                    </div>
                )}

                {letter.salutation && <p className="mt-5 text-sm">{letter.salutation}</p>}

                <h2 className="mt-4 text-base font-bold uppercase underline tracking-wide">{letter.subject}</h2>

                <div
                    className="mt-4 prose prose-sm sm:prose-base max-w-none font-serif text-slate-900 leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: letter.bodyHtml || "" }}
                />

                {letter.closing && <p className="mt-6 text-sm">{letter.closing}</p>}

                {/* Dual Signatory Block */}
                <div className={`mt-10 grid gap-8 ${letter.useSecondSignatory ? "grid-cols-2" : "grid-cols-1"}`}>
                    <div className="max-w-[240px]">
                        {letter.signatory1Image && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={letter.signatory1Image} alt="Signature 1" className="h-14 object-contain mb-1" />
                        )}
                        <div className="border-t border-slate-600 pt-1">
                            <p className="font-bold text-sm">{letter.signatory1Name || ""}</p>
                            <p className="italic text-xs text-slate-600">{letter.signatory1Title || ""}</p>
                        </div>
                    </div>

                    {letter.useSecondSignatory && (
                        <div className="max-w-[240px]">
                            {letter.signatory2Image && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={letter.signatory2Image} alt="Signature 2" className="h-14 object-contain mb-1" />
                            )}
                            <div className="border-t border-slate-600 pt-1">
                                <p className="font-bold text-sm">{letter.signatory2Name || ""}</p>
                                <p className="italic text-xs text-slate-600">{letter.signatory2Title || ""}</p>
                            </div>
                        </div>
                    )}
                </div>

                {letter.ccList?.trim() && (
                    <div className="mt-8 text-xs text-slate-700 whitespace-pre-line">
                        <strong>Cc:</strong> {letter.ccList}
                    </div>
                )}
            </div>
        </div>
    )
}
