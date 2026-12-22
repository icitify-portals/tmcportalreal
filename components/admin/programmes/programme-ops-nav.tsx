"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import {
    ArrowLeft,
    ChevronDown,
    Users,
    Wrench,
    QrCode,
    Monitor,
    IdCard,
    BarChart3,
    Layout,
    Tent,
    MapPin,
    Calendar,
    GraduationCap,
    Stethoscope,
    Utensils,
    Radio,
    Tv,
    Shield,
    Megaphone,
    Hash,
    DoorOpen,
    Store,
    Award,
    Eye,
    MessageSquare,
} from "lucide-react"

interface NavItem {
    label: string
    segment: string
    href: (id: string, zoneSuffix: string) => string
    icon: any
    iconColor?: string
    external?: boolean
}

interface NavGroup {
    id: string
    label: string
    shortLabel: string
    icon: any
    primarySegment: string
    primaryHref: (id: string, zoneSuffix: string) => string
    accentClass: string
    activeClass: string
    items: NavItem[]
}

function buildNavGroups(): NavGroup[] {
    return [
        {
            id: "delegates",
            label: "Delegates & Entry",
            shortLabel: "Delegates",
            icon: Users,
            primarySegment: "registrations",
            primaryHref: (id) => `/dashboard/admin/programmes/${id}/registrations`,
            accentClass: "border-emerald-200 bg-white text-emerald-900 hover:bg-emerald-50",
            activeClass: "border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800",
            items: [
                {
                    label: "Registrations Roster",
                    segment: "registrations",
                    href: (id) => `/dashboard/admin/programmes/${id}/registrations`,
                    icon: Users,
                    iconColor: "text-emerald-700",
                },
                {
                    label: "Resolve Payments",
                    segment: "payments",
                    href: (id) => `/dashboard/admin/programmes/${id}/payments`,
                    icon: Wrench,
                    iconColor: "text-amber-600",
                },
                {
                    label: "Verify Entry (QR Scanner)",
                    segment: "verify",
                    href: (id) => `/dashboard/admin/programmes/${id}/verify`,
                    icon: QrCode,
                    iconColor: "text-green-700",
                },
                {
                    label: "Attendance Kiosk (Dynamic QR)",
                    segment: "kiosk",
                    href: (id) => `/dashboard/admin/programmes/${id}/kiosk`,
                    icon: Monitor,
                    iconColor: "text-blue-600",
                    external: true,
                },
                {
                    label: "Bulk Print Delegate Tags",
                    segment: "tags",
                    href: (id) => `/dashboard/admin/programmes/${id}/tags`,
                    icon: IdCard,
                    iconColor: "text-emerald-700",
                    external: true,
                },
                {
                    label: "Level & Financial Analytics",
                    segment: "analytics",
                    href: (id) => `/dashboard/admin/programmes/${id}/analytics`,
                    icon: BarChart3,
                    iconColor: "text-indigo-600",
                },
                {
                    label: "Print Static Poster",
                    segment: "poster",
                    href: (id) => `/dashboard/admin/programmes/${id}/poster`,
                    icon: Layout,
                    iconColor: "text-amber-700",
                    external: true,
                },
            ],
        },
        {
            id: "camp-ops",
            label: "Camp Ops & Welfare",
            shortLabel: "Camp Ops",
            icon: Tent,
            primarySegment: "zones",
            primaryHref: (id) => `/dashboard/admin/programmes/${id}/zones`,
            accentClass: "border-blue-200 bg-white text-blue-900 hover:bg-blue-50",
            activeClass: "border-blue-700 bg-blue-700 text-white hover:bg-blue-800",
            items: [
                {
                    label: "Camp Zones & Officers",
                    segment: "zones",
                    href: (id) => `/dashboard/admin/programmes/${id}/zones`,
                    icon: MapPin,
                    iconColor: "text-emerald-700",
                },
                {
                    label: "Schedule & Live Ticker",
                    segment: "schedule",
                    href: (id, z) => `/dashboard/admin/programmes/${id}/schedule${z}`,
                    icon: Calendar,
                    iconColor: "text-emerald-600",
                },
                {
                    label: "Classes, Exams & Awards",
                    segment: "assessments",
                    href: (id) => `/dashboard/admin/programmes/${id}/assessments`,
                    icon: GraduationCap,
                    iconColor: "text-blue-700",
                },
                {
                    label: "Camp Clinic & Pharmacy",
                    segment: "clinic",
                    href: (id, z) => `/dashboard/admin/programmes/${id}/clinic${z}`,
                    icon: Stethoscope,
                    iconColor: "text-rose-600",
                },
                {
                    label: "Food Timetable & Ratings",
                    segment: "meals",
                    href: (id, z) => `/dashboard/admin/programmes/${id}/meals${z}`,
                    icon: Utensils,
                    iconColor: "text-amber-600",
                },
                {
                    label: "Virtual Hub & Streaming",
                    segment: "virtual",
                    href: (id, z) => `/dashboard/admin/programmes/${id}/virtual${z}`,
                    icon: Tv,
                    iconColor: "text-indigo-700",
                },
                {
                    label: "Live Across All Camps",
                    segment: "live-camps",
                    href: (id) => `/programmes/${id}/live-camps`,
                    icon: Radio,
                    iconColor: "text-red-600",
                    external: true,
                },
            ],
        },
        {
            id: "security-comms",
            label: "Security, Comms & Oversight",
            shortLabel: "Security & Comms",
            icon: Shield,
            primarySegment: "announcements",
            primaryHref: (id, z) => `/dashboard/admin/programmes/${id}/announcements${z}`,
            accentClass: "border-purple-200 bg-white text-purple-900 hover:bg-purple-50",
            activeClass: "border-purple-700 bg-purple-700 text-white hover:bg-purple-800",
            items: [
                {
                    label: "Broadcast Notices Hub",
                    segment: "announcements",
                    href: (id, z) => `/dashboard/admin/programmes/${id}/announcements${z}`,
                    icon: Megaphone,
                    iconColor: "text-emerald-700",
                },
                {
                    label: "Officer & Zonal Channels",
                    segment: "channels",
                    href: (id, z) => `/dashboard/admin/programmes/${id}/channels${z}`,
                    icon: Hash,
                    iconColor: "text-blue-600",
                },
                {
                    label: "Visitor Management",
                    segment: "visitors",
                    href: (id, z) => `/dashboard/admin/programmes/${id}/visitors${z}`,
                    icon: Users,
                    iconColor: "text-blue-600",
                },
                {
                    label: "Camp Exit Permits & Gate Pass",
                    segment: "gate-pass",
                    href: (id, z) => `/dashboard/admin/programmes/${id}/gate-pass${z}`,
                    icon: DoorOpen,
                    iconColor: "text-amber-600",
                },
                {
                    label: "Camp Business & Stalls",
                    segment: "vendors",
                    href: (id, z) => `/dashboard/admin/programmes/${id}/vendors${z}`,
                    icon: Store,
                    iconColor: "text-purple-600",
                },
                {
                    label: "Departmental KPIs & Notes",
                    segment: "departments",
                    href: (id, z) => `/dashboard/admin/programmes/${id}/departments${z}`,
                    icon: Award,
                    iconColor: "text-indigo-600",
                },
                {
                    label: '"As I See It" Triage Desk',
                    segment: "as-i-see-it",
                    href: (id, z) => `/dashboard/admin/programmes/${id}/as-i-see-it${z}`,
                    icon: Eye,
                    iconColor: "text-emerald-600",
                },
                {
                    label: "Post-Camp Feedback",
                    segment: "feedback",
                    href: (id) => `/dashboard/admin/programmes/${id}/feedback`,
                    icon: MessageSquare,
                    iconColor: "text-purple-700",
                },
            ],
        },
    ]
}

