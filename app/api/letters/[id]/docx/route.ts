import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { officialLetters } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import { canAccessOfficialLetter } from "@/lib/letters-auth"
// @ts-ignore html-to-docx has no bundled type declarations
import HTMLtoDOCX from "html-to-docx"
import sharp from "sharp"
import path from "path"
import { promises as fs } from "fs"
import {
    buildTmcMonogramSvg,
    getJurisdictionTheme,
    TMC_GREEN_HEX,
    type LetterheadProfile,
} from "@/lib/letterhead-templates"

async function loadLocalLogoBase64(): Promise<string> {
    try {
        const buf = await fs.readFile(path.join(process.cwd(), "public", "images", "logo.png"))
        return `data:image/png;base64,${buf.toString("base64")}`
    } catch {
        return ""
    }
}

async function renderMonogramPngBase64(accentHex: string): Promise<string> {
    try {
        const svg = buildTmcMonogramSvg(accentHex)
        const pngBuf = await sharp(Buffer.from(svg)).resize(180, 165).png().toBuffer()
        return `data:image/png;base64,${pngBuf.toString("base64")}`
    } catch {
        return ""
    }
}

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params
        const [letter] = await db
            .select()
            .from(officialLetters)
            .where(eq(officialLetters.id, id))
            .limit(1)

        if (!letter) {
            return new NextResponse("Letter not found", { status: 404 })
        }

        const token = req.nextUrl.searchParams.get("token")
        const allowed = await canAccessOfficialLetter(letter, token)
        if (!allowed) {
            return new NextResponse("Unauthorized", { status: 403 })
        }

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

        const theme = getJurisdictionTheme(lh.jurisdictionType)
        const [logoB64, monogramB64] = await Promise.all([
            loadLocalLogoBase64(),
            renderMonogramPngBase64(theme.accentHex),
        ])

        const addressLine2Full = [
            lh.addressLine2,
            lh.phoneNumbers ? `${lh.addressLine2 ? "Tel: " : ""}${lh.phoneNumbers}` : "",
        ]
            .filter(Boolean)
            .join("  ")

        const sig1Html = `
            <td style="width: 50%; vertical-align: bottom; padding-top: 24px;">
                ${letter.signatory1Image ? `<img src="${letter.signatory1Image}" width="110" height="45" /><br/>` : "<br/><br/>"}
                <p style="margin: 0; border-top: 1px solid #475569; width: 200px; padding-top: 4px; font-weight: bold;">${letter.signatory1Name || ""}</p>
                <p style="margin: 0; font-style: italic; font-size: 10pt; color: #334155;">${letter.signatory1Title || ""}</p>
            </td>
        `

        const sig2Html = letter.useSecondSignatory
            ? `
            <td style="width: 50%; vertical-align: bottom; padding-top: 24px; text-align: left;">
                ${letter.signatory2Image ? `<img src="${letter.signatory2Image}" width="110" height="45" /><br/>` : "<br/><br/>"}
                <p style="margin: 0; border-top: 1px solid #475569; width: 200px; padding-top: 4px; font-weight: bold;">${letter.signatory2Name || ""}</p>
                <p style="margin: 0; font-style: italic; font-size: 10pt; color: #334155;">${letter.signatory2Title || ""}</p>
            </td>
        `
            : `<td style="width: 50%;"></td>`

        const fullHtml = `
            <!DOCTYPE html>
            <html>
            <head><meta charset="utf-8" /></head>
            <body style="font-family: 'Times New Roman', Georgia, serif; font-size: 11.5pt; color: #0f172a; line-height: 1.5;">
                <table style="width: 100%; border-collapse: collapse; border-bottom: 3px solid ${TMC_GREEN_HEX}; padding-bottom: 8px; margin-bottom: 16px;">
                    <tr>
                        <td style="width: 15%; text-align: center; vertical-align: middle;">
                            ${logoB64 ? `<img src="${logoB64}" width="78" height="78" />` : ""}
                        </td>
                        <td style="width: 70%; text-align: center; vertical-align: middle;">
                            <p style="margin: 0; font-size: 9.5pt; font-weight: bold;">${lh.bismillahText || "In the name of Allah, The Beneficent, The Merciful"}</p>
                            <p style="margin: 2px 0 0 0; font-size: 19pt; font-weight: bold; color: ${TMC_GREEN_HEX};">THE MUSLIM CONGRESS</p>
                            <p style="margin: 2px 0 0 0; font-size: 13pt; font-weight: bold; color: ${theme.accentHex};">${(lh.displayTitle || theme.sampleTitle).toUpperCase()}</p>
                            <p style="margin: 2px 0 0 0; font-size: 9.5pt; font-weight: bold; font-style: italic;">${lh.mottoText || "Motto: Intansurullah Yansur'kum"}</p>
                            ${lh.addressLine1 ? `<p style="margin: 2px 0 0 0; font-size: 8.5pt;">${lh.addressLine1}</p>` : ""}
                            ${addressLine2Full ? `<p style="margin: 1px 0 6px 0; font-size: 8.5pt; font-weight: bold;">${addressLine2Full}</p>` : ""}
                        </td>
                        <td style="width: 15%; text-align: center; vertical-align: middle;">
                            ${monogramB64 ? `<img src="${monogramB64}" width="80" height="74" />` : ""}
                        </td>
                    </tr>
                </table>

                <table style="width: 100%; border-collapse: collapse; margin-bottom: 14px;">
                    <tr>
                        <td style="font-weight: bold; font-size: 10.5pt;">${letter.referenceNo ? `Our Ref: ${letter.referenceNo}` : ""}</td>
                        <td style="text-align: right; font-weight: bold; font-size: 10.5pt;">
                            ${letter.letterDate || ""}
                            ${letter.hijriDate ? `<br/><span style="font-weight: normal; font-style: italic; font-size: 9.5pt;">${letter.hijriDate}</span>` : ""}
                        </td>
                    </tr>
                </table>

                ${
                    letter.recipientName || letter.recipientTitle || letter.recipientAddress
                        ? `<p style="margin-bottom: 12px;">
                            ${letter.recipientName ? `<strong>${letter.recipientName}</strong><br/>` : ""}
                            ${letter.recipientTitle ? `${letter.recipientTitle}<br/>` : ""}
                            ${letter.recipientAddress ? letter.recipientAddress.replace(/\n/g, "<br/>") : ""}
                          </p>`
                        : ""
                }

                ${letter.salutation ? `<p>${letter.salutation}</p>` : ""}

                <p style="font-weight: bold; text-decoration: underline; text-transform: uppercase; font-size: 12pt; margin: 12px 0;">
                    ${letter.subject}
                </p>

                <div>${letter.bodyHtml || ""}</div>

                ${letter.closing ? `<p style="margin-top: 18px;">${letter.closing}</p>` : ""}

                <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
                    <tr>
                        ${sig1Html}
                        ${sig2Html}
                    </tr>
                </table>

                ${
                    letter.ccList?.trim()
                        ? `<p style="margin-top: 18px; font-size: 9.5pt;"><strong>Cc:</strong> ${letter.ccList.replace(/\n/g, "<br/>")}</p>`
                        : ""
                }
            </body>
            </html>
        `

        const docxBuffer = await HTMLtoDOCX(fullHtml, null, {
            table: { row: { cantSplit: true } },
            footer: false,
            pageNumber: false,
            margins: { top: 720, right: 900, bottom: 720, left: 900 },
        })

        const safeName = (letter.referenceNo || letter.subject || "TMC_Letter")
            .replace(/[^a-zA-Z0-9_-]+/g, "_")
            .slice(0, 60)

        return new NextResponse(new Uint8Array(docxBuffer as Buffer), {
            status: 200,
            headers: {
                "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                "Content-Disposition": `attachment; filename="${safeName}.docx"`,
            },
        })
    } catch (error: any) {
        console.error("Letter DOCX export error:", error)
        return new NextResponse(error?.message || "Failed to generate Word document", { status: 500 })
    }
}
