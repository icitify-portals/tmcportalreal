"use client"

import React, { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  Home,
  LayoutDashboard,
  CalendarDays,
  History,
  Menu,
  ArrowLeft,
  ArrowRight,
  Clock,
  X,
  ChevronRight,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"

export interface ActivityItem {
  path: string
  label: string
  timestamp: number
}

const STORAGE_KEY = "tmc_nav_activity_trail_v1"
const MAX_TRAIL = 10

export function getRouteLabel(pathname: string): string {
  if (!pathname || pathname === "/") return "Home"
  if (pathname === "/dashboard") return "Dashboard"
  if (pathname === "/dashboard/admin/programmes") return "Programmes"
  if (pathname === "/dashboard/member/programmes") return "My Programmes"
  if (pathname === "/dashboard/admin/programmes/reports") return "Programme Reports"
  if (pathname === "/dashboard/admin/programmes/calendar") return "Submissions Calendar"
  if (pathname.startsWith("/dashboard/programmes/bulk")) return "Bulk Registration"
  if (pathname.startsWith("/dashboard/programmes/sponsorship")) return "Sponsorship Pools"

  // Programme sub-routes (admin or public)
  if (/\/programmes\/[^/]+\/visitors/.test(pathname)) return "Visitor Management"
  if (/\/programmes\/[^/]+\/departments\/assess/.test(pathname)) return "Rate Departments"
  if (/\/programmes\/[^/]+\/departments/.test(pathname)) return "Department KPIs"
  if (/\/programmes\/[^/]+\/gate-pass/.test(pathname)) return "Gate Pass"
  if (/\/programmes\/[^/]+\/schedule/.test(pathname)) return "Camp Schedule"
  if (/\/programmes\/[^/]+\/meals/.test(pathname)) return "Food Timetable"
  if (/\/programmes\/[^/]+\/as-i-see-it/.test(pathname)) return "As I See It"
  if (/\/programmes\/[^/]+\/vendors/.test(pathname)) return "Camp Business"
  if (/\/programmes\/[^/]+\/announcements/.test(pathname)) return "Broadcast Notices"
  if (/\/programmes\/[^/]+\/channels/.test(pathname)) return "Officer Channels"
  if (/\/programmes\/[^/]+\/virtual/.test(pathname)) return "Virtual Hub"
  if (/\/programmes\/[^/]+\/registrations/.test(pathname)) return "Registrations"
  if (/\/programmes\/[^/]+\/analytics/.test(pathname)) return "Level Analytics"
  if (/\/programmes\/[^/]+\/verify/.test(pathname)) return "Verify Entry"
  if (/\/programmes\/[^/]+\/kiosk/.test(pathname)) return "Attendance Kiosk"
  if (/\/programmes\/[^/]+\/poster/.test(pathname)) return "Attendance Poster"
  if (/\/programmes\/[^/]+\/feedback/.test(pathname)) return "Programme Feedback"
  if (/\/programmes\/[^/]+\/notes/.test(pathname)) return "Event Notes"
  if (/\/programmes\/[^/]+\/group/.test(pathname)) return "Programme Lounge"
  if (/\/programmes\/[^/]+\/register/.test(pathname)) return "Register"

  // General sections
  if (pathname.startsWith("/dashboard/admin/finance")) return "Finance"
  if (pathname.startsWith("/dashboard/admin/members")) return "Members"
  if (pathname.startsWith("/dashboard/admin/meetings")) return "Meetings"
  if (pathname.startsWith("/dashboard/admin/broadcasts")) return "Broadcasts"
  if (pathname.startsWith("/dashboard/admin/settings")) return "Settings"
  if (pathname.startsWith("/dashboard/admin/users")) return "Users"
  if (pathname.startsWith("/dashboard/admin/officials")) return "Officials"
  if (pathname.startsWith("/dashboard/member")) return "Member Area"
  if (pathname.startsWith("/programmes")) return "Programmes"
  if (pathname.startsWith("/donate")) return "Donate"
  if (pathname.startsWith("/adhkar")) return "Adhkar Centres"
  if (pathname.startsWith("/teskiyah")) return "Teskiyyah Centres"

  const lastSegment = pathname.split("/").filter(Boolean).pop() || "Portal"
  return lastSegment
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

export function getParentRoute(pathname: string): string | null {
  if (!pathname || pathname === "/") return null
  if (pathname === "/dashboard") return "/"

  // Admin programme sub-pages -> Programme Registrations hub
  const adminProgMatch = pathname.match(/^\/dashboard\/admin\/programmes\/([^/]+)\/(.+)$/)
  if (adminProgMatch) {
    const [, progId, sub] = adminProgMatch
    if (sub === "registrations") return "/dashboard/admin/programmes"
    return `/dashboard/admin/programmes/${progId}/registrations`
  }

  // Public programme sub-pages -> Programme Schedule or Programmes list
  const pubProgMatch = pathname.match(/^\/programmes\/([^/]+)\/(.+)$/)
  if (pubProgMatch) {
    const [, progId, sub] = pubProgMatch
    if (sub === "schedule") return "/programmes"
    return `/programmes/${progId}/schedule`
  }

  if (pathname.startsWith("/dashboard/admin/programmes/")) return "/dashboard/admin/programmes"
  if (pathname.startsWith("/dashboard/")) return "/dashboard"
  return "/"
}

function readTrail(): ActivityItem[] {
  if (typeof window === "undefined") return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is ActivityItem =>
        item && typeof item.path === "string" && typeof item.label === "string"
    )
  } catch {
    return []
  }
}