const NAV_GROUPS = buildNavGroups()

export function CampOperationsGroupedMenus({
    programmeId,
    activeSegment,
    zoneParam,
}: {
    programmeId: string
    activeSegment?: string
    zoneParam?: string | null
}) {
    const zoneSuffix = zoneParam ? `?zone=${encodeURIComponent(zoneParam)}` : ""

    return (
        <div className="flex flex-wrap items-center gap-2">
            {NAV_GROUPS.map((group) => {
                const GroupIcon = group.icon
                const isGroupActive = Boolean(
                    activeSegment && group.items.some((item) => item.segment === activeSegment)
                )
                const activeItem = activeSegment
                    ? group.items.find((item) => item.segment === activeSegment)
                    : null

                return (
                    <DropdownMenu key={group.id}>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="outline"
                                size="sm"
                                className={`h-9 font-bold shadow-xs gap-1.5 text-xs sm:text-sm transition-all ${
                                    isGroupActive ? group.activeClass : group.accentClass
                                }`}
                            >
                                <GroupIcon className="h-4 w-4 shrink-0" />
                                <span className="hidden sm:inline">{group.label}</span>
                                <span className="sm:hidden">{group.shortLabel}</span>
                                {activeItem && (
                                    <span className="hidden xl:inline-block ml-1 px-1.5 py-0.5 rounded bg-white/20 text-[10px] font-semibold">
                                        {activeItem.label.split(" ")[0]}
                                    </span>
                                )}
                                <ChevronDown className="h-3.5 w-3.5 opacity-80 shrink-0" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                            align="start"
                            className="w-64 rounded-2xl p-2 shadow-xl border border-gray-200"
                        >
                            <DropdownMenuLabel className="text-[11px] font-black uppercase tracking-wider text-gray-400 px-2">
                                {group.label}
                            </DropdownMenuLabel>
                            <DropdownMenuSeparator className="my-1" />
                            {group.items.map((item) => {
                                const ItemIcon = item.icon
                                const isActive = activeSegment === item.segment
                                const href = item.href(programmeId, zoneSuffix)
                                return (
                                    <DropdownMenuItem
                                        key={item.segment}
                                        asChild
                                        className={`rounded-xl cursor-pointer ${
                                            isActive ? "bg-emerald-50 text-emerald-900 font-bold" : ""
                                        }`}
                                    >
                                        <Link
                                            href={href}
                                            target={item.external ? "_blank" : undefined}
                                            className="flex items-center justify-between gap-2 py-2"
                                        >
                                            <span className="flex items-center gap-2 min-w-0">
                                                <ItemIcon
                                                    className={`h-4 w-4 shrink-0 ${
                                                        item.iconColor || "text-gray-600"
                                                    }`}
                                                />
                                                <span className="font-semibold text-xs truncate">
                                                    {item.label}
                                                </span>
                                            </span>
                                            {isActive && (
                                                <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                                            )}
                                        </Link>
                                    </DropdownMenuItem>
                                )
                            })}
                        </DropdownMenuContent>
                    </DropdownMenu>
                )
            })}
        </div>
    )
}

