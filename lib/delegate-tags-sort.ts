export type DelegateTagSortMode =
    | "REG_DATE_ASC"
    | "REG_DATE_DESC"
    | "PAY_DATE_ASC"
    | "PAY_DATE_DESC"
    | "NAME_ASC"
    | "ZONE_NAME_ASC"

export interface SortableDelegateTag {
    id: string
    name: string
    campZoneCode?: string | null
    campZoneSortOrder?: number | null
    registeredAt?: string | Date | null
    registeredAtMs?: number | null
    paymentDate?: string | Date | null
    paymentDateMs?: number | null
}

/**
 * Parse a timestamp into exact epoch milliseconds.
 * Prefers precomputed numeric milliseconds when finite to avoid string-parsing ambiguities.
 * Returns null if missing or invalid.
 */
export function resolveTimestampMs(
    precomputedMs?: number | null,
    raw?: string | Date | null
): number | null {
    if (typeof precomputedMs === "number" && Number.isFinite(precomputedMs)) {
        return precomputedMs
    }
    if (raw === null || raw === undefined || raw === "") return null
    if (raw instanceof Date) {
        const ms = raw.getTime()
        return Number.isFinite(ms) ? ms : null
    }
    const ms = Date.parse(String(raw))
    return Number.isFinite(ms) ? ms : null
}

/**
 * Parse an HTML date input value (YYYY-MM-DD) into a local day boundary in epoch ms.
 */
export function parseLocalDateBoundaryMs(dateStr: string, boundary: "start" | "end"): number | null {
    const trimmed = (dateStr || "").trim()
    if (!trimmed) return null
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
    if (!match) return null
    const year = Number(match[1])
    const month = Number(match[2]) - 1
    const day = Number(match[3])
    const dt =
        boundary === "start"
            ? new Date(year, month, day, 0, 0, 0, 0)
            : new Date(year, month, day, 23, 59, 59, 999)
    const ms = dt.getTime()
    return Number.isFinite(ms) ? ms : null
}

/**
 * Check whether a tag's registration timestamp falls within [fromDate, toDate] inclusive.
 */
export function matchesRegistrationDateRange(
    tag: SortableDelegateTag,
    fromDate: string,
    toDate: string
): boolean {
    const startMs = parseLocalDateBoundaryMs(fromDate, "start")
    const endMs = parseLocalDateBoundaryMs(toDate, "end")
    if (startMs === null && endMs === null) return true

    const regMs = resolveTimestampMs(tag.registeredAtMs, tag.registeredAt)
    if (regMs === null) return false

    if (startMs !== null && regMs < startMs) return false
    if (endMs !== null && regMs > endMs) return false
    return true
}

function compareNamesAndId(a: SortableDelegateTag, b: SortableDelegateTag): number {
    const nameCmp = (a.name || "").localeCompare(b.name || "", undefined, {
        sensitivity: "base",
        numeric: true,
    })
    if (nameCmp !== 0) return nameCmp
    return (a.id || "").localeCompare(b.id || "")
}

function compareTimestamps(
    aMs: number | null,
    bMs: number | null,
    direction: "asc" | "desc",
    a: SortableDelegateTag,
    b: SortableDelegateTag
): number {
    // Missing timestamps always sort to the end regardless of direction
    if (aMs === null && bMs === null) return compareNamesAndId(a, b)
    if (aMs === null) return 1
    if (bMs === null) return -1

    if (aMs !== bMs) {
        return direction === "asc" ? aMs - bMs : bMs - aMs
    }
    return compareNamesAndId(a, b)
}

/**
 * Deterministic, millisecond-accurate sorting of delegate tags.
 * Never mutates the input array.
 */
export function sortDelegateTags<T extends SortableDelegateTag>(
    tags: readonly T[],
    sortMode: DelegateTagSortMode
): T[] {
    const copy = [...tags]
    copy.sort((a, b) => {
        switch (sortMode) {
            case "REG_DATE_ASC":
                return compareTimestamps(
                    resolveTimestampMs(a.registeredAtMs, a.registeredAt),
                    resolveTimestampMs(b.registeredAtMs, b.registeredAt),
                    "asc",
                    a,
                    b
                )
            case "REG_DATE_DESC":
                return compareTimestamps(
                    resolveTimestampMs(a.registeredAtMs, a.registeredAt),
                    resolveTimestampMs(b.registeredAtMs, b.registeredAt),
                    "desc",
                    a,
                    b
                )
            case "PAY_DATE_ASC":
                return compareTimestamps(
                    resolveTimestampMs(a.paymentDateMs, a.paymentDate),
                    resolveTimestampMs(b.paymentDateMs, b.paymentDate),
                    "asc",
                    a,
                    b
                )
            case "PAY_DATE_DESC":
                return compareTimestamps(
                    resolveTimestampMs(a.paymentDateMs, a.paymentDate),
                    resolveTimestampMs(b.paymentDateMs, b.paymentDate),
                    "desc",
                    a,
                    b
                )
            case "NAME_ASC":
                return compareNamesAndId(a, b)
            case "ZONE_NAME_ASC": {
                const aOrder = typeof a.campZoneSortOrder === "number" ? a.campZoneSortOrder : Number.MAX_SAFE_INTEGER
                const bOrder = typeof b.campZoneSortOrder === "number" ? b.campZoneSortOrder : Number.MAX_SAFE_INTEGER
                if (aOrder !== bOrder) return aOrder - bOrder
                const zoneCmp = (a.campZoneCode || "ZZZZ").localeCompare(b.campZoneCode || "ZZZZ")
                if (zoneCmp !== 0) return zoneCmp
                return compareNamesAndId(a, b)
            }
            default:
                return compareNamesAndId(a, b)
        }
    })
    return copy
}
