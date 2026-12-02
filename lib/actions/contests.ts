"use server";

import { db } from "@/lib/db";
import {
  contestEvents,
  contestPhases,
  contestRepresentatives,
  contestTimetable,
  contestCalls,
  contestScores,
  contestResults,
  contestWritten,
  contestPayments,
  organizations,
  users,
  officials,
  meetings,
  payments,
  financeTransactions,
  notifications,
} from "@/lib/db/schema";
import { eq, and, desc, asc, inArray, sql, gte, lte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getServerSession } from "@/lib/session";
import { v4 as uuidv4 } from "uuid";
import { RRule } from "rrule";
import { getEffectiveAmount } from "@/lib/pricing";
import { initializePayment, verifyPayment } from "@/lib/payments";
import { sendEmail } from "@/lib/email";

const ContestSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  category: z.enum(["QURAN", "DEBATE", "WRITTEN", "OTHER"]),
  format: z.enum(["PHYSICAL", "VIRTUAL", "HYBRID"]).default("PHYSICAL"),
  year: z.coerce.number().int(),
  level: z.enum(["NATIONAL", "STATE", "LOCAL_GOVERNMENT", "BRANCH"]),
  rruleString: z.string().optional().nullable(),
  targetAudience: z.enum(["PUBLIC", "MEMBERS", "BROTHERS", "SISTERS", "CHILDREN", "YOUTH", "ELDERS"]).default("PUBLIC"),
  paymentRequired: z.boolean().default(false),
  amount: z.coerce.number().default(0),
  earlyBirdAmount: z.preprocess((v) => (v === "" || v == null ? null : Number(String(v).replace(/,/g, ""))), z.number().nullable().optional()),
  earlyBirdDeadline: z.preprocess((v) => (!v ? null : new Date(v as string)), z.date().nullable().optional()),
  allowInstallments: z.boolean().default(false),
  minInstallmentAmount: z.coerce.number().default(0),
  hasCertificate: z.boolean().default(false),
});

export async function createContest(data: z.infer<typeof ContestSchema>, organizationId: string) {
  const session = await getServerSession();
  if (!session?.user?.id) return { success: false, error: "Unauthorized" };
  const parsed = ContestSchema.parse(data);
  let orgId = organizationId;
  let [org] = orgId ? await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1) : [null as any];
  if (!org) {
    // Fallback to creator's organization (official org or first userRole)
    const fallbackId = (session.user as any).officialOrganizationId || (session.user as any).organizationId;
    if (fallbackId) {
      const [fb] = await db.select().from(organizations).where(eq(organizations.id, fallbackId)).limit(1);
      if (fb) { org = fb; orgId = fb.id; }
    }
  }
  if (!org) {
    const [nat] = await db.select().from(organizations).where(eq(organizations.level, "NATIONAL" as any)).limit(1);
    if (nat) { org = nat; orgId = nat.id; }
  }
  if (!org) return { success: false, error: "Organization not found" };
  const contestId = uuidv4();
  const seriesId = uuidv4();
  await db.insert(contestEvents).values({
    id: contestId,
    organizationId: orgId,
    title: parsed.title,
    description: parsed.description || null,
    category: parsed.category as any,
    format: parsed.format as any,
    year: parsed.year,
    level: parsed.level as any,
    status: "DRAFT" as any,
    rruleString: parsed.rruleString || null,
    seriesId,
    targetAudience: parsed.targetAudience as any,
    paymentRequired: parsed.paymentRequired,
    amount: parsed.amount.toFixed(2) as any,
    earlyBirdAmount: parsed.earlyBirdAmount != null ? Number(parsed.earlyBirdAmount).toFixed(2) as any : null,
    earlyBirdDeadline: parsed.earlyBirdDeadline as any,
    allowInstallments: parsed.allowInstallments,
    minInstallmentAmount: parsed.minInstallmentAmount.toFixed(2) as any,
    hasCertificate: parsed.hasCertificate,
    createdBy: session.user.id,
  });

  // Auto-generate phases from rrule if provided, else create single PRELIM phase
  if (parsed.rruleString) {
    try {
      const rule = RRule.fromString(parsed.rruleString);
      const start = new Date(parsed.year, 0, 1);
      const end = new Date(parsed.year, 11, 31);
      const dates = rule.between(start, end, true).slice(0, 20);
      let phaseNo = 1;
      for (const d of dates) {
        await db.insert(contestPhases).values({
          id: uuidv4(),
          contestId,
          phaseNo: phaseNo++,
          title: `Phase ${phaseNo - 1}`,
          type: phaseNo <= 2 ? "PRELIM" as any : phaseNo === 3 ? "SEMI" as any : "FINAL" as any,
          level: parsed.level as any,
          organizationId: orgId,
          startAt: d,
          status: "SCHEDULED" as any,
        });
      }
    } catch {}
  } else {
    await db.insert(contestPhases).values({
      id: uuidv4(),
      contestId,
      phaseNo: 1,
      title: "Preliminary",
      type: "PRELIM" as any,
      level: parsed.level as any,
      organizationId: orgId,
      status: "SCHEDULED" as any,
    });
  }

  revalidatePath("/dashboard/contests");
  return { success: true, contestId };
}