/**
 * Persistent top navigation bar automatically shown across ALL
 * `/dashboard/admin/programmes/[id]/*` camp operations pages inside DashboardLayout.
 */
export function ProgrammeOpsNavBar() {
    const pathname = usePathname()
    const searchParams = useSearchParams()

    // Match /dashboard/admin/programmes/<programmeId>/<section>
    const match = pathname?.match(/^\/dashboard\/admin\/programmes\/([^/]+)\/([^/]+)/)
    if (!match) return null

    const programmeId = match[1]
    const activeSegment = match[2]

    // Ignore non-ID routes like /calendar or /reports, and standalone print/fullscreen routes
    if (
        ["calendar", "reports", "new"].includes(programmeId) ||
        ["kiosk", "poster", "tags"].includes(activeSegment)
    ) {
        return null
    }

    const zoneParam = searchParams?.get("zone")

    return (
        <div className="mb-4 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/90 via-white to-slate-50 p-2.5 sm:p-3 shadow-xs print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                    <Button
                        variant="ghost"
                        size="sm"
                        asChild
                        className="h-9 px-2.5 text-xs font-bold text-slate-600 hover:text-emerald-800 hover:bg-emerald-50"
                    >
                        <Link href="/dashboard/admin/programmes">
                            <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                            Programmes
                        </Link>
                    </Button>
                    <div className="h-5 w-px bg-gray-200 hidden sm:block" />
                    <CampOperationsGroupedMenus
                        programmeId={programmeId}
                        activeSegment={activeSegment}
                        zoneParam={zoneParam}
                    />
                </div>

                {zoneParam && (
                    <div className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                        Zone: {zoneParam}
                    </div>
                )}
            </div>
        </div>
    )
}
