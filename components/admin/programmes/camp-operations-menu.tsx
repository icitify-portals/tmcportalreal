"use client"

import { CampOperationsGroupedMenus } from "./programme-ops-nav"

export function CampOperationsMenu({ programmeId }: { programmeId: string }) {
    return <CampOperationsGroupedMenus programmeId={programmeId} />
}
