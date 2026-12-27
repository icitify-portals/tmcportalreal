export type CanonicalClassCode = "PRO" | "MINI_PRO" | "ARTISAN" | "ELDERS" | "ARABIST"

export interface ProfessionClassRule {
    classCode: CanonicalClassCode
    reason: string
}

const PRO_KEYWORDS = [
    "civil servant",
    "it professional",
    "education professional",
    "engineering professional",
    "healthcare professional",
    "legal professional",
    "doctor",
    "physician",
    "pharmacist",
    "nurse",
    "lawyer",
    "barrister",
    "accountant",
    "auditor",
    "banker",
    "lecturer",
    "professor",
    "teacher",
    "engineer",
    "architect",
    "consultant",
    "manager",
    "director",
    "executive",
    "analyst",
    "scientist",
    "researcher",
    "software",
    "developer",
]

const MINI_PRO_KEYWORDS = [
    "private sector employee",
    "student",
    "undergraduate",
    "corps member",
    "nysc",
    "intern",
    "unemployed",
    "job seeker",
    "graduate",
    "trainee",
    "early career",
]

const ARTISAN_KEYWORDS = [
    "artisan",
    "skilled trade",
    "self-employed",
    "business owner",
    "trader",
    "trading",
    "entrepreneur",
    "agriculture",
    "farming",
    "farmer",
    "tailor",
    "fashion",
    "mechanic",
    "carpenter",
    "electrician",
    "plumber",
    "welder",
    "driver",
    "technician",
    "craft",
    "baker",
    "caterer",
    "barber",
]

const ARABIST_KEYWORDS = [
    "arabist",
    "arabic",
    "imam",
    "ustadh",
    "ustaz",
    "alfa",
    "islamic scholar",
    "da'i",
    "daiyah",
    "mualim",
    "muallim",
    "mudir",
    "qari",
    "hafiz",
]

export function calculateAgeYears(dateOfBirth?: string | Date | null, referenceDate = new Date()): number | null {
    if (!dateOfBirth) return null
    const dob = dateOfBirth instanceof Date ? dateOfBirth : new Date(dateOfBirth)
    if (Number.isNaN(dob.getTime())) return null
    let age = referenceDate.getFullYear() - dob.getFullYear()
    const m = referenceDate.getMonth() - dob.getMonth()
    if (m < 0 || (m === 0 && referenceDate.getDate() < dob.getDate())) {
        age--
    }
    return age >= 0 && age <= 120 ? age : null
}

/**
 * Resolve a delegate's target Camp Class code from their portal occupation (and optional age >= 60 for Elders).
 * Returns null if occupation is missing or generic ("Other") so admins can review/assign manually.
 */
export function resolveClassCodeFromProfession(params: {
    occupation?: string | null
    dateOfBirth?: string | Date | null
    includeEldersByAge?: boolean
    availableCodes?: Set<string>
}): ProfessionClassRule | null {
    const { occupation, dateOfBirth, includeEldersByAge = true, availableCodes } = params
    const hasCode = (code: CanonicalClassCode) => !availableCodes || availableCodes.has(code)

    // 1. Optional age-based Elders rule (age >= 60)
    if (includeEldersByAge && hasCode("ELDERS")) {
        const age = calculateAgeYears(dateOfBirth)
        if (age !== null && age >= 60) {
            return { classCode: "ELDERS", reason: `Age ${age} (60+)` }
        }
    }

    const raw = (occupation || "").trim()
    if (!raw) return null
    const lower = raw.toLowerCase()
    if (lower === "other" || lower === "none" || lower === "n/a" || lower === "-") {
        return null
    }

    if (hasCode("ARABIST") && ARABIST_KEYWORDS.some((kw) => lower.includes(kw))) {
        return { classCode: "ARABIST", reason: `Profession: ${raw}` }
    }
    if (hasCode("PRO") && PRO_KEYWORDS.some((kw) => lower.includes(kw))) {
        return { classCode: "PRO", reason: `Profession: ${raw}` }
    }
    if (hasCode("MINI_PRO") && MINI_PRO_KEYWORDS.some((kw) => lower.includes(kw))) {
        return { classCode: "MINI_PRO", reason: `Profession: ${raw}` }
    }
    if (hasCode("ARTISAN") && ARTISAN_KEYWORDS.some((kw) => lower.includes(kw))) {
        return { classCode: "ARTISAN", reason: `Profession: ${raw}` }
    }

    return null
}
