"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateContestStatus } from "@/lib/actions/contests";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { CheckCircle2, Copy, ExternalLink, Loader2, Lock, Play, Rocket } from "lucide-react";

type ContestStatus = "DRAFT" | "OPEN" | "ONGOING" | "CLOSED" | "COMPLETED";

const STATUS_BADGE: Record<ContestStatus, string> = {
  DRAFT: "bg-amber-100 text-amber-800 border-amber-200",
  OPEN: "bg-emerald-600 text-white",
  ONGOING: "bg-blue-600 text-white",
  CLOSED: "bg-gray-600 text-white",
  COMPLETED: "bg-purple-600 text-white",
};

export function ContestStatusControls({
  contestId,
  currentStatus,
}: {
  contestId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<ContestStatus>((currentStatus as ContestStatus) || "DRAFT");
  const [isPending, startTransition] = useTransition();

  function changeStatus(next: ContestStatus) {
    startTransition(async () => {
      const res = await updateContestStatus(contestId, next);
      if (res.success) {
        setStatus(next);
        toast.success(`Contest status updated to ${next}`);
        router.refresh();
      } else {
        toast.error(res.error || "Failed to update contest status");
      }
    });
  }

  async function copyApplyLink() {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/contests-live/${contestId}/apply`;
    await navigator.clipboard.writeText(url);
    toast.success("Application link copied to clipboard");
  }

  return (
    <div className="rounded-xl border bg-white p-4 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Contest Status</span>
          <Badge className={STATUS_BADGE[status] || ""}>{status}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          {status === "DRAFT" && "This contest is hidden from the public. Click 'Open Contest' so jurisdictions and participants can apply."}
          {status === "OPEN" && "Open for representative submissions on /contests-live."}
          {status === "ONGOING" && "Contest is live / in progress. Submissions remain accepted."}
          {status === "CLOSED" && "Registration is closed. No new representatives can apply."}
          {status === "COMPLETED" && "Contest has concluded."}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {status === "DRAFT" && (
          <Button
            size="sm"
            disabled={isPending}
            onClick={() => changeStatus("OPEN")}
            className="bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Rocket className="h-4 w-4 mr-1.5" />}
            Open Contest
          </Button>
        )}

        {status === "OPEN" && (
          <>
            <Button size="sm" variant="outline" onClick={copyApplyLink}>
              <Copy className="h-3.5 w-3.5 mr-1.5" />
              Copy Apply Link
            </Button>
            <Button
              size="sm"
              disabled={isPending}
              onClick={() => changeStatus("ONGOING")}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Play className="h-3.5 w-3.5 mr-1.5" />}
              Mark Ongoing
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={isPending}
              onClick={() => changeStatus("CLOSED")}
            >
              <Lock className="h-3.5 w-3.5 mr-1.5" />
              Close Registration
            </Button>
          </>
        )}

        {status === "ONGOING" && (
          <>
            <Button size="sm" variant="outline" onClick={copyApplyLink}>
              <Copy className="h-3.5 w-3.5 mr-1.5" />
              Copy Apply Link
            </Button>
            <Button
              size="sm"
              disabled={isPending}
              onClick={() => changeStatus("COMPLETED")}
              className="bg-purple-600 hover:bg-purple-700 text-white"
            >
              {isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />}
              Mark Completed
            </Button>
          </>
        )}

        {(status === "CLOSED" || status === "COMPLETED") && (
          <Button
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={() => changeStatus("OPEN")}
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <ExternalLink className="h-3.5 w-3.5 mr-1.5" />}
            Re-Open Contest
          </Button>
        )}
      </div>
    </div>
  );
}
