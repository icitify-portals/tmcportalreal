import { describe, it, expect } from "vitest"
import {
    matchesRegistrationDateRange,
    sortDelegateTags,
    type SortableDelegateTag,
} from "./delegate-tags-sort"

describe("delegate-tags-sort", () => {
    const sampleTags: SortableDelegateTag[] = [
        {
            id: "reg-3",
            name: "Zainab Musa",
            campZoneCode: "SW2",
            campZoneSortOrder: 2,
            registeredAt: "2026-12-20T09:15:30.500Z",
            registeredAtMs: Date.parse("2026-12-20T09:15:30.500Z"),
            paymentDate: "2026-12-21T10:00:00.000Z",
            paymentDateMs: Date.parse("2026-12-21T10:00:00.000Z"),
        },
        {
            id: "reg-1",
            name: "Abdulrahman Bello",
            campZoneCode: "SW1",
            campZoneSortOrder: 1,
            registeredAt: "2026-12-20T09:15:30.100Z",
            registeredAtMs: Date.parse("2026-12-20T09:15:30.100Z"),
            paymentDate: "2026-12-20T09:20:00.000Z",
            paymentDateMs: Date.parse("2026-12-20T09:20:00.000Z"),
        },
        {
            id: "reg-2",
            name: "Amina Yusuf",
            campZoneCode: "SW1",
            campZoneSortOrder: 1,
            registeredAt: "2026-12-20T09:15:30.100Z",
            registeredAtMs: Date.parse("2026-12-20T09:15:30.100Z"),
            paymentDate: null,
            paymentDateMs: null,
        },
        {
            id: "reg-0",
            name: "Yusuf Ibrahim",
            campZoneCode: "NORTH",
            campZoneSortOrder: 4,
            registeredAt: "2026-12-18T23:59:59.999Z",
            registeredAtMs: Date.parse("2026-12-18T23:59:59.999Z"),
            paymentDate: "2026-12-22T08:00:00.000Z",
            paymentDateMs: Date.parse("2026-12-22T08:00:00.000Z"),
        },
        {
            id: "reg-null",
            name: "Bilal Sani",
            campZoneCode: "SS",
            campZoneSortOrder: 3,
            registeredAt: null,
            registeredAtMs: null,
            paymentDate: null,
            paymentDateMs: null,
        },
    ]

    it("sorts by registration date ascending with millisecond precision, deterministic tie-breaks, and nulls last", () => {
        const sorted = sortDelegateTags(sampleTags, "REG_DATE_ASC")
        expect(sorted.map((t) => t.id)).toEqual([
            "reg-0",    // Dec 18 23:59:59.999
            "reg-1",    // Dec 20 09:15:30.100 (Abdulrahman before Amina)
            "reg-2",    // Dec 20 09:15:30.100 (Amina)
            "reg-3",    // Dec 20 09:15:30.500
            "reg-null", // null always last
        ])
    })

    it("sorts by registration date descending with millisecond precision and nulls still last", () => {
        const sorted = sortDelegateTags(sampleTags, "REG_DATE_DESC")
        expect(sorted.map((t) => t.id)).toEqual([
            "reg-3",    // Dec 20 09:15:30.500
            "reg-1",    // Dec 20 09:15:30.100 (tie-broken by name A->Z)
            "reg-2",    // Dec 20 09:15:30.100
            "reg-0",    // Dec 18 23:59:59.999
            "reg-null", // null always last
        ])
    })

    it("sorts by payment date ascending and descending with unpaid/nulls last", () => {
        const asc = sortDelegateTags(sampleTags, "PAY_DATE_ASC")
        expect(asc.map((t) => t.id)).toEqual(["reg-1", "reg-3", "reg-0", "reg-2", "reg-null"])

        const desc = sortDelegateTags(sampleTags, "PAY_DATE_DESC")
        expect(desc.map((t) => t.id)).toEqual(["reg-0", "reg-3", "reg-1", "reg-2", "reg-null"])
    })

    it("sorts by camp zone sortOrder then delegate name", () => {
        const sorted = sortDelegateTags(sampleTags, "ZONE_NAME_ASC")
        expect(sorted.map((t) => t.id)).toEqual(["reg-1", "reg-2", "reg-3", "reg-null", "reg-0"])
    })

    it("filters inclusively by local registration date range", () => {
        const dec18 = new Date(2026, 11, 18, 23, 59, 59, 999)
        const dec19 = new Date(2026, 11, 19, 0, 0, 0, 0)
        const dec20 = new Date(2026, 11, 20, 12, 30, 0, 0)

        const tags: SortableDelegateTag[] = [
            { id: "a", name: "A", registeredAtMs: dec18.getTime() },
            { id: "b", name: "B", registeredAtMs: dec19.getTime() },
            { id: "c", name: "C", registeredAtMs: dec20.getTime() },
            { id: "d", name: "D", registeredAtMs: null },
        ]

        const filtered = tags.filter((t) => matchesRegistrationDateRange(t, "2026-12-19", "2026-12-20"))
        expect(filtered.map((t) => t.id)).toEqual(["b", "c"])
    })
})
