import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { programmeRegistrations, programmes, organizations, users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { jsPDF } from "jspdf";
import { promises as fs } from "fs";
import path from "path";
import { computeDelegateAssessmentSummary } from "@/lib/actions/programme-assessments";

async function getBase64Image(url: string): Promise<string | null> {
    try {
        // If local path like /images/logo.png, read from filesystem
        if (url.startsWith("/") && !url.startsWith("//")) {
            try {
                const filePath = path.join(process.cwd(), "public", url.replace(/^\//, ""));
                const buf = await fs.readFile(filePath);
                const ext = path.extname(filePath).toLowerCase().replace(".", "") || "png";
                const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : `image/${ext}`;
                return `data:${mime};base64,${buf.toString("base64")}`;
            } catch {}
        }
        const response = await fetch(url);
        if (!response.ok) return null;
        const buffer = await response.arrayBuffer();
        const contentType = response.headers.get("content-type") || "image/png";
        return `data:${contentType};base64,${Buffer.from(buffer).toString("base64")}`;
    } catch (e) {
        return null;
    }
}

async function getTmcLogoBase64(): Promise<string | null> {
    // Prefer local public/images/logo.png
    const local = await getBase64Image("/images/logo.png");
    if (local) return local;
    // Fallback external
    return getBase64Image("https://tmcng.net/logo.png");
}

function getImageFormat(base64: string): "JPEG" | "PNG" | "WEBP" {
    const match = base64.match(/^data:image\/(png|jpeg|jpg|webp);base64,/i);
    if (!match) return "JPEG";
    const fmt = match[1].toLowerCase();
    if (fmt === "jpg" || fmt === "jpeg") return "JPEG";
    if (fmt === "png") return "PNG";
    if (fmt === "webp") return "WEBP";
    return "JPEG";
}

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: registrationId } = await params;

    try {
        const [result] = await db.select({
            registration: programmeRegistrations,
            programme: programmes,
            organization: organizations
        })
        .from(programmeRegistrations)
        .innerJoin(programmes, eq(programmeRegistrations.programmeId, programmes.id))
        .innerJoin(organizations, eq(programmes.organizationId, organizations.id))
        .where(eq(programmeRegistrations.id, registrationId))
        .limit(1);

        if (!result) return new NextResponse("Registration not found", { status: 404 });
        
        // Certificate only available for attended participants
        if (result.registration.status !== 'ATTENDED') {
            return new NextResponse("Certificate only available for attended participants", { status: 403 });
        }

        // Compute assessment tier (EXCELLENCE / MERIT / PARTICIPATION)
        const assessSummary = await computeDelegateAssessmentSummary(
            result.programme.id,
            result.registration.id
        );
        const isExcellence = assessSummary.tier === "EXCELLENCE";
        const isMerit = assessSummary.tier === "MERIT";

        const doc = new jsPDF({
            orientation: "landscape",
            unit: "mm",
            format: "a4"
        });

        const width = doc.internal.pageSize.getWidth();
        const height = doc.internal.pageSize.getHeight();

        // --- Aesthetics: Borders (Gold accent for Excellence / Merit) ---
        if (isExcellence) {
            doc.setDrawColor(180, 120, 8); // Rich Gold
            doc.setLineWidth(3.5);
            doc.rect(5, 5, width - 10, height - 10);
            doc.setDrawColor(21, 128, 61); // TMC Green inner
            doc.setLineWidth(1.2);
            doc.rect(9, 9, width - 18, height - 18);
        } else {
            doc.setDrawColor(21, 128, 61); // Green-700
            doc.setLineWidth(3);
            doc.rect(5, 5, width - 10, height - 10);
            doc.setDrawColor(234, 179, 8); // Gold
            doc.setLineWidth(1);
            doc.rect(8, 8, width - 16, height - 16);
        }

        // --- Background Watermark — TMC text + faint logo ---
        doc.setTextColor(240, 240, 240);
        doc.setFontSize(100);
        doc.setFont("helvetica", "bold");
        doc.text("TMC", width / 2, height / 2 + 20, { align: "center", angle: 45 });
        // Faint logo watermark center (best effort, ignore if fails)
        try {
            const wm = await getTmcLogoBase64();
            if (wm) {
                const fmt = getImageFormat(wm);
                // @ts-ignore - GState may not exist on some jspdf builds
                if ((doc as any).setGState) (doc as any).setGState(new (doc as any).GState({ opacity: 0.07 }));
                doc.addImage(wm, fmt, width/2 - 30, height/2 - 30, 60, 60);
                if ((doc as any).setGState) (doc as any).setGState(new (doc as any).GState({ opacity: 1 }));
            }
        } catch {}

        // --- Content ---
        doc.setTextColor(isExcellence ? 161 : 21, isExcellence ? 98 : 128, isExcellence ? 7 : 61);
        doc.setFontSize(34);
        doc.setFont("helvetica", "bold");
        doc.text(assessSummary.certificateTitle.toUpperCase(), width / 2, 38, { align: "center" });

        // Distinction / Merit Ribbon Pill
        if (isExcellence || isMerit) {
            const pillText = isExcellence
                ? assessSummary.showScoreOnCertificate && assessSummary.finalPercentage !== null
                    ? `PASSED WITH DISTINCTION (${assessSummary.finalPercentage}%)`
                    : "PASSED WITH DISTINCTION"
                : assessSummary.showScoreOnCertificate && assessSummary.finalPercentage !== null
                ? `PASSED WITH MERIT (${assessSummary.finalPercentage}%)`
                : "PASSED WITH MERIT";
            doc.setFillColor(isExcellence ? 234 : 21, isExcellence ? 179 : 128, isExcellence ? 8 : 61);
            doc.roundedRect(width / 2 - 48, 43, 96, 8, 4, 4, "F");
            doc.setTextColor(isExcellence ? 20 : 255, isExcellence ? 20 : 255, isExcellence ? 20 : 255);
            doc.setFontSize(10);
            doc.setFont("helvetica", "bold");
            doc.text(pillText, width / 2, 48.5, { align: "center" });
        }

        doc.setFontSize(16);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(100);
        doc.text("This is to certify that", width / 2, 62, { align: "center" });

        // Name
        doc.setFontSize(30);
        doc.setTextColor(0);
        doc.setFont("helvetica", "bold");
        doc.text(result.registration.name.toUpperCase(), width / 2, 80, { align: "center" });

        doc.setFontSize(15);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(100);
        const bodyLead = isExcellence
            ? "has successfully completed and passed with Distinction the camp assessment for"
            : isMerit
            ? "has successfully completed and passed the camp assessment for"
            : "has successfully participated in the programme titled";
        doc.text(bodyLead, width / 2, 97, { align: "center" });

        // Programme Title
        doc.setFontSize(22);
        doc.setTextColor(21, 128, 61);
        doc.setFont("helvetica", "bold");
        doc.text(result.programme.title, width / 2, 114, { align: "center" });

        // Class Badge if assigned
        if (assessSummary.className) {
            doc.setFontSize(12);
            doc.setTextColor(15, 23, 42);
            doc.setFont("helvetica", "bold");
            doc.text(`Camp Class: ${assessSummary.className}`, width / 2, 124, { align: "center" });
        }

        // Organizer / Partner Text
        doc.setFontSize(14);
        doc.setTextColor(100);
        const template = result.programme.certTemplateType || "TMC_ONLY";
        let organizerText = "Organized by THE MUSLIM CONGRESS (TMC)";
        
        if (template === "BOTH") {
            organizerText = `In conjunction with ${result.programme.certPartnerName || "Partner Organization"}`;
        } else if (template === "PARTNER_ONLY") {
            organizerText = `Organized by ${result.programme.certPartnerName || "Partner Organization"}`;
        }
        doc.text(organizerText, width / 2, 140, { align: "center" });

        // Date
        const dateStr = new Date(result.programme.startDate).toLocaleDateString('en-GB', {
            day: 'numeric', month: 'long', year: 'numeric'
        });
        doc.text(`Issued on: ${dateStr}`, width / 2, 150, { align: "center" });

        // --- Logos & Signatures - TMC logo always present ---
        const tmcLogoBase64 = await getTmcLogoBase64();
        const partnerLogo = result.programme.certPartnerLogo;
        const tmcSig = result.programme.certTmcSignature;
        const partnerSig = result.programme.certPartnerSignature;

        // Draw TMC logo — always at top center-left (ensured)
        if (tmcLogoBase64) {
            const fmt = getImageFormat(tmcLogoBase64);
            // Header logo: centered top for all templates, plus side logos for partnerships
            // Top-center TMC logo (ensured)
            const headerX = template === "PARTNER_ONLY" ? 20 : width / 2 - 12.5;
            const headerY = 12;
            doc.addImage(tmcLogoBase64, fmt, headerX, headerY, 25, 25);
            // For BOTH, also keep partner logo on right; for TMC_ONLY header already is the logo
            if (template === "TMC_ONLY") {
                // already placed centered
            }
        }
        // Partner logo on right (if applicable)
        if (template === "PARTNER_ONLY" || template === "BOTH") {
            if (partnerLogo) {
                const logoBase64 = await getBase64Image(partnerLogo);
                if (logoBase64) {
                    const fmt = getImageFormat(logoBase64);
                    doc.addImage(logoBase64, fmt, width - 45, 15, 25, 25);
                }
            }
            // If PARTNER_ONLY and we placed TMC header at left, keep it (TMC always visible)
            // Ensure TMC logo also on left for PARTNER_ONLY
            if (template === "PARTNER_ONLY" && tmcLogoBase64) {
                const fmt = getImageFormat(tmcLogoBase64);
                doc.addImage(tmcLogoBase64, fmt, 20, 15, 22, 22);
            }
        }

        // Draw Signatures
        const sigY = 175;
        if (template === "TMC_ONLY") {
            // Center TMC signature
            if (tmcSig) {
                const sigBase64 = await getBase64Image(tmcSig);
                if (sigBase64) {
                    const fmt = getImageFormat(sigBase64);
                    doc.addImage(sigBase64, fmt, width / 2 - 20, sigY - 15, 40, 15);
                }
            }
            doc.line(width / 2 - 30, sigY, width / 2 + 30, sigY);
            doc.setFontSize(10);
            doc.text(result.programme.certTmcSignatory || "Authorized Signature", width / 2, sigY + 5, { align: "center" });
            doc.text("The Muslim Congress", width / 2, sigY + 10, { align: "center" });
        } else if (template === "PARTNER_ONLY") {
            // Center Partner signature
            if (partnerSig) {
                const sigBase64 = await getBase64Image(partnerSig);
                if (sigBase64) {
                    const fmt = getImageFormat(sigBase64);
                    doc.addImage(sigBase64, fmt, width / 2 - 20, sigY - 15, 40, 15);
                }
            }
            doc.line(width / 2 - 30, sigY, width / 2 + 30, sigY);
            doc.setFontSize(10);
            doc.text(result.programme.certPartnerSignatory || "Authorized Signature", width / 2, sigY + 5, { align: "center" });
            doc.text(result.programme.certPartnerName || "Partner Organization", width / 2, sigY + 10, { align: "center" });
        } else if (template === "BOTH") {
            // Dual signatures
            // TMC (Left)
            if (tmcSig) {
                const sigBase64 = await getBase64Image(tmcSig);
                if (sigBase64) {
                    const fmt = getImageFormat(sigBase64);
                    doc.addImage(sigBase64, fmt, 40, sigY - 15, 40, 15);
                }
            }
            doc.line(30, sigY, 90, sigY);
            doc.setFontSize(10);
            doc.text(result.programme.certTmcSignatory || "National Amir", 60, sigY + 5, { align: "center" });
            doc.text("The Muslim Congress", 60, sigY + 10, { align: "center" });

            // Partner (Right)
            if (partnerSig) {
                const sigBase64 = await getBase64Image(partnerSig);
                if (sigBase64) {
                    const fmt = getImageFormat(sigBase64);
                    doc.addImage(sigBase64, fmt, width - 80, sigY - 15, 40, 15);
                }
            }
            doc.line(width - 90, sigY, width - 30, sigY);
            doc.text(result.programme.certPartnerSignatory || "Partner Signatory", width - 60, sigY + 5, { align: "center" });
            doc.text(result.programme.certPartnerName || "Partner Organization", width - 60, sigY + 10, { align: "center" });
        }

        const pdfBuffer = Buffer.from(doc.output("arraybuffer"));

        return new NextResponse(pdfBuffer, {
            headers: {
                "Content-Type": "application/pdf",
                "Content-Disposition": `attachment; filename="Certificate_${result.registration.name.replace(/\s+/g, '_')}.pdf"`
            }
        });

    } catch (error: any) {
        console.error("Certificate Generation Error:", error);
        return new NextResponse("Internal Server Error", { status: 500 });
    }
}
