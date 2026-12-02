"use client";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { submitRepresentatives, initializeContestPayment } from "@/lib/actions/contests";
import { PublicNav } from "@/components/layout/public-nav";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { ArrowLeft, Loader2, LogIn } from "lucide-react";

export default function ApplyContestPage() {
  const { id } = useParams() as { id: string };
  const router = useRouter();
  const { data: session, status } = useSession();
  const [names, setNames] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const participants = names
      .split("\n")
      .map((n) => n.trim())
      .filter(Boolean)
      .map((name) => ({ name }));

    if (participants.length === 0) {
      toast.error("Please enter at least one representative name");
      return;
    }

    setLoading(true);
    try {
      const orgs = await fetch("/api/organizations/authorized").then((r) => r.json()).catch(() => []);
      const orgId = Array.isArray(orgs) && orgs[0]?.id ? orgs[0].id : "";
      const phases = await fetch(`/api/contests/${id}/phases`).then((r) => r.json()).catch(() => []);
      const phaseId = Array.isArray(phases) && phases[0]?.id ? phases[0].id : "";

      const res = await submitRepresentatives(id, phaseId, participants, orgId);
      if (!res.success) {
        toast.error(res.error || "Failed to submit representatives");
        return;
      }

      if (res.amount && res.amount > 0 && res.ids?.length) {
        const pay = await initializeContestPayment(res.ids[0]);
        if (pay.success && (pay as any).authorizationUrl) {
          window.location.href = (pay as any).authorizationUrl;
        } else {
          toast.success(`Submitted ${participants.length} representative(s) — fee ₦${res.amount.toLocaleString()} each`);
          router.push(`/contests-live/${id}`);
        }
      } else {
        toast.success(`Submitted ${participants.length} representative(s) successfully`);
        router.push(`/contests-live/${id}`);
      }
    } catch (e: any) {
      toast.error(e.message || "An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <PublicNav />
      <div className="max-w-xl mx-auto px-4 py-8">
        <div className="mb-4">
          <Link href={`/contests-live/${id}`} className="inline-flex items-center text-xs font-semibold text-emerald-800 hover:underline gap-1">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Contest
          </Link>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Submit Contest Representatives</CardTitle>
            <CardDescription>
              Enter each participant&apos;s full name on a new line. Payment (if required) locks at the early-bird rate if before the deadline.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {status === "unauthenticated" ? (
              <div className="text-center py-6 space-y-3">
                <p className="text-sm text-muted-foreground">Please sign in to submit representatives for this contest.</p>
                <Button asChild className="bg-emerald-700 hover:bg-emerald-800">
                  <Link href={`/auth/signin?callbackUrl=/contests-live/${id}/apply`}>
                    <LogIn className="h-4 w-4 mr-2" /> Sign In to Continue
                  </Link>
                </Button>
              </div>
            ) : (
              <form onSubmit={onSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="rep-names">Participant Names (one per line)</Label>
                  <textarea
                    id="rep-names"
                    value={names}
                    onChange={(e) => setNames(e.target.value)}
                    rows={6}
                    placeholder={"e.g.\nIbrahim Abdullahi\nAisha Yusuf"}
                    className="w-full border rounded-md p-3 text-sm"
                    required
                  />
                </div>
                <Button type="submit" disabled={loading || status === "loading"} className="w-full bg-emerald-700 hover:bg-emerald-800">
                  {loading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  {loading ? "Submitting..." : "Submit Representatives"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
