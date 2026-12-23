import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { officialLetters } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import { canAccessOfficialLetter } from "@/lib/letters-auth"
import { jsPDF } from "jspdf"
import sharp from "sharp"
import path from "path"
import { promises as fs } from "fs"
import {
    buildTmcMonogramSvg,
    getJurisdictionTheme,
    TMC_GREEN_RGB,
    type LetterheadProfile,
} from "@/lib/letterhead-templates"

function decodeEntities(str: string): string {
    return str
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
}

interface ParsedBlock {
    kind: "heading" | "paragraph" | "bullet" | "ordered"
    text: string
    index?: number
}

function parseBodyHtmlToBlocks(html: string): ParsedBlock[] {
    const blocks: ParsedBlock[] = []
    if (!html) return blocks

    // Normalize line breaks and split block tags
    const cleaned = html
        .replace(/\r?\n/g, " ")
        .replace(/<br\s*\/?>/gi, "\n")

    const tokenRegex = /<(h[1-4]|p|li|blockquote)[^>]*>([\s\S]*?)<\/\1>/gi
    let match: RegExpExecArray | null
    let liCounter = 0

    while ((match = tokenRegex.exec(cleaned)) !== null) {
        const tag = match[1].toLowerCase()
        const inner = decodeEntities(match[2].replace(/<[^>]+>/g, "")).trim()
        if (!inner) continue

        if (tag.startsWith("h")) {
            liCounter = 0
            blocks.push({ kind: "heading", text: inner })
        } else if (tag === "li") {
            liCounter++
            blocks.push({ kind: "bullet", text: inner, index: liCounter })
        } else {
            liCounter = 0
            blocks.push({ kind: "paragraph", text: inner })
        }
    }

    if (blocks.length === 0) {
        const plain = decodeEntities(cleaned.replace(/<[^>]+>/g, "")).trim()
        if (plain) blocks.push({ kind: "paragraph", text: plain })
    }
    return blocks
}

async function loadLocalLogoBase64(): Promise<string | null> {
    try {
        const buf = await fs.readFile(path.join(process.cwd(), "public", "images", "logo.png"))
        return `data:image/png;base64,${buf.toString("base64")}`
    } catch {
        return null
    }
}

