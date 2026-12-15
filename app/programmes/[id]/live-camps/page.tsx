import Link from "next/link"
import { notFound } from "next/navigation"
import { PublicNav } from "@/components/layout/public-nav"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
    Radio,
    MapPin,
    Phone,
    Calendar,
    Utensils,
    Megaphone,
    Tv,
    Store,
    ArrowLeft,
    Clock,
    Users,
    Eye,
    Sparkles,
} from "lucide-react"
import { getCrossCampLiveOverview, getDelegateHomeZone } from "@/lib/actions/programme-camp-zones"

export const dynamic = "force-dynamic"

export default async function LiveAcrossAllCampsPage({
    params,
}: {
    params: Promise<{ id: string }>
}) {
    const { id } = await params
    const [overview, homeRes] = await Promise.all([
        getCrossCampLiveOverview(id),
        getDelegateHomeZone(id),
    ])

    if (!overview.success || !overview.programme) {
        return notFound()
    }

    const { programme, nationalAnnouncements, nationalTicker, zoneCards } = overview
    const homeZoneId = homeRes.homeZoneId

    return (
        <div className="min-h-screen bg-gradient-to-b from-emerald-50/60 via-white to-gray-50 flex flex-col">
            <PublicNav />
            <main className="flex-1 max-w-6xl w-full mx-auto p-4 md:p-8 space-y-6">
                {/* Top Nav */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 pb-4">
                    <Link
                        href={`/programmes/${id}/schedule`}
                        className="inline-flex items-center text-sm font-semibold text-emerald-700 hover:text-emerald-800"
                    >
                        <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to Camp Schedule
                    </Link>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" asChild>
                            <Link href={`/programmes/${id}/announcements`}>
                                <Megaphone className="w-4 h-4 mr-1.5" /> All Broadcasts
                            </Link>
                        </Button>
                        <Button variant="outline" size="sm" asChild>
                            <Link href={`/programmes/${id}/virtual`}>
                                <Tv className="w-4 h-4 mr-1.5" /> Virtual Hub
                            </Link>
                        </Button>
                        <Button variant="outline" size="sm" asChild>
                            <Link href={`/programmes/${id}/as-i-see-it`}>
                                <Eye className="w-4 h-4 mr-1.5" /> As I See It
                            </Link>
                        </Button>
                    </div>
                </div>

                {/* Hero Banner */}
                <div className="bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-700 text-white rounded-3xl p-6 md:p-8 shadow-md space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <Badge className="bg-red-500 text-white border-0 gap-1.5 px-2.5 py-1">
                            <Radio className="w-3.5 h-3.5 animate-pulse" />
                            LIVE ACROSS ALL CAMP SITES
                        </Badge>
                        <Badge variant="outline" className="text-emerald-100 border-emerald-400/50">
                            {zoneCards.length} Active Zones
                        </Badge>
                    </div>
                    <h1 className="text-2xl md:text-3xl font-black tracking-tight">{programme.title}</h1>
                    <p className="text-sm text-emerald-100 max-w-2xl">
                        Follow real-time sessions, meal updates, and official broadcasts across every camp zone nationwide — stay connected with brothers and sisters across all camp sites.
                    </p>
                    {nationalTicker && (
                        <div className="bg-white/10 backdrop-blur-xs border border-white/20 rounded-xl px-4 py-2.5 text-sm flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                            <span><strong>National Update:</strong> {nationalTicker}</span>
                        </div>
                    )}
                </div>

                {/* National Broadcasts */}
                {nationalAnnouncements.length > 0 && (
                    <Card className="border-emerald-200 bg-emerald-50/40">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-base flex items-center gap-2 text-emerald-900">
                                <Megaphone className="w-4 h-4 text-emerald-700" />
                                National Broadcasts (All Camp Sites)
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            {nationalAnnouncements.map((a) => (
                                <div key={a.id} className="bg-white rounded-xl p-3 border border-emerald-100 text-sm">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="font-bold text-gray-900">{a.title}</p>
                                        <Badge variant="outline" className="text-[10px]">{a.category}</Badge>
                                    </div>
                                    <p className="text-xs text-gray-600 mt-1 line-clamp-2">{a.content}</p>
                                </div>
                            ))}
                        </CardContent>
                    </Card>
                )}

                {/* 4-Zone Live Cards */}
                {zoneCards.length === 0 ? (
                    <Card>
                        <CardContent className="p-8 text-center text-muted-foreground">
                            Multi-zone camp sites have not been configured for this programme yet.
                        </CardContent>
                    </Card>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {zoneCards.map(({ zone, ticker, currentSession, nextMeal, recentAnnouncements, virtualConfig, stats }) => {
                            const isHome = homeZoneId === zone.id
                            return (
                                <Card
                                    key={zone.id}
                                    className={`overflow-hidden shadow-sm transition-shadow hover:shadow-md ${
                                        isHome ? "border-2 border-emerald-600" : "border-gray-200"
                                    }`}
                                >
                                    <CardHeader className="bg-gradient-to-r from-slate-50 to-emerald-50/40 border-b pb-4">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <Badge className="bg-emerald-700 text-white font-bold">{zone.code}</Badge>
                                                    <CardTitle className="text-lg">{zone.name}</CardTitle>
                                                    {isHome && (
                                                        <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px]">
                                                            My Camp
                                                        </Badge>
                                                    )}
                                                </div>
                                                <CardDescription className="mt-1.5 flex items-start gap-1.5 text-xs">
                                                    <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                                                    <span>{zone.address || zone.venueName || zone.state}</span>
                                                </CardDescription>
                                            </div>
                                            <div className="text-right shrink-0">
                                                <div className="inline-flex items-center gap-1 text-xs font-semibold text-gray-700 bg-white border rounded-full px-2.5 py-1">
                                                    <Users className="w-3.5 h-3.5 text-emerald-700" />
                                                    {stats.paidCount} Delegates
                                                </div>
                                            </div>
                                        </div>

                                        {zone.contactPhone && (
                                            <div className="flex items-center gap-1.5 text-xs text-gray-600 mt-2">
                                                <Phone className="w-3.5 h-3.5 text-emerald-700" />
                                                <a href={`tel:${zone.contactPhone}`} className="hover:underline font-medium">
                                                    {zone.contactPhone}
                                                </a>
                                            </div>
                                        )}
                                    </CardHeader>

                                    <CardContent className="p-4 space-y-4">
                                        {/* Live Ticker */}
                                        {ticker && (
                                            <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-900">
                                                <strong>Live Ticker:</strong> {ticker}
                                            </div>
                                        )}

                                        {/* Now Happening / Next Session */}
                                        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 space-y-1">
                                            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                                                <span className="flex items-center gap-1.5">
                                                    <Radio className={`w-3.5 h-3.5 ${currentSession?.isCurrentSession ? "text-red-500 animate-pulse" : "text-emerald-600"}`} />
                                                    {currentSession?.isCurrentSession ? "Now Happening" : "Scheduled Session"}
                                                </span>
                                                {currentSession?.startTime && (
                                                    <span className="flex items-center gap-1 font-medium text-emerald-700">
                                                        <Clock className="w-3 h-3" />
                                                        {currentSession.startTime}
                                                    </span>
                                                )}
                                            </div>
                                            {currentSession ? (
                                                <>
                                                    <p className="font-bold text-sm text-gray-900">{currentSession.title}</p>
                                                    <p className="text-xs text-gray-600">
                                                        {[currentSession.speaker, currentSession.venue].filter(Boolean).join(" • ") || "Main Hall"}
                                                    </p>
                                                </>
                                            ) : (
                                                <p className="text-xs text-gray-500 italic">Schedule will be published shortly by {zone.code} secretariat.</p>
                                            )}
                                        </div>

                                        {/* Next Meal */}
                                        <div className="flex items-center justify-between gap-2 bg-amber-50/50 border border-amber-100 rounded-xl px-3 py-2 text-xs">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <Utensils className="w-4 h-4 text-amber-600 shrink-0" />
                                                <div className="truncate">
                                                    <span className="font-semibold text-gray-800">
                                                        {nextMeal ? `${nextMeal.mealType}: ${nextMeal.menuTitle}` : "Meal timetable pending"}
                                                    </span>
                                                    {nextMeal?.servingTime && (
                                                        <span className="text-gray-500 ml-1.5">({nextMeal.servingTime})</span>
                                                    )}
                                                </div>
                                            </div>
                                            <Link href={`/programmes/${id}/meals?zone=${zone.code}`} className="text-amber-700 font-semibold shrink-0 hover:underline">
                                                Menu →
                                            </Link>
                                        </div>

                                        {/* Latest Zone Broadcasts */}
                                        {recentAnnouncements.length > 0 && (
                                            <div className="space-y-1.5">
                                                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Latest Zone Updates</p>
                                                {recentAnnouncements.slice(0, 2).map((ann) => (
                                                    <div key={ann.id} className="text-xs bg-slate-50 rounded-lg p-2 border border-slate-100">
                                                        <p className="font-semibold text-gray-900">{ann.title}</p>
                                                        <p className="text-gray-600 line-clamp-1">{ann.content}</p>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {/* Explore Zone Buttons */}
                                        <div className="flex flex-wrap gap-1.5 pt-2 border-t">
                                            <Button size="sm" variant="default" className="h-8 text-xs bg-emerald-700 hover:bg-emerald-800 text-white gap-1" asChild>
                                                <Link href={`/programmes/${id}/schedule?zone=${zone.code}`}>
                                                    <Calendar className="w-3.5 h-3.5" /> Schedule
                                                </Link>
                                            </Button>
                                            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" asChild>
                                                <Link href={`/programmes/${id}/meals?zone=${zone.code}`}>
                                                    <Utensils className="w-3.5 h-3.5" /> Meals
                                                </Link>
                                            </Button>
                                            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" asChild>
                                                <Link href={`/programmes/${id}/announcements?zone=${zone.code}`}>
                                                    <Megaphone className="w-3.5 h-3.5" /> Notices
                                                </Link>
                                            </Button>
                                            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" asChild>
                                                <Link href={`/programmes/${id}/vendors?zone=${zone.code}`}>
                                                    <Store className="w-3.5 h-3.5" /> Business
                                                </Link>
                                            </Button>
                                            {virtualConfig?.videoStreamUrl && (
                                                <Button size="sm" variant="outline" className="h-8 text-xs gap-1 text-blue-700 border-blue-200" asChild>
                                                    <Link href={`/programmes/${id}/virtual?zone=${zone.code}`}>
                                                        <Tv className="w-3.5 h-3.5" /> Stream
                                                    </Link>
                                                </Button>
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                            )
                        })}
                    </div>
                )}
            </main>
        </div>
    )
}
