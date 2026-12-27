import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, BookOpen, CheckCircle2, Layers } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { PrintButton } from "@/components/programmes/print-button"
import { getDepartmentReportsWorkspace } from "@/lib/actions/programme-department-reports"

export const dynamic = "force-dynamic"

export default async function CollatedZonalDepartmentReportPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>
    searchParams: Promise<{ zoneId?: string; mode?: string }>
}) {
    const { id } = await params
    const { zoneId, mode } = await searchParams
    const isPlaybook = mode === "playbook"

    const res = await getDepartmentReportsWorkspace(id)
    if (!res.success || !res.programme) return notFound()

    const { programme, zones = [], departments = [], reports = [], collations = [], analytics } = res
    const activeZone = zoneId ? zones.find((z: any) => z.id === zoneId) : null

    const scopedReports = zoneId ? reports.filter((r) => r.campZoneId === zoneId) : reports
    const scopedCollation = zoneId
        ? collations.find((c) => c.campZoneId === zoneId)
        : collations.find((c) => !c.campZoneId) || collations[0]

    const deptMap = new Map<string, any>(departments.map((d: any) => [d.id, d]))
    const zoneMap = new Map<string, any>(zones.map((z: any) => [z.id, z]))

    const scopedActions = (analytics?.nextEditionActions || []).filter((a) =>
        zoneId ? a.zoneId === zoneId : true
    )

    return (
        <div className="min-h-screen bg-slate-100 py-8 px-4 print:bg-white print:p-0">
            <style
                dangerouslySetInnerHTML={{
                    __html: `
                @media print {
                    @page { size: A4 portrait; margin: 12mm; }
                    body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; background: white !important; }
                    .no-print { display: none !important; }
                    .avoid-break { break-inside: avoid; page-break-inside: avoid; }
                }
            `,
                }}
            />

            {/* Top Action Bar */}
            <div className="max-w-4xl mx-auto mb-4 flex flex-wrap items-center justify-between gap-2 no-print">
                <Button variant="outline" size="sm" asChild className="bg-white">
                    <Link href={`/dashboard/admin/programmes/${id}/departments`}>
                        <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to Departments
                    </Link>
                </Button>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" asChild className="bg-white">
                        <Link
                            href={`/dashboard/admin/programmes/${id}/departments/collated-report${
                                isPlaybook ? (zoneId ? `?zoneId=${zoneId}` : "") : `?mode=playbook${zoneId ? `&zoneId=${zoneId}` : ""}`
                            }`}
                        >
                            {isPlaybook ? (
                                <>
                                    <Layers className="w-4 h-4 mr-1.5 text-emerald-700" /> View Full Collated Report
                                </>
                            ) : (
                                <>
                                    <BookOpen className="w-4 h-4 mr-1.5 text-purple-700" /> View Next-Edition Playbook
                                </>
                            )}
                        </Link>
                    </Button>
                    <PrintButton label="Print / Save PDF" />
                </div>
            </div>

            {/* A4 Printable Document */}
            <div className="max-w-4xl mx-auto bg-white shadow-lg border border-slate-200 p-8 sm:p-10 print:shadow-none print:border-none print:p-0 space-y-6 text-slate-900">
                {/* Document Header */}
                <div className="border-b-2 border-emerald-800 pb-4 flex items-center justify-between gap-4">
                    <div>
                        <p className="text-xs font-black tracking-widest uppercase text-emerald-800">
                            THE MUSLIM CONGRESS (TMC)
                        </p>
                        <h1 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
                            {isPlaybook
                                ? "Next-Edition Departmental Improvement Playbook"
                                : "Collated Zonal Departmental Activity Report"}
                        </h1>
                        <p className="text-sm font-semibold text-slate-600 mt-0.5">{programme.title}</p>
                        <p className="text-xs text-slate-500 mt-1">
                            Scope: <strong>{activeZone ? `${activeZone.code} — ${activeZone.name}` : "All Camp Zones"}</strong> •
                            Generated {new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                        </p>
                    </div>
                    <div className="text-right text-xs">
                        <Badge className="bg-emerald-800 text-white">
                            {scopedReports.length} Dept Report{scopedReports.length === 1 ? "" : "s"}
                        </Badge>
                    </div>
                </div>

                {/* Zonal Coordinator's Collated Executive Summary */}
                {scopedCollation && (
                    <section className="space-y-3 bg-emerald-50/50 border border-emerald-200 rounded-xl p-4 avoid-break">
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-black uppercase tracking-wider text-emerald-950">
                                Zonal Coordinator&apos;s Collation Summary
                            </h2>
                            <Badge variant="outline" className="text-[10px] border-emerald-400 text-emerald-800">
                                {scopedCollation.status}
                            </Badge>
                        </div>
                        {scopedCollation.zonalOverview && (
                            <p className="text-xs leading-relaxed whitespace-pre-line">{scopedCollation.zonalOverview}</p>
                        )}
                        {scopedCollation.keyHighlights && (
                            <div className="text-xs">
                                <strong className="text-emerald-900">Key Highlights:</strong>{" "}
                                <span className="whitespace-pre-line">{scopedCollation.keyHighlights}</span>
                            </div>
                        )}
                        {scopedCollation.crossDepartmentalBottlenecks && (
                            <div className="text-xs">
                                <strong className="text-amber-900">Cross-Departmental Bottlenecks:</strong>{" "}
                                <span className="whitespace-pre-line">{scopedCollation.crossDepartmentalBottlenecks}</span>
                            </div>
                        )}
                        {scopedCollation.nextEditionRoadmap && (
                            <div className="text-xs">
                                <strong className="text-indigo-900">Next-Edition Roadmap:</strong>{" "}
                                <span className="whitespace-pre-line">{scopedCollation.nextEditionRoadmap}</span>
                            </div>
                        )}
                    </section>
                )}

                {/* PLAYBOOK MODE: Grouped Next-Edition Improvement Checklist */}
                {isPlaybook ? (
                    <section className="space-y-4">
                        <h2 className="text-base font-extrabold border-b pb-1.5">
                            Actionable Guide for Next Edition ({scopedActions.length} Recommendations)
                        </h2>
                        {scopedActions.length === 0 ? (
                            <p className="text-xs text-slate-500">No next-edition recommendations recorded yet.</p>
                        ) : (
                            <table className="w-full text-xs border-collapse">
                                <thead>
                                    <tr className="bg-slate-100 border-b">
                                        <th className="text-left p-2">Priority</th>
                                        <th className="text-left p-2">Phase</th>
                                        <th className="text-left p-2">Zone / Dept</th>
                                        <th className="text-left p-2">Action to Improve Next Edition</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {scopedActions.map((a, idx) => (
                                        <tr key={idx} className="border-b">
                                            <td className="p-2 font-bold">{a.priority.replace("_", " ")}</td>
                                            <td className="p-2">{a.timeline.replace("_", " ")}</td>
                                            <td className="p-2">
                                                <strong>{a.zoneCode}</strong> — {a.departmentName}
                                            </td>
                                            <td className="p-2">{a.action}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </section>
                ) : (
                    /* FULL COLLATED REPORT MODE: Department-by-Department Dossier */
                    <section className="space-y-5">
                        <h2 className="text-base font-extrabold border-b pb-1.5">
                            Departmental Activity Reports ({scopedReports.length})
                        </h2>
                        {scopedReports.length === 0 ? (
                            <p className="text-xs text-slate-500">No departmental reports have been submitted for this scope yet.</p>
                        ) : (
                            scopedReports.map((rep) => {
                                const dept = deptMap.get(rep.departmentId)
                                const zone = rep.campZoneId ? zoneMap.get(rep.campZoneId) : null
                                return (
                                    <div key={rep.id} className="border border-slate-200 rounded-xl p-4 space-y-3 avoid-break">
                                        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                                            <div>
                                                <h3 className="font-extrabold text-sm text-slate-900">
                                                    {dept?.name || "Department"}
                                                    {zone ? ` — ${zone.code} (${zone.name})` : ""}
                                                </h3>
                                                <p className="text-[11px] text-slate-500">
                                                    Reported by {rep.submittedByName || "Officer"} • Status: <strong>{rep.status}</strong>
                                                </p>
                                            </div>
                                            <div className="text-[11px] text-right text-slate-600">
                                                <span>Volunteers: <strong>{rep.resourceMetrics?.volunteersCount || 0}</strong></span>
                                                {" • "}
                                                <span>
                                                    Spend: <strong>NGN {Number(rep.resourceMetrics?.amountSpent || 0).toLocaleString()}</strong>
                                                </span>
                                            </div>
                                        </div>

                                        <div className="text-xs">
                                            <p className="font-bold text-slate-700 mb-0.5">Executive Summary</p>
                                            <p className="whitespace-pre-line">{rep.executiveSummary}</p>
                                        </div>

                                        {rep.achievements && (
                                            <div className="text-xs">
                                                <p className="font-bold text-emerald-800 mb-0.5">Key Achievements</p>
                                                <p className="whitespace-pre-line">{rep.achievements}</p>
                                            </div>
                                        )}

                                        {rep.activitiesExecuted.length > 0 && (
                                            <div className="text-xs">
                                                <p className="font-bold text-slate-700 mb-1">Activities Executed</p>
                                                <ul className="list-disc pl-5 space-y-0.5">
                                                    {rep.activitiesExecuted.map((a, i) => (
                                                        <li key={i}>
                                                            <strong>{a.title}</strong>
                                                            {a.dateOrDay ? ` (${a.dateOrDay})` : ""}: {a.outcome}
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}

                                        {rep.challenges.length > 0 && (
                                            <div className="text-xs">
                                                <p className="font-bold text-amber-900 mb-1">Challenges Encountered</p>
                                                <ul className="list-disc pl-5 space-y-0.5">
                                                    {rep.challenges.map((c, i) => (
                                                        <li key={i}>
                                                            <strong>[{c.severity} / {c.category}]</strong> {c.issue}
                                                            {c.mitigationTaken ? ` — Mitigation: ${c.mitigationTaken}` : ""}
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}

                                        {rep.nextEditionRecommendations.length > 0 && (
                                            <div className="text-xs bg-emerald-50/60 p-2.5 rounded-lg border border-emerald-200">
                                                <p className="font-bold text-emerald-900 mb-1 flex items-center gap-1">
                                                    <CheckCircle2 className="w-3.5 h-3.5" /> Guide for Next Edition
                                                </p>
                                                <ul className="list-disc pl-5 space-y-0.5">
                                                    {rep.nextEditionRecommendations.map((r, i) => (
                                                        <li key={i}>
                                                            <strong>[{r.priority.replace("_", " ")} • {r.timeline.replace("_", " ")}]</strong>{" "}
                                                            {r.action}
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}
                                    </div>
                                )
                            })
                        )}
                    </section>
                )}
            </div>
        </div>
    )
}