async function renderMonogramPngBase64(accentHex: string): Promise<string | null> {
    try {
        const svg = buildTmcMonogramSvg(accentHex)
        const pngBuf = await sharp(Buffer.from(svg)).resize(240, 220).png().toBuffer()
        return `data:image/png;base64,${pngBuf.toString("base64")}`
    } catch {
        return null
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
        const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
        const pageW = 210
        const pageH = 297
        const margin = 16
        const contentW = pageW - margin * 2

        const [logoB64, monogramB64] = await Promise.all([
            loadLocalLogoBase64(),
            renderMonogramPngBase64(theme.accentHex),
        ])

        // ===== 3-COLUMN TMC LETTERHEAD HEADER =====
        if (logoB64) {
            doc.addImage(logoB64, "PNG", margin, 11, 24, 24)
        }
        if (monogramB64) {
            doc.addImage(monogramB64, "PNG", pageW - margin - 25, 11, 25, 23)
        }

        const centerX = pageW / 2
        doc.setFont("times", "bold")
        doc.setFontSize(9.5)
        doc.setTextColor(15, 23, 42)
        doc.text(lh.bismillahText || "In the name of Allah, The Beneficent, The Merciful", centerX, 14.5, { align: "center" })

        doc.setFont("times", "bold")
        doc.setFontSize(20)
        doc.setTextColor(...TMC_GREEN_RGB)
        doc.text("THE MUSLIM CONGRESS", centerX, 22, { align: "center" })

        doc.setFont("times", "bold")
        doc.setFontSize(13.5)
        doc.setTextColor(...theme.accentRgb)
        doc.text((lh.displayTitle || theme.sampleTitle).toUpperCase(), centerX, 27.8, { align: "center" })

        doc.setFont("times", "bolditalic")
        doc.setFontSize(9.5)
        doc.setTextColor(15, 23, 42)
        doc.text(lh.mottoText || "Motto: Intansurullah Yansur'kum", centerX, 32.3, { align: "center" })

        let headerBottomY = 36
        doc.setFont("times", "normal")
        doc.setFontSize(8.2)
        doc.setTextColor(30, 41, 59)
        if (lh.addressLine1) {
            doc.text(lh.addressLine1, centerX, headerBottomY, { align: "center", maxWidth: contentW - 56 })
            headerBottomY += 3.8
        }
        const line2 = [lh.addressLine2, lh.phoneNumbers ? `${lh.addressLine2 ? "Tel: " : ""}${lh.phoneNumbers}` : ""]
            .filter(Boolean)
            .join("   ")
        if (line2) {
            doc.setFont("times", "bold")
            doc.text(line2, centerX, headerBottomY, { align: "center", maxWidth: contentW - 56 })
            headerBottomY += 3.5
        }

        // Solid TMC Green horizontal divider bar
        const dividerY = Math.max(41, headerBottomY + 1)
        doc.setFillColor(...TMC_GREEN_RGB)
        doc.rect(margin, dividerY, contentW, 1.3, "F")

        let y = dividerY + 8
        const ensureSpace = (needed: number) => {
            if (y + needed > pageH - 18) {
                doc.addPage()
                y = 20
            }
        }

        // ===== REF & DATE ROW =====
        doc.setFont("times", "bold")
        doc.setFontSize(10.5)
        doc.setTextColor(15, 23, 42)
        if (letter.referenceNo) {
            doc.text(`Our Ref: ${letter.referenceNo}`, margin, y)
        }
        const dateParts = [letter.letterDate, letter.hijriDate].filter(Boolean)
        if (dateParts.length > 0) {
            doc.text(dateParts[0]!, pageW - margin, y, { align: "right" })
            if (dateParts[1]) {
                doc.setFont("times", "italic")
                doc.setFontSize(9.5)
                doc.text(dateParts[1], pageW - margin, y + 4.5, { align: "right" })
            }
        }
        y += dateParts.length > 1 ? 11 : 8

        // ===== RECIPIENT BLOCK =====
        if (letter.recipientName || letter.recipientTitle || letter.recipientAddress) {
            doc.setFont("times", "bold")
            doc.setFontSize(11)
            if (letter.recipientName) {
                doc.text(letter.recipientName, margin, y)
                y += 5
            }
            doc.setFont("times", "normal")
            if (letter.recipientTitle) {
                doc.text(letter.recipientTitle, margin, y)
                y += 5
            }
            if (letter.recipientAddress) {
                const addrLines = doc.splitTextToSize(letter.recipientAddress, contentW * 0.7)
                for (const l of addrLines) {
                    doc.text(l, margin, y)
                    y += 4.8
                }
            }
            y += 4
        }

        // ===== SALUTATION =====
        if (letter.salutation) {
            doc.setFont("times", "normal")
            doc.setFontSize(11)
            doc.text(letter.salutation, margin, y)
            y += 7
        }

        // ===== SUBJECT =====
        doc.setFont("times", "bold")
        doc.setFontSize(11.5)
        const subjUpper = letter.subject.toUpperCase()
        const subjLines = doc.splitTextToSize(subjUpper, contentW)
        for (const sl of subjLines) {
            ensureSpace(7)
            doc.text(sl, margin, y)
            const sw = doc.getTextWidth(sl)
            doc.setDrawColor(15, 23, 42)
            doc.setLineWidth(0.35)
            doc.line(margin, y + 1, margin + sw, y + 1)
            y += 5.8
        }
        y += 3

        // ===== BODY BLOCKS =====
        const blocks = parseBodyHtmlToBlocks(letter.bodyHtml || "")
        for (const block of blocks) {
            if (block.kind === "heading") {
                ensureSpace(8)
                doc.setFont("times", "bold")
                doc.setFontSize(11.5)
                const lines = doc.splitTextToSize(block.text, contentW)
                for (const l of lines) {
                    ensureSpace(6)
                    doc.text(l, margin, y)
                    y += 5.4
                }
                y += 1.5
            } else if (block.kind === "bullet") {
                doc.setFont("times", "normal")
                doc.setFontSize(11)
                const lines = doc.splitTextToSize(`•  ${block.text}`, contentW - 5)
                for (const l of lines) {
                    ensureSpace(6)
                    doc.text(l, margin + 4, y)
                    y += 5.2
                }
                y += 1
            } else {
                doc.setFont("times", "normal")
                doc.setFontSize(11)
                const subParagraphs = block.text.split("\n")
                for (const sp of subParagraphs) {
                    const lines = doc.splitTextToSize(sp, contentW)
                    for (const l of lines) {
                        ensureSpace(6)
                        doc.text(l, margin, y)
                        y += 5.3
                    }
                }
                y += 2.5
            }
        }

        // ===== CLOSING =====
        y += 3
        ensureSpace(38)
        if (letter.closing) {
            doc.setFont("times", "normal")
            doc.setFontSize(11)
            doc.text(letter.closing, margin, y)
            y += 10
        }

        // ===== SIGNATORY BLOCK (1 OR 2 SIGNATORIES) =====
        const renderSignatory = (x: number, name?: string | null, title?: string | null, imgData?: string | null) => {
            let sy = y
            if (imgData && imgData.startsWith("data:image/")) {
                try {
                    const fmt = imgData.includes("image/jpeg") || imgData.includes("image/jpg") ? "JPEG" : "PNG"
                    doc.addImage(imgData, fmt, x, sy - 6, 34, 14)
                } catch {}
            }
            sy += 11
            doc.setDrawColor(100, 116, 139)
            doc.setLineWidth(0.3)
            doc.line(x, sy, x + 58, sy)
            sy += 4.5
            if (name) {
                doc.setFont("times", "bold")
                doc.setFontSize(10.5)
                doc.setTextColor(15, 23, 42)
                doc.text(name, x, sy)
                sy += 4.5
            }
            if (title) {
                doc.setFont("times", "italic")
                doc.setFontSize(9.8)
                doc.setTextColor(51, 65, 85)
                doc.text(title, x, sy)
            }
        }

        renderSignatory(margin, letter.signatory1Name, letter.signatory1Title, letter.signatory1Image)
        if (letter.useSecondSignatory && (letter.signatory2Name || letter.signatory2Title)) {
            renderSignatory(pageW - margin - 62, letter.signatory2Name, letter.signatory2Title, letter.signatory2Image)
        }

        y += 24

        // ===== CC BLOCK =====
        if (letter.ccList?.trim()) {
            ensureSpace(14)
            doc.setFont("times", "bold")
            doc.setFontSize(9.5)
            doc.setTextColor(51, 65, 85)
            doc.text("Cc:", margin, y)
            doc.setFont("times", "normal")
            const ccLines = doc.splitTextToSize(letter.ccList.trim(), contentW - 10)
            for (const l of ccLines) {
                doc.text(l, margin + 8, y)
                y += 4.5
            }
        }

        const pdfBuffer = Buffer.from(doc.output("arraybuffer"))
        const safeName = (letter.referenceNo || letter.subject || "TMC_Letter")
            .replace(/[^a-zA-Z0-9_-]+/g, "_")
            .slice(0, 60)

        return new NextResponse(pdfBuffer, {
            status: 200,
            headers: {
                "Content-Type": "application/pdf",
                "Content-Disposition": `attachment; filename="${safeName}.pdf"`,
            },
        })
    } catch (error: any) {
        console.error("Letter PDF export error:", error)
        return new NextResponse(error?.message || "Failed to generate PDF", { status: 500 })
    }
}