export async function getContestPhases(contestId: string) {
  return db.select().from(contestPhases).where(eq(contestPhases.contestId, contestId)).orderBy(asc(contestPhases.phaseNo));
}

export async function openContest(contestId: string) {
  const session = await getServerSession();
  if (!session?.user?.id) return { success: false, error: "Unauthorized" };
  await db.update(contestEvents).set({ status: "OPEN" as any, updatedAt: new Date() } as any).where(eq(contestEvents.id, contestId));

  // Notify jurisdiction
  const [contest] = await db.select().from(contestEvents).where(eq(contestEvents.id, contestId)).limit(1);
  if (contest) {
    const lvl = String(contest.level).replace(/_/g, " ");
    await db.insert(notifications).values({
      userId: session.user.id,
      title: `Contest Open [${lvl}]`,
      message: `"${contest.title}" organized by ${lvl} is now open for representative submission.`,
      type: "INFO" as any,
      actionUrl: `/contests-live/${contestId}`,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as any);
  }
  revalidatePath("/dashboard/contests");
  revalidatePath(`/dashboard/contests/${contestId}`);
  revalidatePath("/contests-live");
  revalidatePath(`/contests-live/${contestId}`);
  return { success: true };
}

export async function updateContestStatus(
  contestId: string,
  status: "DRAFT" | "OPEN" | "ONGOING" | "CLOSED" | "COMPLETED"
) {
  const session = await getServerSession();
  if (!session?.user?.id) return { success: false, error: "Unauthorized" };
  if (status === "OPEN") {
    return openContest(contestId);
  }
  await db
    .update(contestEvents)
    .set({ status: status as any, updatedAt: new Date() } as any)
    .where(eq(contestEvents.id, contestId));
  revalidatePath("/dashboard/contests");
  revalidatePath(`/dashboard/contests/${contestId}`);
  revalidatePath("/contests-live");
  revalidatePath(`/contests-live/${contestId}`);
  return { success: true };
}

export async function getContests() {
  const rows = await db
    .select({ contest: contestEvents, org: organizations })
    .from(contestEvents)
    .leftJoin(organizations, eq(contestEvents.organizationId, organizations.id))
    .orderBy(desc(contestEvents.year), desc(contestEvents.createdAt));

  const counts = await db
    .select({
      contestId: contestRepresentatives.contestId,
      count: sql<number>`COUNT(*)`,
    })
    .from(contestRepresentatives)
    .groupBy(contestRepresentatives.contestId);
  const countMap = new Map(counts.map((c) => [c.contestId, Number(c.count)]));

  return rows.map((r) => ({
    ...r.contest,
    organizationName: r.org?.name || "National",
    representativeCount: countMap.get(r.contest.id) || 0,
  }));
}

export async function getContestById(id: string) {
  const [row] = await db
    .select({ contest: contestEvents, org: organizations })
    .from(contestEvents)
    .leftJoin(organizations, eq(contestEvents.organizationId, organizations.id))
    .where(eq(contestEvents.id, id))
    .limit(1);
  if (!row) return null;
  return { ...row.contest, organizationName: row.org?.name || "National" };
}

export async function getActiveContests() {
  return db
    .select()
    .from(contestEvents)
    .where(inArray(contestEvents.status, ["OPEN", "ONGOING"] as any))
    .orderBy(desc(contestEvents.year), desc(contestEvents.createdAt));
}

export async function getContestRepresentatives(contestId: string, phaseId?: string) {
  const whereClause = phaseId
    ? and(eq(contestRepresentatives.contestId, contestId), eq(contestRepresentatives.phaseId, phaseId))
    : eq(contestRepresentatives.contestId, contestId);

  const rows = await db
    .select({
      rep: contestRepresentatives,
      orgName: organizations.name,
      phaseTitle: contestPhases.title,
      phaseNo: contestPhases.phaseNo,
    })
    .from(contestRepresentatives)
    .leftJoin(organizations, eq(contestRepresentatives.organizationId, organizations.id))
    .leftJoin(contestPhases, eq(contestRepresentatives.phaseId, contestPhases.id))
    .where(whereClause)
    .orderBy(desc(contestRepresentatives.createdAt));

  return rows.map((r) => ({
    ...r.rep,
    organizationName: r.orgName || "—",
    phaseTitle: r.phaseTitle || "Phase 1",
    phaseNo: r.phaseNo ?? 1,
  }));
}

export async function removeContestRepresentative(representativeId: string, contestId: string) {
  const session = await getServerSession();
  if (!session?.user?.id) return { success: false, error: "Unauthorized" };
  await db.delete(contestRepresentatives).where(eq(contestRepresentatives.id, representativeId));
  revalidatePath(`/dashboard/contests/${contestId}`);
  revalidatePath(`/dashboard/contests`);
  return { success: true };
}

export async function submitRepresentatives(
  contestId: string,
  phaseId: string,
  participants: { name: string; userId?: string; category?: string }[],
  organizationId: string
) {
  const session = await getServerSession();
  if (!session?.user?.id) return { success: false, error: "Unauthorized" };
  const [contest] = await db.select().from(contestEvents).where(eq(contestEvents.id, contestId)).limit(1);
  if (!contest) return { success: false, error: "Contest not found" };
  if (contest.status !== "OPEN" && contest.status !== "ONGOING") return { success: false, error: "Contest not open" };

  // Ensure valid phaseId belonging to this contest
  let resolvedPhaseId = phaseId;
  const phases = await db.select().from(contestPhases).where(eq(contestPhases.contestId, contestId)).orderBy(asc(contestPhases.phaseNo));
  if (!phases.some((p) => p.id === resolvedPhaseId)) {
    if (phases.length > 0) {
      resolvedPhaseId = phases[0].id;
    } else {
      const newPhaseId = uuidv4();
      await db.insert(contestPhases).values({
        id: newPhaseId,
        contestId,
        phaseNo: 1,
        title: "Preliminary",
        type: "PRELIM" as any,
        level: contest.level as any,
        organizationId: contest.organizationId,
        status: "SCHEDULED" as any,
      });
      resolvedPhaseId = newPhaseId;
    }
  }

  // Ensure valid organizationId
  const resolvedOrgId =
    organizationId ||
    (session.user as any).officialOrganizationId ||
    (session.user as any).organizationId ||
    contest.organizationId ||
    "";

  const effective = getEffectiveAmount({
    amount: contest.amount as any,
    earlyBirdAmount: (contest as any).earlyBirdAmount,
    earlyBirdDeadline: (contest as any).earlyBirdDeadline,
  });

  const created: string[] = [];
  for (const p of participants) {
    const trimmed = p.name?.trim();
    if (!trimmed) continue;
    const id = uuidv4();
    await db.insert(contestRepresentatives).values({
      id,
      contestId,
      phaseId: resolvedPhaseId,
      organizationId: resolvedOrgId,
      participantName: trimmed,
      participantUserId: p.userId || null,
      category: p.category || null,
      status: "REGISTERED" as any,
      lockedAmount: contest.paymentRequired ? effective.toFixed(2) as any : null,
      paymentStatus: contest.paymentRequired ? "PENDING" as any : "SUCCESS" as any,
    } as any);
    created.push(id);
  }
  revalidatePath(`/dashboard/contests/${contestId}`);
  revalidatePath(`/dashboard/contests/${contestId}/phases/${resolvedPhaseId}`);
  revalidatePath(`/contests-live/${contestId}`);
  return { success: true, ids: created, amount: contest.paymentRequired ? effective : 0 };
}

export async function initializeContestPayment(representativeId: string, amount?: number) {
  const [rep] = await db.select().from(contestRepresentatives).where(eq(contestRepresentatives.id, representativeId)).limit(1);
  if (!rep) return { success: false, error: "Representative not found" };
  const [contest] = await db.select().from(contestEvents).where(eq(contestEvents.id, rep.contestId)).limit(1);
  if (!contest) return { success: false, error: "Contest not found" };
  const total = rep.lockedAmount ? Number(rep.lockedAmount) : getEffectiveAmount(contest as any);
  const toPay = amount ?? total;
  if (toPay <= 0) return { success: false, error: "No payment required" };

  // Fetch org paystack subaccount
  const session = await getServerSession();
  const [org] = await db.select().from(organizations).where(eq(organizations.id, rep.organizationId)).limit(1);
  const res = await initializePayment({
    email: session?.user?.email || "contest@tmcng.net",
    amount: toPay,
    callbackUrl: `${process.env.NEXT_PUBLIC_APP_URL}/contests-live/${rep.contestId}/verify?rep=${representativeId}`,
    subaccount: (org as any)?.paystackSubaccountCode || undefined,
    metadata: { representativeId, contestId: rep.contestId, type: "CONTEST_FEE" },
  });
  if (res.success && res.reference) {
    await db.update(contestRepresentatives).set({ paymentRef: res.reference } as any).where(eq(contestRepresentatives.id, representativeId));
  }
  return res;
}

export async function verifyContestPayment(representativeId: string, reference: string) {
  const res = await verifyPayment(reference);
  if (!res.success || res.data?.status !== "success") return { success: false, error: "Verification failed" };
  const amount = Number(res.data.amount || 0);
  await db.update(contestRepresentatives).set({ paymentStatus: "SUCCESS" as any, status: "PAID" as any } as any).where(eq(contestRepresentatives.id, representativeId));
  // Create payment record
  const [rep] = await db.select().from(contestRepresentatives).where(eq(contestRepresentatives.id, representativeId)).limit(1);
  if (rep) {
    const [pay] = await db
      .insert(payments)
      .values({
        id: uuidv4(),
        userId: rep.participantUserId || null,
        organizationId: rep.organizationId,
        amount: amount.toFixed(2) as any,
        currency: "NGN",
        status: "SUCCESS" as any,
        paymentType: "CONTEST_FEE" as any,
        paystackRef: reference,
        description: `Contest fee for ${rep.participantName}`,
        paidAt: new Date(),
      } as any)
      .$returningId();
    await db.insert(contestPayments).values({ id: uuidv4(), representativeId, paymentId: pay.id, amount: amount.toFixed(2) as any } as any);
    await db.insert(financeTransactions).values({
      organizationId: rep.organizationId,
      type: "INFLOW" as any,
      amount: amount.toFixed(2) as any,
      category: "CONTEST_FEE",
      description: `Contest fee: ${rep.participantName}`,
      performedBy: rep.participantUserId || rep.organizationId,
      date: new Date(),
      metadata: { reference } as any,
    } as any);
  }
  return { success: true };
}

export async function generateTimetable(phaseId: string) {
  const reps = await db.select().from(contestRepresentatives).where(eq(contestRepresentatives.phaseId, phaseId));
  if (reps.length === 0) return { success: false, error: "No representatives" };
  await db.delete(contestTimetable).where(eq(contestTimetable.phaseId, phaseId));
  // Avoid duplicating already-queued calls for this phase
  const existingCalls = await db.select().from(contestCalls).where(eq(contestCalls.phaseId, phaseId));
  const alreadyInQueue = new Set(existingCalls.map((c) => c.participantId));
  let nextOrder = existingCalls.reduce((max, c) => Math.max(max, c.queueOrder), 0) + 1;

  const [phase] = await db.select().from(contestPhases).where(eq(contestPhases.id, phaseId)).limit(1);
  const base = phase?.startAt ? new Date(phase.startAt) : new Date();
  for (let i = 0; i < reps.length; i++) {
    await db.insert(contestTimetable).values({
      id: uuidv4(),
      phaseId,
      participantId: reps[i].id,
      slotOrder: i + 1,
      scheduledAt: new Date(base.getTime() + i * 5 * 60000),
      durationMin: 5,
    } as any);
    if (!alreadyInQueue.has(reps[i].id)) {
      await db.insert(contestCalls).values({
        id: uuidv4(),
        phaseId,
        participantId: reps[i].id,
        queueOrder: nextOrder++,
        status: "QUEUED" as any,
      } as any);
    }
  }
  return { success: true };
}

export async function callParticipant(callId: string) {
  const session = await getServerSession();
  if (!session?.user?.id) return { success: false, error: "Unauthorized" };
  const [call] = await db.select().from(contestCalls).where(eq(contestCalls.id, callId)).limit(1);
  if (!call) return { success: false, error: "Call not found" };
  // Ensure Live room exists for phase
  const [phase] = await db.select().from(contestPhases).where(eq(contestPhases.id, call.phaseId)).limit(1);
  let liveRoomId = call.liveRoomId;
  if (!liveRoomId && phase?.meetingId) {
    const [mt] = await db.select().from(meetings).where(eq(meetings.id, phase.meetingId)).limit(1);
    liveRoomId = mt?.virtualRoomId || `contest-${phase.id}-${callId}`;
  }
  if (!liveRoomId) liveRoomId = `contest-${phase?.id}-${callId}`;
  await db.update(contestCalls).set({ status: "CALLED" as any, liveRoomId, calledAt: new Date(), calledBy: session.user.id } as any).where(eq(contestCalls.id, callId));
  await db.update(contestRepresentatives).set({ status: "CALLED" as any } as any).where(eq(contestRepresentatives.id, call.participantId));
  return { success: true, liveRoomId };
}

export async function submitScore(callId: string, criteria: Record<string, number>, comment?: string) {
  const session = await getServerSession();
  if (!session?.user?.id) return { success: false, error: "Unauthorized" };
  const total = Object.values(criteria).reduce((a, b) => a + Number(b), 0);
  const [existing] = await db.select().from(contestScores).where(and(eq(contestScores.callId, callId), eq(contestScores.judgeId, session.user.id))).limit(1);
  if (existing) {
    await db.update(contestScores).set({ criteria: criteria as any, total, comment: comment || null } as any).where(eq(contestScores.id, existing.id));
  } else {
    await db.insert(contestScores).values({ id: uuidv4(), callId, judgeId: session.user.id, criteria: criteria as any, total, comment: comment || null } as any);
  }
  // Check if all judges scored (at least 1 for now, promote to GRADING)
  await db.update(contestCalls).set({ status: "GRADING" as any } as any).where(eq(contestCalls.id, callId));
  return { success: true, total };
}

export async function completeCall(callId: string) {
  await db.update(contestCalls).set({ status: "COMPLETED" as any, completedAt: new Date() } as any).where(eq(contestCalls.id, callId));
  return { success: true };
}

export async function computePhaseResults(phaseId: string, promoteCount: number = 3) {
  const calls = await db.select().from(contestCalls).where(eq(contestCalls.phaseId, phaseId));
  if (calls.length === 0) return { success: false, error: "No calls in queue yet", results: [] };
  const scores = await db.select().from(contestScores).where(inArray(contestScores.callId, calls.map((c) => c.id)));
  if (scores.length === 0) return { success: false, error: "No scores submitted yet", results: [] };
  const byParticipant = new Map<string, number[]>();
  for (const s of scores) {
    const call = calls.find((c) => c.id === s.callId);
    if (!call) continue;
    if (!byParticipant.has(call.participantId)) byParticipant.set(call.participantId, []);
    byParticipant.get(call.participantId)!.push(s.total);
  }
  const results: { participantId: string; avg: number; total: number }[] = [];
  for (const [pid, arr] of byParticipant.entries()) {
    const total = arr.reduce((a, b) => a + b, 0);
    const avg = arr.length ? total / arr.length : 0;
    results.push({ participantId: pid, avg, total });
  }
  if (results.length === 0) return { success: false, error: "No scores submitted yet", results: [] };
  results.sort((a, b) => b.avg - a.avg);

  // participantId is contestRepresentatives.id — look up names for the result rows
  const repRows = await db.select({ id: contestRepresentatives.id, name: contestRepresentatives.participantName })
    .from(contestRepresentatives)
    .where(inArray(contestRepresentatives.id, results.map((r) => r.participantId)));
  const nameById = new Map(repRows.map((r) => [r.id, r.name]));

  await db.delete(contestResults).where(eq(contestResults.phaseId, phaseId));
  const finalResults: any[] = [];
  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    const rank = i + 1;
    const promoted = i < promoteCount;
    const avgScore = r.avg.toFixed(2);
    await db.insert(contestResults).values({
      id: uuidv4(),
      phaseId,
      participantId: r.participantId,
      totalScore: r.total,
      avgScore: avgScore as any,
      rank,
      promoted,
    } as any);
    if (promoted) {
      await db.update(contestRepresentatives).set({ status: "PROMOTED" as any } as any).where(eq(contestRepresentatives.id, r.participantId));
    }
    finalResults.push({
      participantId: r.participantId,
      participantName: nameById.get(r.participantId) || "Participant",
      totalScore: r.total,
      avgScore,
      rank,
      promoted,
      isWinner: rank === 1,
    });
  }
  // Auto-create next phase representatives for promoted
  const [phase] = await db.select().from(contestPhases).where(eq(contestPhases.id, phaseId)).limit(1);
  if (phase && promoteCount > 0) {
    const nextPhaseNo = phase.phaseNo + 1;
    const [nextPhase] = await db.select().from(contestPhases).where(and(eq(contestPhases.contestId, phase.contestId), eq(contestPhases.phaseNo, nextPhaseNo))).limit(1);
    if (nextPhase) {
      const promotedIds = results.slice(0, promoteCount).map((r) => r.participantId);
      const reps = await db.select().from(contestRepresentatives).where(inArray(contestRepresentatives.id, promotedIds));
      for (const rep of reps) {
        await db.insert(contestRepresentatives).values({
          id: uuidv4(),
          contestId: rep.contestId,
          phaseId: nextPhase.id,
          organizationId: rep.organizationId,
          participantName: rep.participantName,
          participantUserId: rep.participantUserId,
          category: rep.category,
          status: "REGISTERED" as any,
        } as any);
      }
    }
  }
  return { success: true, results: finalResults };
}

