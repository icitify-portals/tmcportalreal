export type JurisdictionTemplateType =
    | "NATIONAL"
    | "STATE"
    | "LOCAL_GOVERNMENT"
    | "DISTRICT"
    | "BRANCH"

export interface JurisdictionTheme {
    type: JurisdictionTemplateType
    label: string
    defaultTitleSuffix: string
    accentHex: string
    accentRgb: [number, number, number]
    sampleTitle: string
}

export const TMC_GREEN_HEX = "#009B4D"
export const TMC_GREEN_RGB: [number, number, number] = [0, 155, 77]

export const JURISDICTION_THEMES: Record<JurisdictionTemplateType, JurisdictionTheme> = {
    BRANCH: {
        type: "BRANCH",
        label: "Branch",
        defaultTitleSuffix: "BRANCH",
        accentHex: "#0099CC",
        accentRgb: [0, 153, 204],
        sampleTitle: "OGIJO BRANCH",
    },
    DISTRICT: {
        type: "DISTRICT",
        label: "District",
        defaultTitleSuffix: "DISTRICT",
        accentHex: "#6B21A8",
        accentRgb: [107, 33, 168],
        sampleTitle: "OGIJO DISTRICT",
    },
    LOCAL_GOVERNMENT: {
        type: "LOCAL_GOVERNMENT",
        label: "Local Government",
        defaultTitleSuffix: "LOCAL GOVERNMENT",
        accentHex: "#B89340",
        accentRgb: [184, 147, 64],
        sampleTitle: "SHOMOLU LOCAL GOVERNMENT",
    },
    STATE: {
        type: "STATE",
        label: "State",
        defaultTitleSuffix: "STATE",
        accentHex: "#E66C1F",
        accentRgb: [230, 108, 31],
        sampleTitle: "LAGOS STATE",
    },
    NATIONAL: {
        type: "NATIONAL",
        label: "National Headquarters",
        defaultTitleSuffix: "HEADQUARTERS",
        accentHex: "#C2186B",
        accentRgb: [194, 24, 107],
        sampleTitle: "NATIONAL HEADQUARTERS",
    },
}

export const JURISDICTION_ORDER: JurisdictionTemplateType[] = [
    "NATIONAL",
    "STATE",
    "LOCAL_GOVERNMENT",
    "DISTRICT",
    "BRANCH",
]

export function getJurisdictionTheme(type?: string | null): JurisdictionTheme {
    const key = String(type || "BRANCH").toUpperCase() as JurisdictionTemplateType
    return JURISDICTION_THEMES[key] || JURISDICTION_THEMES.BRANCH
}

export interface LetterheadProfile {
    id?: string
    organizationId: string
    jurisdictionType: JurisdictionTemplateType
    displayTitle: string
    bismillahText: string
    mottoText: string
    addressLine1: string
    addressLine2: string
    phoneNumbers: string
    email: string
    website: string
    defaultSignatory1Name: string
    defaultSignatory1Title: string
    defaultSignatory1Image: string
    defaultSignatory2Name: string
    defaultSignatory2Title: string
    defaultSignatory2Image: string
}

/**
 * Generates the exact right-hand TMC patterned lattice monogram SVG
 * with a jurisdiction-colored border matching the official TMC letterhead templates.
 */
export function buildTmcMonogramSvg(accentHex: string): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 110" width="120" height="110">
  <defs>
    <pattern id="tmcLattice" width="10" height="10" patternUnits="userSpaceOnUse">
      <path d="M 0 0 L 10 10 M 10 0 L 0 10" stroke="#008C5A" stroke-width="1.35" stroke-opacity="0.72"/>
    </pattern>
  </defs>
  <rect x="2" y="2" width="116" height="106" fill="#ffffff" stroke="${accentHex}" stroke-width="3.2"/>
  <rect x="7" y="7" width="106" height="96" fill="url(#tmcLattice)" stroke="#008C5A" stroke-width="1.2"/>
  <text x="60" y="74" text-anchor="middle" font-family="Arial Black, Impact, Helvetica, sans-serif" font-weight="900" font-size="50" letter-spacing="-2" fill="#ffffff" stroke="#006B44" stroke-width="2.6" paint-order="stroke">tmc</text>
</svg>`
}

export const QUICK_LETTER_TEMPLATES: Array<{
    key: string
    name: string
    subject: string
    bodyHtml: string
}> = [
    {
        key: "invitation",
        name: "Official Invitation Letter",
        subject: "INVITATION TO SPECIAL PROGRAMME",
        bodyHtml: `<p>We write on behalf of the Executive Council of The Muslim Congress (TMC) to warmly invite you to our forthcoming programme scheduled as follows:</p><ul><li><strong>Theme:</strong> [Insert Programme Theme]</li><li><strong>Date:</strong> [Insert Date]</li><li><strong>Time:</strong> [Insert Time]</li><li><strong>Venue:</strong> [Insert Venue]</li></ul><p>Your presence and esteemed contribution will greatly enrich the occasion and further the cause of Islam and community development.</p><p>We look forward to welcoming you. May Allah (SWT) continue to bless and guide you.</p>`,
    },
    {
        key: "memo",
        name: "Official Circular / Memo",
        subject: "OFFICIAL CIRCULAR: [INSERT SUBJECT]",
        bodyHtml: `<p>This is to formally notify all members and officers within our jurisdiction regarding <strong>[Insert Topic]</strong>.</p><p>All concerned units are kindly requested to take note of the following directives and ensure timely implementation:</p><ol><li>[Directive / Action Point 1]</li><li>[Directive / Action Point 2]</li><li>[Directive / Action Point 3]</li></ol><p>We count on your usual cooperation and commitment to the ideals of The Muslim Congress.</p>`,
    },
    {
        key: "attestation",
        name: "Letter of Introduction / Attestation",
        subject: "LETTER OF INTRODUCTION / ATTESTATION",
        bodyHtml: `<p>This is to formally introduce <strong>[Full Name of Member]</strong>, a bonafide and active member of The Muslim Congress (TMC) within our jurisdiction.</p><p>He/She is known to us as a person of good moral character, integrity, and dedication to community service. Any assistance accorded to him/her will be deeply appreciated.</p><p>Please feel free to contact our secretariat via the details above should you require any further verification.</p>`,
    },
    {
        key: "meeting",
        name: "Notice of Meeting",
        subject: "NOTICE OF EXECUTIVE / GENERAL MEETING",
        bodyHtml: `<p>You are hereby invited to attend the upcoming meeting scheduled as follows:</p><ul><li><strong>Date:</strong> [Insert Date]</li><li><strong>Time:</strong> [Insert Time]</li><li><strong>Venue:</strong> [Insert Venue]</li></ul><p><strong>Agenda:</strong></p><ol><li>Opening Prayer &amp; Recitation from the Glorious Qur'an</li><li>Review of Minutes of the Previous Meeting</li><li>Matters Arising &amp; Reports</li><li>Any Other Business (AOB) &amp; Closing</li></ol><p>Punctuality and full attendance will be highly appreciated.</p>`,
    },
    {
        key: "appreciation",
        name: "Letter of Appreciation",
        subject: "LETTER OF APPRECIATION",
        bodyHtml: `<p>On behalf of the leadership and entire membership of The Muslim Congress (TMC), we write to express our profound gratitude for your generous support and contribution towards <strong>[Insert Event / Cause]</strong>.</p><p>Your commitment to the progress of the Ummah is truly inspiring. We pray that Allah (SWT) rewards you abundantly, increases you in khayr, and makes this a source of continuous Sadaqah Jariyah for you and your family. Ameen.</p>`,
    },
]
