"use client"

import { useState } from "react"
import { 
    Table, 
    TableBody, 
    TableCell, 
    TableHead, 
    TableHeader, 
    TableRow,
    TableFooter,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Printer, UserCheck, CheckCircle2, ShieldAlert, ShieldCheck, Award, BarChart3, Receipt, IdCard } from "lucide-react"
import Link from "next/link"
import { format } from "date-fns"
import { ClientCurrency } from "@/components/ui/client-currency"
import { MarkAttendanceButton } from "@/components/admin/programmes/mark-attendance-button"
import { DeleteRegistrationButton } from "@/components/admin/programmes/delete-registration-button"
import { markAttendance, sendSelectedCertificatesAction, toggleCheckInWaiver, generateWaiverLink } from "@/lib/actions/programmes"
import { toast } from "sonner"
import { AddParticipantsDialog } from "./add-participants-dialog"
import { ShareProgrammeDialog } from "@/components/programmes/share-programme-dialog"
import { Link as LinkIcon, Copy, UserPlus, Share2 } from "lucide-react"

export function RegistrationsClientTable({ 
    registrations, 
    programmeId,
    programmeTitle = "Programme",
    programmeAmount = "0.00"
}: { 
    registrations: any[], 
    programmeId: string,
    programmeTitle?: string,
    programmeAmount?: string | null
}) {
    const [selectedIds, setSelectedIds] = useState<string[]>([])
    const [isBulkLoading, setIsBulkLoading] = useState(false)

    const toggleAll = () => {
        if (selectedIds.length === registrations.length) {
            setSelectedIds([])
        } else {
            setSelectedIds(registrations.map(r => r.id))
        }
    }

    const toggleId = (id: string) => {
        if (selectedIds.includes(id)) {
            setSelectedIds(selectedIds.filter(i => i !== id))
        } else {
            setSelectedIds([...selectedIds, id])
        }
    }

    const rowTotal = (reg: any) => reg.lockedAmount ? parseFloat(reg.lockedAmount) : parseFloat(programmeAmount || "0")
    const totals = registrations.reduce((acc, reg) => {
        acc.expected += rowTotal(reg)
        acc.collected += parseFloat(reg.amountPaid || "0")
        return acc
    }, { expected: 0, collected: 0 })
    const totalOutstanding = Math.max(0, totals.expected - totals.collected)
    const paidCount = registrations.filter(r => r.status === 'PAID' || r.status === 'ATTENDED').length
    const partialCount = registrations.filter(r => r.status === 'PARTIALLY_PAID').length

    const handleBulkMarkAttended = async () => {
        if (selectedIds.length === 0) return
        
        setIsBulkLoading(true)
        try {
            let successCount = 0
            for (const id of selectedIds) {
                const reg = registrations.find(r => r.id === id)
                if (reg && reg.status !== 'ATTENDED') {
                    const result = await markAttendance(id)
                    if (result.success) successCount++
                }
            }
            toast.success(`Marked ${successCount} participants as attended`)
            setSelectedIds([])
            // We should refresh the page data here, but since it's a server component parent, 
            // a router.refresh() would be needed.
            window.location.reload()
        } catch (error) {
            toast.error("An error occurred during bulk update")
        } finally {
            setIsBulkLoading(false)
        }
    }

    const handleBulkSendCertificates = async () => {
        if (selectedIds.length === 0) return
        
        setIsBulkLoading(true)
        try {
            const result = await sendSelectedCertificatesAction(selectedIds)
            if (result.success) {
                toast.success(`Successfully sent ${result.count} certificates`)
                setSelectedIds([])
            } else {
                toast.error(result.error || "Failed to send certificates")
            }
        } catch (error) {
            toast.error("An error occurred during bulk sending")
        } finally {
            setIsBulkLoading(false)
        }
    }

    const handleCopyWaiverLink = async () => {
        setIsBulkLoading(true)
        try {
            const result = await generateWaiverLink(programmeId)
            if (result.success && result.url) {
                await navigator.clipboard.writeText(result.url)
                toast.success("Waiver link copied to clipboard!")
            } else {
                toast.error(result.error || "Failed to generate waiver link")
            }
        } catch (error) {
            toast.error("An error occurred")
        } finally {
            setIsBulkLoading(false)
        }
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    {selectedIds.length > 0 && (
                        <div className="flex items-center gap-2 px-3 py-1 bg-blue-50 border border-blue-200 rounded-full animate-in fade-in slide-in-from-left-4">
                            <span className="text-xs font-bold text-blue-700">{selectedIds.length} SELECTED</span>
                            <div className="flex items-center gap-1">
                                <Button 
                                    size="sm" 
                                    onClick={handleBulkMarkAttended}
                                    disabled={isBulkLoading}
                                    className="h-7 px-3 bg-blue-600 hover:bg-blue-700 text-[10px] font-bold uppercase tracking-wider"
                                >
                                    {isBulkLoading ? "Updating..." : "Mark Attended"}
                                    {!isBulkLoading && <CheckCircle2 className="ml-1.5 h-3 w-3" />}
                                </Button>
                                <Button 
                                    size="sm" 
                                    onClick={handleBulkSendCertificates}
                                    disabled={isBulkLoading}
                                    variant="outline"
                                    className="h-7 px-3 border-blue-600 text-blue-600 hover:bg-blue-50 text-[10px] font-bold uppercase tracking-wider"
                                >
                                    {isBulkLoading ? "Sending..." : "Send Certificates"}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    asChild
                                    className="h-7 px-3 border-emerald-600 text-emerald-700 hover:bg-emerald-50 text-[10px] font-bold uppercase tracking-wider"
                                >
                                    <Link
                                        href={`/dashboard/admin/programmes/${programmeId}/tags?ids=${encodeURIComponent(selectedIds.join(","))}`}
                                        target="_blank"
                                    >
                                        <IdCard className="mr-1 h-3 w-3" />
                                        Print Selected Tags
                                    </Link>
                                </Button>
                            </div>
                        </div>
                    )}
                    <div className="flex items-center gap-2">
                        <AddParticipantsDialog programmeId={programmeId} programmeTitle={programmeTitle} />
                        <Button 
                            variant="outline" 
                            size="sm" 
                            onClick={handleCopyWaiverLink}
                            disabled={isBulkLoading}
                            className="border-emerald-600 text-emerald-700 hover:bg-emerald-50 font-bold h-9"
                            title="Copy priority registration link with payment waived"
                        >
                            <LinkIcon className="mr-2 h-4 w-4" />
                            {isBulkLoading ? "Generating..." : "Copy Waiver Link"}
                        </Button>
                        <ShareProgrammeDialog
                            programme={{ 
                                id: programmeId, 
                                title: programmeTitle, 
                                amount: programmeAmount 
                            }}
                            buttonVariant="outline"
                            buttonSize="sm"
                            className="border-emerald-600 text-emerald-700 hover:bg-emerald-50 font-bold h-9"
                        />
                    </div>
                </div>
                <div className="text-xs text-muted-foreground font-medium">
                    Showing {registrations.length} registrations
                </div>
            </div>
            
            <div className="border rounded-lg overflow-hidden bg-white shadow-sm">
                <Table>
                    <TableHeader className="bg-gray-50/50">
                        <TableRow>
                            <TableHead className="w-[40px] px-4">
                                <Checkbox 
                                    checked={selectedIds.length === registrations.length && registrations.length > 0}
                                    onCheckedChange={toggleAll}
                                />
                            </TableHead>
                            <TableHead className="w-[50px] font-bold text-gray-700 uppercase text-[11px] tracking-widest">S/N</TableHead>
                            <TableHead className="w-[120px] font-bold text-gray-700 uppercase text-[11px] tracking-widest">Mem. ID</TableHead>
                            <TableHead className="font-bold text-gray-700 uppercase text-[11px] tracking-widest">Name/Email</TableHead>
                            <TableHead className="font-bold text-gray-700 uppercase text-[11px] tracking-widest">Phone</TableHead>
                            <TableHead className="font-bold text-gray-700 uppercase text-[11px] tracking-widest">Type</TableHead>
                            <TableHead className="font-bold text-gray-700 uppercase text-[11px] tracking-widest">Payment</TableHead>
                            <TableHead className="font-bold text-gray-700 uppercase text-[11px] tracking-widest">Outstanding</TableHead>
                            <TableHead className="font-bold text-gray-700 uppercase text-[11px] tracking-widest">Check-In</TableHead>
                            <TableHead className="font-bold text-gray-700 uppercase text-[11px] tracking-widest">Check-Out</TableHead>
                            <TableHead className="font-bold text-gray-700 uppercase text-[11px] tracking-widest">Status</TableHead>
                            <TableHead className="text-right font-bold text-gray-700 uppercase text-[11px] tracking-widest">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {registrations.map((reg, index) => (
                            <TableRow key={reg.id} className="hover:bg-gray-50/80 transition-colors border-b last:border-0">
                                <TableCell className="px-4">
                                    <Checkbox 
                                        checked={selectedIds.includes(reg.id)}
                                        onCheckedChange={() => toggleId(reg.id)}
                                    />
                                </TableCell>
                                <TableCell className="py-4 text-gray-500 font-medium text-xs">{index + 1}</TableCell>
                                <TableCell className="py-4 text-black font-semibold uppercase text-xs tracking-wider">{reg.member?.memberId || 'Guest'}</TableCell>
                                <TableCell className="py-4">
                                    <div className="flex flex-col">
                                        <span className="font-bold text-gray-900 text-sm">{reg.name}</span>
                                        <span className="text-[10px] text-gray-500 font-medium">{reg.email}</span>
                                        {(reg.branch || reg.lga || reg.state) && (
                                            <span className="text-[10px] text-emerald-800 font-medium mt-0.5">
                                                📍 {[reg.branch, reg.lga, reg.state].filter(Boolean).join(" • ")}
                                            </span>
                                        )}
                                    </div>
                                </TableCell>
                                <TableCell className="py-4 text-black font-medium text-sm">{reg.phone || 'N/A'}</TableCell>
                                <TableCell className="py-4">
                                    <div className="flex flex-col gap-1 items-start">
                                        <Badge variant="outline" className="font-bold uppercase tracking-tighter text-[9px] px-2 py-0.5 text-black border-black border">
                                            {reg.userId ? "Member" : "Guest"}
                                        </Badge>
                                        {reg.sponsorPoolId && (
                                            <Badge className="bg-purple-600 text-white font-bold uppercase tracking-tighter text-[9px] px-2 py-0.5">
                                                Sponsored
                                            </Badge>
                                        )}
                                    </div>
                                </TableCell>
                                <TableCell className="py-4">
                                    <ClientCurrency amount={parseFloat(reg.amountPaid || "0")} className="font-bold text-black text-sm" />
                                </TableCell>
                                <TableCell className="py-4">
                                    {(() => {
                                        const total = rowTotal(reg);
                                        const paid = parseFloat(reg.amountPaid || "0");
                                        const outstanding = Math.max(0, total - paid);
                                        return outstanding > 0 ? (
                                            <ClientCurrency amount={outstanding} className="font-bold text-red-600 text-sm" />
                                        ) : (
                                            <span className="font-bold text-green-600 text-sm">None</span>
                                        );
                                    })()}
                                </TableCell>
                                <TableCell className="py-4">
                                    {reg.checkInTime ? (
                                        <div className="flex flex-col gap-0.5">
                                            <span className="font-bold text-green-700 text-sm">{format(new Date(reg.checkInTime), "HH:mm")}</span>
                                            <span className="text-[9px] text-gray-400 uppercase font-bold tracking-tighter">By: {reg.checkInBy || 'Self'}</span>
                                        </div>
                                    ) : (
                                        <span className="text-gray-200">—</span>
                                    )}
                                </TableCell>
                                <TableCell className="py-4">
                                    {reg.checkOutTime ? (
                                        <div className="flex flex-col gap-0.5">
                                            <span className="font-bold text-blue-700 text-sm">{format(new Date(reg.checkOutTime), "HH:mm")}</span>
                                            <span className="text-[9px] text-gray-400 uppercase font-bold tracking-tighter">By: {reg.checkOutBy || 'Self'}</span>
                                        </div>
                                    ) : (
                                        <span className="text-gray-200">—</span>
                                    )}
                                </TableCell>
                                <TableCell className="py-4">
                                    <Badge 
                                        variant={reg.status === 'PAID' || reg.status === 'ATTENDED' ? 'default' : 'secondary'} 
                                        className={`font-black uppercase tracking-tighter text-[9px] px-2 py-0.5 ${
                                            reg.status === 'ATTENDED' ? 'bg-green-600' : 
                                            reg.status === 'PAID' ? 'bg-blue-600' : ''
                                        }`}
                                    >
                                        {reg.status}
                                    </Badge>
                                </TableCell>
                                 <TableCell className="py-4 text-right">
                                    <div className="flex items-center justify-end gap-1">
                                        <WaiverToggleButton registrationId={reg.id} checkInWaiver={!!reg.checkInWaiver} />
                                        <Button size="icon" variant="ghost" className="h-8 w-8 hover:bg-emerald-50" asChild title="Print Delegate Tag">
                                            <Link href={`/programmes/registrations/${reg.id}/tag`} target="_blank">
                                                <IdCard className="h-4 w-4 text-emerald-700" />
                                            </Link>
                                        </Button>
                                        <Button size="icon" variant="ghost" className="h-8 w-8 hover:bg-blue-50" asChild title="Print Access Slip">
                                            <Link href={`/programmes/registrations/${reg.id}/slip`} target="_blank">
                                                <Printer className="h-4 w-4 text-blue-600" />
                                            </Link>
                                        </Button>
                                        {(reg.status === 'PAID' || reg.status === 'ATTENDED' || reg.status === 'REGISTERED') && (
                                            <Button size="icon" variant="ghost" className="h-8 w-8 hover:bg-green-50" asChild title="Download Certificate">
                                                <Link href={`/api/programmes/registrations/${reg.id}/certificate`} target="_blank">
                                                    <Award className="h-4 w-4 text-green-600" />
                                                </Link>
                                            </Button>
                                        )}
                                        {(reg.status === 'PAID' || reg.status === 'REGISTERED' || reg.status === 'ATTENDED') && (
                                            <MarkAttendanceButton registrationId={reg.id} status={reg.status} userName={reg.name} checkOutTime={reg.checkOutTime} />
                                        )}
                                        <DeleteRegistrationButton registrationId={reg.id} userName={reg.name} />
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                    <TableFooter className="bg-gray-50">
                        <TableRow>
                            <TableCell colSpan={6} className="py-3 text-xs font-bold uppercase tracking-wider text-gray-700">
                                Totals ({registrations.length} registered • {paidCount} paid • {partialCount} partial)
                            </TableCell>
                            <TableCell className="py-3">
                                <div className="text-[10px] font-bold uppercase text-gray-500">Collected</div>
                                <ClientCurrency amount={totals.collected} className="font-bold text-green-700 text-sm" />
                            </TableCell>
                            <TableCell className="py-3">
                                <div className="text-[10px] font-bold uppercase text-gray-500">Outstanding</div>
                                {totalOutstanding > 0 ? (
                                    <ClientCurrency amount={totalOutstanding} className="font-bold text-red-600 text-sm" />
                                ) : (
                                    <span className="font-bold text-green-600 text-sm">None</span>
                                )}
                            </TableCell>
                            <TableCell colSpan={4} className="py-3 text-right">
                                <div className="text-[10px] font-bold uppercase text-gray-500">Expected</div>
                                <ClientCurrency amount={totals.expected} className="font-bold text-black text-sm" />
                            </TableCell>
                        </TableRow>
                    </TableFooter>
                </Table>
            </div>

            {/* Note clarifying Attendee Table vs Total Gateway Inflows */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 text-xs text-slate-800 shadow-xs">
                <div className="flex items-center gap-2.5">
                    <Receipt className="h-4 w-4 text-emerald-700 shrink-0" />
                    <span>
                        <strong className="text-emerald-950">Attendee Table Subtotal:</strong> The <strong>NGN {totals.collected.toLocaleString()}</strong> above reflects attendee seat records. Full gateway inflows including upfront <strong>Sponsorship Pools</strong> and <strong>Bulk Delegations</strong> are detailed in the Complete Financial Audit.
                    </span>
                </div>
                <Button variant="outline" size="sm" asChild className="h-8 text-xs shrink-0 border-emerald-300 text-emerald-800 bg-white hover:bg-emerald-100 font-semibold shadow-xs">
                    <Link href={`/dashboard/admin/programmes/${programmeId}/analytics`}>
                        <BarChart3 className="h-3.5 w-3.5 mr-1.5 text-emerald-600" /> View Financial Audit
                    </Link>
                </Button>
            </div>
        </div>
    )
}

function WaiverToggleButton({ registrationId, checkInWaiver }: { registrationId: string, checkInWaiver: boolean }) {
    const [isLoading, setIsLoading] = useState(false)
    const [waiver, setWaiver] = useState(checkInWaiver)

    const handleToggle = async () => {
        setIsLoading(true)
        try {
            const result = await toggleCheckInWaiver(registrationId)
            if (result.success) {
                setWaiver(result.checkInWaiver!)
                toast.success(result.checkInWaiver ? "Check-in waiver granted" : "Check-in waiver revoked")
            } else {
                toast.error(result.error || "Failed to toggle waiver")
            }
        } catch (error) {
            toast.error("An unexpected error occurred")
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <Button 
            size="icon" 
            variant="ghost" 
            className={`h-8 w-8 ${waiver ? 'hover:bg-amber-50 text-amber-600' : 'hover:bg-gray-50 text-gray-400'}`} 
            onClick={handleToggle}
            disabled={isLoading}
            title={waiver ? "Revoke Waiver" : "Grant Waiver"}
        >
            {waiver ? <ShieldCheck className="h-4 w-4 text-amber-600" /> : <ShieldAlert className="h-4 w-4" />}
        </Button>
    )
}