export async function submitWritten(phaseId: string, participantId: string, answer: any, html?: string, plainText?: string, prompt?: string) {
  const [existing] = await db.select().from(contestWritten).where(and(eq(contestWritten.phaseId, phaseId), eq(contestWritten.participantId, participantId))).limit(1);
  if (existing) {
    await db.update(contestWritten).set({ answer: answer as any, html: html || null, plainText: plainText || null, prompt: prompt || null, submittedAt: new Date(), status: "SUBMITTED" as any, timeSpentSec: 0 } as any).where(eq(contestWritten.id, existing.id));
    return { success: true, id: existing.id };
  }
  const id = uuidv4();
  await db.insert(contestWritten).values({
    id,
    phaseId,
    participantId,
    prompt: prompt || null,
    answer: answer as any,
    html: html || null,
    plainText: plainText || null,
    submittedAt: new Date(),
    status: "SUBMITTED" as any,
  } as any);
  return { success: true, id };
}

export async function getLiveQueue(phaseId: string) {
  const rows = await db
    .select({
      call: contestCalls,
      participantName: contestRepresentatives.participantName,
      organizationName: organizations.name,
    })
    .from(contestCalls)
    .leftJoin(contestRepresentatives, eq(contestCalls.participantId, contestRepresentatives.id))
    .leftJoin(organizations, eq(contestRepresentatives.organizationId, organizations.id))
    .where(eq(contestCalls.phaseId, phaseId))
    .orderBy(asc(contestCalls.queueOrder));

  return rows.map((r) => ({
    ...r.call,
    participantName: r.participantName || "Participant",
    organizationName: r.organizationName || "—",
  }));
}

export async function getContestResults(phaseId: string) {
  const rows = await db.select().from(contestResults).where(eq(contestResults.phaseId, phaseId)).orderBy(asc(contestResults.rank));
  if (rows.length === 0) return [];
  const repRows = await db.select({ id: contestRepresentatives.id, name: contestRepresentatives.participantName })
    .from(contestRepresentatives)
    .where(inArray(contestRepresentatives.id, rows.map((r) => r.participantId)));
  const nameById = new Map(repRows.map((r) => [r.id, r.name]));
  return rows.map((r) => ({
    ...r,
    participantName: nameById.get(r.participantId) || "Participant",
    isWinner: r.rank === 1,
  }));
}
