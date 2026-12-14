import { calcGroup } from "./domain";
import type { Contribution, DB, Group, ID, Payout, Slot } from "./types";

let counter = 0;
/** Short unique id with a readable prefix, e.g. PAY-LX3K9-0001 */
export function newId(prefix: string): ID {
  counter = (counter + 1) % 100000;
  return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-5)}${String(counter).padStart(4, "0")}`;
}

/** Slots and their scheduled payouts are created together with the group. */
export function makeGroupSeats(g: Group, id: (p: string) => ID = newId): { slots: Slot[]; payouts: Payout[] } {
  const calc = calcGroup(g);
  const slots: Slot[] = [];
  const payouts: Payout[] = [];
  for (let pos = 1; pos <= g.slotCount; pos++) {
    const slot: Slot = { id: id("SLT"), groupId: g.id, position: pos, originalMemberId: null, holderId: null };
    slots.push(slot);
    payouts.push({
      id: id("PO"),
      slotId: slot.id,
      groupId: g.id,
      scheduledDate: calc.payoutDates[pos - 1],
      scheduledAmount: calc.payoutPerSlot,
      voidedReleases: [],
    });
  }
  return { slots, payouts };
}

/** "The system then creates that slot's full contribution schedule." */
export function makeSchedule(g: Group, slot: Slot, personId: ID, id: (p: string) => ID = newId): Contribution[] {
  return calcGroup(g).dueDates.map((dueDate, i) => ({
    id: id("CON"),
    slotId: slot.id,
    groupId: g.id,
    period: i + 1,
    dueDate,
    amountDue: g.contribution,
    payerId: personId,
  }));
}

/**
 * Groups have no fixed member limit: the number of slots is the number of
 * members. Whenever a member joins or leaves, positions are renumbered and
 * the periods, due dates, payout amount and payout dates are recalculated
 * from the current member count. Paid periods and released payouts are never removed or changed.
 */
export function resyncGroup(d: DB, groupId: ID, id: (p: string) => ID = newId) {
  const g = d.groups.find((x) => x.id === groupId);
  if (!g) return;
  const slots = d.slots.filter((s) => s.groupId === groupId).sort((a, b) => a.position - b.position);
  slots.forEach((s, i) => (s.position = i + 1));
  g.slotCount = slots.length;
  g.dueDates = undefined;
  g.payoutDates = undefined;
  g.payoutAmount = undefined;
  const calc = calcGroup(g);
  const paidIds = new Set<ID>();
  for (const p of d.payments) if (!p.voided) for (const a of p.allocations) paidIds.add(a.contributionId);
  for (const s of slots) {
    const mine = d.contributions.filter((c) => c.slotId === s.id);
    for (let i = 0; i < calc.periods; i++) {
      const ex = mine.find((c) => c.period === i + 1);
      if (ex) {
        if (!paidIds.has(ex.id)) {
          ex.dueDate = calc.dueDates[i];
          ex.amountDue = g.contribution;
        }
      } else if (s.holderId) {
        // The original member always pays, even after the slot's payout was sold.
        d.contributions.push({ id: id("CON"), slotId: s.id, groupId, period: i + 1, dueDate: calc.dueDates[i], amountDue: g.contribution, payerId: s.originalMemberId ?? s.holderId });
      }
    }
    const extra = new Set(mine.filter((c) => c.period > calc.periods && !paidIds.has(c.id)).map((c) => c.id));
    if (extra.size) d.contributions = d.contributions.filter((c) => !extra.has(c.id));
    const po = d.payouts.find((p) => p.slotId === s.id);
    if (!po) {
      d.payouts.push({ id: id("PO"), slotId: s.id, groupId, scheduledDate: calc.payoutDates[s.position - 1], scheduledAmount: calc.payoutPerSlot, voidedReleases: [] });
    } else if (!po.release) {
      po.scheduledDate = calc.payoutDates[s.position - 1];
      po.scheduledAmount = calc.payoutPerSlot;
    }
  }
}

/** Adds a member at the next payout position, then recalculates the group. */
export function addMemberSlot(d: DB, groupId: ID, personId: ID, joinedAt: string, id: (p: string) => ID = newId): Slot {
  const n = d.slots.filter((s) => s.groupId === groupId).length;
  const slot: Slot = { id: id("SLT"), groupId, position: n + 1, originalMemberId: personId, holderId: personId, joinedAt };
  d.slots.push(slot);
  resyncGroup(d, groupId, id);
  return slot;
}
