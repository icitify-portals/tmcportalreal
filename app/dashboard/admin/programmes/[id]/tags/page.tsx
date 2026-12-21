import { getBulkDelegateTagsData } from "@/lib/actions/programmes"
import { redirect } from "next/navigation"
import { BulkTagsPrinter } from "@/components/admin/programmes/bulk-tags-printer"

export const dynamic = "force-dynamic"

export default async function AdminBulkDelegateTagsPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>
    searchParams: Promise<{ ids?: string }>
}) {
    const { id } = await params
    const { ids } = await searchParams

    const selectedIds = ids
        ? ids
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
        : undefined

    const res = await getBulkDelegateTagsData(id, selectedIds)
    if (!res.success || !res.programme) {
        redirect(`/dashboard/admin/programmes/${id}/registrations`)
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://tmcng.net"

    return (
        <BulkTagsPrinter
            programmeId={id}
            programme={res.programme}
            zones={res.zones}
            tags={res.tags}
            preselectedCount={selectedIds?.length || 0}
            appUrl={appUrl}
        />
    )
}
