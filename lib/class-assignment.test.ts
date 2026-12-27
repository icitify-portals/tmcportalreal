import { describe, it, expect } from "vitest"
import { resolveClassCodeFromProfession } from "./class-assignment"

describe("resolveClassCodeFromProfession", () => {
    const allCodes = new Set(["PRO", "MINI_PRO", "ARTISAN", "ELDERS", "ARABIST"])

    it("maps core professions accurately to PRO, MINI_PRO, ARTISAN, and ARABIST", () => {
        expect(resolveClassCodeFromProfession({ occupation: "Civil Servant", availableCodes: allCodes })?.classCode).toBe("PRO")
        expect(resolveClassCodeFromProfession({ occupation: "IT Professional", availableCodes: allCodes })?.classCode).toBe("PRO")
        expect(resolveClassCodeFromProfession({ occupation: "Education Professional", availableCodes: allCodes })?.classCode).toBe("PRO")
        expect(resolveClassCodeFromProfession({ occupation: "Engineering Professional", availableCodes: allCodes })?.classCode).toBe("PRO")
        expect(resolveClassCodeFromProfession({ occupation: "Healthcare Professional", availableCodes: allCodes })?.classCode).toBe("PRO")
        expect(resolveClassCodeFromProfession({ occupation: "Legal Professional", availableCodes: allCodes })?.classCode).toBe("PRO")
        expect(resolveClassCodeFromProfession({ occupation: "Travel and logistics consultant", availableCodes: allCodes })?.classCode).toBe("PRO")

        expect(resolveClassCodeFromProfession({ occupation: "Private Sector Employee", availableCodes: allCodes })?.classCode).toBe("MINI_PRO")
        expect(resolveClassCodeFromProfession({ occupation: "Student", availableCodes: allCodes })?.classCode).toBe("MINI_PRO")
        expect(resolveClassCodeFromProfession({ occupation: "Unemployed", availableCodes: allCodes })?.classCode).toBe("MINI_PRO")

        expect(resolveClassCodeFromProfession({ occupation: "Self-Employed / Business Owner", availableCodes: allCodes })?.classCode).toBe("ARTISAN")
        expect(resolveClassCodeFromProfession({ occupation: "Artisan / Skilled Trade", availableCodes: allCodes })?.classCode).toBe("ARTISAN")
        expect(resolveClassCodeFromProfession({ occupation: "Agriculture / Farming", availableCodes: allCodes })?.classCode).toBe("ARTISAN")

        expect(resolveClassCodeFromProfession({ occupation: "Islamic Scholar / Imam", availableCodes: allCodes })?.classCode).toBe("ARABIST")
    })

    it("assigns delegates aged 60+ to ELDERS when includeEldersByAge is true", () => {
        const res = resolveClassCodeFromProfession({
            occupation: "Civil Servant",
            dateOfBirth: "1960-05-10",
            includeEldersByAge: true,
            availableCodes: allCodes,
        })
        expect(res?.classCode).toBe("ELDERS")

        const resDisabled = resolveClassCodeFromProfession({
            occupation: "Civil Servant",
            dateOfBirth: "1960-05-10",
            includeEldersByAge: false,
            availableCodes: allCodes,
        })
        expect(resDisabled?.classCode).toBe("PRO")
    })

    it("returns null for blank or generic 'Other' occupations", () => {
        expect(resolveClassCodeFromProfession({ occupation: "", availableCodes: allCodes })).toBeNull()
        expect(resolveClassCodeFromProfession({ occupation: "Other", availableCodes: allCodes })).toBeNull()
        expect(resolveClassCodeFromProfession({ occupation: null, availableCodes: allCodes })).toBeNull()
    })
})
