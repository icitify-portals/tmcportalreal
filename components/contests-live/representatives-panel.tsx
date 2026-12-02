"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { removeContestRepresentative, submitRepresentatives } from "@/lib/actions/contests";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Loader2, Plus, Search, Trash2, Users } from "lucide-react";

interface RepresentativeRow {
  id: string;
  contestId: string;
  phaseId: string | null;
  participantName: string;
  organizationName: string;
  phaseTitle: string;
  phaseNo: number;
  category: string | null;
  status: string | null;
  paymentStatus: string | null;
  lockedAmount: string | null;
  createdAt: Date | string | null;
}

export function RepresentativesPanel({
  contestId,
  phaseId,
  contestStatus,
  initialReps,
}: {
  contestId: string;
  phaseId?: string;
  contestStatus: string;
  initialReps: RepresentativeRow[];
}) {
  const router = useRouter();
  const [reps, setReps] = useState<RepresentativeRow[]>(initialReps);
  const [query, setQuery] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [namesText, setNamesText] = useState("");
  const [isPending, startTransition] = useTransition();

  const filtered = reps.filter((r) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      r.participantName.toLowerCase().includes(q) ||
      (r.organizationName || "").toLowerCase().includes(q) ||
      (r.status || "").toLowerCase().includes(q)
    );
  });

  function handleRemove(repId: string, name: string) {
    if (!confirm(`Remove "${name}" from this contest?`)) return;
    startTransition(async () => {
      const res = await removeContestRepresentative(repId, contestId);
      if (res.success) {
        setReps((prev) => prev.filter((r) => r.id !== repId));
        toast.success(`Removed ${name}`);
        router.refresh();
      } else {
        toast.error(res.error || "Failed to remove");
      }
    });
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const list = namesText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((name) => ({ name }));
    if (list.length === 0) return toast.error("Enter at least one name");
    startTransition(async () => {
      const res = await submitRepresentatives(contestId, phaseId || "", list, "");
      if (res.success) {
        toast.success(`Added ${list.length} representative(s)`);
        setNamesText("");
        setShowAdd(false);
        router.refresh();
      } else {
        toast.error(res.error || "Failed to add representatives");
      }
    });
  }

  const isOpen = contestStatus === "OPEN" || contestStatus === "ONGOING";

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Users className="h-5 w-5 text-emerald-700" />
            Submitted Representatives / Applicants ({reps.length})
          </CardTitle>
          <CardDescription>
            Participants submitted via the Contest Live module (no separate Forms/Competition application needed).
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or chapter..."
              className="pl-8 h-8 w-48 text-xs"
            />
          </div>
          {isOpen && (
            <Button
              size="sm"
              variant={showAdd ? "secondary" : "default"}
              className={!showAdd ? "bg-emerald-700 hover:bg-emerald-800" : ""}
              onClick={() => setShowAdd((v) => !v)}
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              Add Rep
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {showAdd && (
          <form onSubmit={handleAdd} className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 space-y-2">
            <label className="text-xs font-semibold text-emerald-900 block">
              Add Representatives (one full name per line)
            </label>
            <textarea
              value={namesText}
              onChange={(e) => setNamesText(e.target.value)}
              rows={3}
              placeholder={"e.g.\nIbrahim Abdullahi\nAisha Yusuf"}
              className="w-full rounded-md border bg-white p-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setShowAdd(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isPending} className="bg-emerald-700 hover:bg-emerald-800">
                {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
                Save Representatives
              </Button>
            </div>
          </form>
        )}

        {filtered.length === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            {reps.length === 0
              ? isOpen
                ? "No representatives submitted yet. Share the Apply link or click 'Add Rep' above."
                : "No representatives submitted yet. Open this contest first to accept applications."
              : "No applicants match your search."}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left">#</th>
                  <th className="px-3 py-2 text-left">Participant Name</th>
                  <th className="px-3 py-2 text-left">Jurisdiction</th>
                  <th className="px-3 py-2 text-left">Phase</th>
                  <th className="px-3 py-2 text-left">Status</th>
                  <th className="px-3 py-2 text-left">Payment</th>
                  <th className="px-3 py-2 text-left">Submitted</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((r, idx) => (
                  <tr key={r.id} className="hover:bg-muted/20">
                    <td className="px-3 py-2 text-xs text-muted-foreground">{idx + 1}</td>
                    <td className="px-3 py-2 font-medium">{r.participantName}</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">{r.organizationName}</td>
                    <td className="px-3 py-2 text-xs">
                      Phase {r.phaseNo}: {r.phaseTitle}
                    </td>
                    <td className="px-3 py-2">
                      <Badge
                        variant="outline"
                        className={
                          r.status === "PROMOTED"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : r.status === "CALLED"
                            ? "bg-blue-50 text-blue-700 border-blue-200"
                            : r.status === "PAID"
                            ? "bg-green-50 text-green-700 border-green-200"
                            : ""
                        }
                      >
                        {r.status || "REGISTERED"}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      <Badge
                        variant="outline"
                        className={
                          r.paymentStatus === "SUCCESS"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                        }
                      >
                        {r.paymentStatus || "SUCCESS"}
                      </Badge>
                      {r.lockedAmount && Number(r.lockedAmount) > 0 && (
                        <span className="ml-1.5 text-muted-foreground">₦{Number(r.lockedAmount).toLocaleString()}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {r.createdAt ? new Date(r.createdAt).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-red-600 hover:text-red-700 hover:bg-red-50"
                        disabled={isPending}
                        onClick={() => handleRemove(r.id, r.participantName)}
                        title="Remove representative"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