export function useActivityTrail() {
  const pathname = usePathname() || "/"
  const router = useRouter()
  const [trail, setTrail] = useState<ActivityItem[]>([])

  useEffect(() => {
    if (typeof window === "undefined") return
    // Don't record auth routes as resumable activities
    if (pathname.startsWith("/auth") || pathname.startsWith("/login")) {
      setTrail(readTrail())
      return
    }

    const currentLabel = getRouteLabel(pathname)
    const existing = readTrail()
    const filtered = existing.filter((item) => item.path !== pathname)
    const updated: ActivityItem[] = [
      { path: pathname, label: currentLabel, timestamp: Date.now() },
      ...filtered,
    ].slice(0, MAX_TRAIL)

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
    } catch {
      // ignore storage quota errors
    }
    setTrail(updated)
  }, [pathname])

  const currentLabel = getRouteLabel(pathname)

  // Recent activities excluding the current page
  const recentActivities = trail.filter((item) => item.path !== pathname)

  // Immediate next/last activity to resume:
  // If on Home or Dashboard, prefer the most recent non-home/non-dashboard activity so you jump straight back to work.
  const lastActivity =
    pathname === "/" || pathname === "/dashboard"
      ? recentActivities.find((i) => i.path !== "/" && i.path !== "/dashboard") ||
        recentActivities[0] ||
        null
      : recentActivities[0] || null

  const goBack = useCallback(() => {
    const parent = getParentRoute(pathname)
    if (recentActivities.length > 0) {
      router.push(recentActivities[0].path)
    } else if (parent) {
      router.push(parent)
    } else {
      router.back()
    }
  }, [pathname, recentActivities, router])

  return {
    pathname,
    currentLabel,
    lastActivity,
    recentActivities,
    goBack,
    parentRoute: getParentRoute(pathname),
  }
}

export function ResumeActivityBanner({ className }: { className?: string }) {
  const { pathname, lastActivity } = useActivityTrail()
  const [dismissed, setDismissed] = useState(false)

  // Show resume pill on Home, Dashboard, or Programmes landing so users can jump straight back
  const shouldShow =
    !dismissed &&
    lastActivity &&
    (pathname === "/" || pathname === "/dashboard" || pathname === "/dashboard/admin/programmes")

  if (!shouldShow || !lastActivity) return null

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/95 px-3.5 py-2.5 text-emerald-950 shadow-xs print:hidden",
        className
      )}
    >
      <Link
        href={lastActivity.path}
        className="flex flex-1 items-center gap-2.5 min-w-0 group"
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
          <History className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
            Continue where you left off
          </p>
          <p className="truncate text-xs font-extrabold text-emerald-950 group-hover:underline">
            {lastActivity.label}
          </p>
        </div>
        <ArrowRight className="h-4 w-4 shrink-0 text-emerald-700 transition-transform group-hover:translate-x-0.5" />
      </Link>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss"
        className="rounded-lg p-1 text-emerald-700/70 hover:bg-emerald-100 hover:text-emerald-900"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

export function MobileBottomNav({
  userRole,
  onOpenMenu,
}: {
  userRole: "admin" | "member" | "official" | "council"
  onOpenMenu: () => void
}) {
  const { pathname, lastActivity, recentActivities } = useActivityTrail()
  const [recentOpen, setRecentOpen] = useState(false)

  const programmesHref =
    userRole === "member" ? "/dashboard/member/programmes" : "/dashboard/admin/programmes"

  const isProgrammesActive = pathname.includes("/programmes")
  const isDashboardActive = pathname === "/dashboard"

  const formatTimeAgo = (ts: number) => {
    const mins = Math.max(0, Math.round((Date.now() - ts) / 60000))
    if (mins < 1) return "Just now"
    if (mins < 60) return `${mins}m ago`
    const hrs = Math.round(mins / 60)
    if (hrs < 24) return `${hrs}h ago`
    return `${Math.round(hrs / 24)}d ago`
  }

  return (
    <>
      <nav
        aria-label="Mobile Bottom Navigation"
        className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md shadow-[0_-4px_16px_rgba(0,0,0,0.06)] md:hidden print:hidden"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto px-1">
          {/* Home */}
          <Link
            href="/"
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors",
              pathname === "/"
                ? "text-emerald-700"
                : "text-slate-500 hover:text-emerald-700"
            )}
          >
            <Home className="h-5 w-5" />
            <span>Home</span>
          </Link>

          {/* Dashboard */}
          <Link
            href="/dashboard"
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors",
              isDashboardActive
                ? "text-emerald-700"
                : "text-slate-500 hover:text-emerald-700"
            )}
          >
            <LayoutDashboard className="h-5 w-5" />
            <span>Dashboard</span>
          </Link>

          {/* Programmes */}
          <Link
            href={programmesHref}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors",
              isProgrammesActive
                ? "text-emerald-700"
                : "text-slate-500 hover:text-emerald-700"
            )}
          >
            <CalendarDays className="h-5 w-5" />
            <span>Events</span>
          </Link>

          {/* Resume / Recent Activities */}
          <button
            type="button"
            onClick={() => setRecentOpen(true)}
            className={cn(
              "relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors",
              lastActivity
                ? "text-emerald-700"
                : "text-slate-500 hover:text-emerald-700"
            )}
          >
            <div className="relative">
              <History className="h-5 w-5" />
              {lastActivity && (
                <span className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white" />
              )}
            </div>
            <span className="max-w-[64px] truncate">
              {lastActivity ? "Resume" : "Recent"}
            </span>
          </button>

          {/* Menu */}
          <button
            type="button"
            onClick={onOpenMenu}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-500 hover:text-emerald-700 transition-colors"
          >
            <Menu className="h-5 w-5" />
            <span>Menu</span>
          </button>
        </div>
      </nav>

      {/* Recent Activities / Resume Drawer */}
      <Sheet open={recentOpen} onOpenChange={setRecentOpen}>
        <SheetContent side="bottom" className="rounded-t-3xl max-h-[75vh] overflow-y-auto px-4 pb-8 pt-5">
          <SheetHeader className="text-left pb-3 border-b">
            <SheetTitle className="flex items-center gap-2 text-base font-black text-slate-900">
              <History className="h-4 w-4 text-emerald-700" />
              Resume & Recent Activities
            </SheetTitle>
          </SheetHeader>

          <div className="mt-4 space-y-2.5">
            {lastActivity && (
              <Link
                href={lastActivity.path}
                onClick={() => setRecentOpen(false)}
                className="flex items-center justify-between gap-3 rounded-2xl bg-emerald-700 p-3.5 text-white shadow-sm hover:bg-emerald-800 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                    Immediate Next / Last Activity
                  </p>
                  <p className="truncate text-sm font-extrabold">{lastActivity.label}</p>
                </div>
                <ArrowRight className="h-5 w-5 shrink-0" />
              </Link>
            )}

            {recentActivities.length === 0 ? (
              <div className="rounded-2xl border border-dashed p-6 text-center text-xs text-slate-500">
                Your recently visited activities will appear here so you can jump right back in.
              </div>
            ) : (
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                  Recent Trail
                </p>
                {recentActivities.slice(0, 6).map((item) => (
                  <Link
                    key={item.path}
                    href={item.path}
                    onClick={() => setRecentOpen(false)}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 hover:bg-emerald-50 hover:border-emerald-200 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900">{item.label}</p>
                      <p className="flex items-center gap-1 text-[10px] text-slate-500">
                        <Clock className="h-3 w-3" /> {formatTimeAgo(item.timestamp)}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                  </Link>
                ))}
              </div>
            )}

            <div className="pt-2 border-t grid grid-cols-2 gap-2">
              <Button variant="outline" asChild className="rounded-xl text-xs font-bold" onClick={() => setRecentOpen(false)}>
                <Link href="/">
                  <Home className="h-3.5 w-3.5 mr-1.5" /> Go to Home
                </Link>
              </Button>
              <Button variant="outline" asChild className="rounded-xl text-xs font-bold" onClick={() => setRecentOpen(false)}>
                <Link href="/dashboard">
                  <LayoutDashboard className="h-3.5 w-3.5 mr-1.5" /> Dashboard
                </Link>
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}

export function MobileHeaderBackAndTitle({
  onOpenMenu,
}: {
  onOpenMenu: () => void
}) {
  const { pathname, currentLabel, goBack, parentRoute } = useActivityTrail()
  const showBack = pathname !== "/dashboard" && pathname !== "/" && !!parentRoute

  return (
    <div className="flex items-center gap-1.5 min-w-0 flex-1">
      {showBack ? (
        <Button
          variant="ghost"
          size="icon"
          onClick={goBack}
          className="h-9 w-9 shrink-0 rounded-xl"
          title="Back to previous activity"
        >
          <ArrowLeft className="h-5 w-5" />
          <span className="sr-only">Back</span>
        </Button>
      ) : (
        <Button
          variant="ghost"
          size="icon"
          onClick={onOpenMenu}
          className="h-9 w-9 shrink-0 rounded-xl"
          title="Open menu"
        >
          <Menu className="h-5 w-5" />
          <span className="sr-only">Toggle menu</span>
        </Button>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate font-extrabold text-sm leading-tight text-foreground">
          {currentLabel}
        </div>
        <div className="text-[10px] text-muted-foreground leading-tight">
          TMC Portal
        </div>
      </div>
    </div>
  )
}
