"use client";

import { AlertTriangle, CalendarCheck2, Send } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { arrearsInGroup, remainingOn } from "@/lib/domain";
import { centsToInput, cn, formatDate, formatPeso, parsePeso, relativeDays, todayISO } from "@/lib/format";
import { useData } from "@/lib/store";
import type { ID, PaymentMethod } from "@/lib/types";
import { Modal } from "@/components/ui/modal";
import { Avatar, Button, Callout, Field, Input, MoneyInput, Select, StatusBadge } from "@/components/ui/primitives";

export function ReleasePayoutModal({ open, onClose, presetPayoutId }: { open: boolean; onClose: () => void; presetPayoutId?: ID }) {
  const data = useData();
  const [payoutId, setPayoutId] = useState<ID | null>(null);
  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("GCash");
  const [reference, setReference] = useState("");
  const [deduct, setDeduct] = useState<"full" | "deduct">("full");
  const [step, setStep] = useState<"form" | "review">("form");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect -- reset when opened */
  useEffect(() => {
    if (!open) return;
    setPayoutId(presetPayoutId ?? null);
    setDate(todayISO());
    setMethod(data?.db.settings.paymentMethods[0] ?? "GCash");
    setReference("");
    setDeduct("full");
    setStep("form");
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, presetPayoutId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const ctx = useMemo(() => {
    if (!data || !payoutId) return null;
    const { db, idx } = data;
    const po = db.payouts.find((p) => p.id === payoutId);
    if (!po) return null;
    const slot = idx.slot.get(po.slotId)!;
    const group = idx.group.get(po.groupId)!;
    const arrears = slot.holderId ? arrearsInGroup(db, idx, slot.holderId, group.id, date || todayISO()) : [];
    const arrearsTotal = arrears.reduce((s, c) => s + remainingOn(idx, c), 0);
    return { po, slot, group, arrears, arrearsTotal, holder: slot.holderId ? idx.person.get(slot.holderId) : null, sale: idx.activeSale.get(slot.id) };
  }, [data, payoutId, date]);

  const expected = ctx ? ctx.po.scheduledAmount - (deduct === "deduct" ? ctx.arrearsTotal : 0) : 0;
  /* eslint-disable react-hooks/set-state-in-effect -- prefill the expected amount */
  useEffect(() => {
    if (ctx) setAmount(centsToInput(expected));
  }, [ctx?.po.id, expected]); // eslint-disable-line react-hooks/exhaustive-deps
  /* eslint-enable react-hooks/set-state-in-effect */

  if (!data) return null;
  const { db, idx, actions } = data;
  const candidates = db.payouts
    .filter((p) => !p.release && idx.slot.get(p.slotId)?.holderId && !idx.group.get(p.groupId)?.archived)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
    .slice(0, 30);
  const cents = parsePeso(amount);

  async function submit() {
    if (!ctx || cents === null) return;
    setBusy(true);
    setError(null);
    const r = await actions.releasePayout(ctx.po.id, { amount: cents, date, method, reference, deductArrears: deduct === "deduct" });
    setBusy(false);
    if (r.ok) onClose();
    else {
      setError(r.error);
      setStep("form");
    }
  }

  const formError = !ctx
    ? null
    : cents === null
      ? "Enter the amount you sent."
      : !date || date > todayISO()
        ? "Enter the actual release date (not in the future)."
        : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      size="lg"
      icon={step === "review" ? Send : CalendarCheck2}
      title={step === "review" ? "Confirm payout release" : "Mark payout as released"}
      description={step === "review" ? "Once released, this payout is locked. Mistakes are fixed by voiding and recording again." : "Send the money outside the website first, then record it here."}
      footer={
        step === "form" ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => setStep("review")} disabled={!ctx || !!formError}>
              Review release
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => setStep("form")} disabled={busy}>
              Edit details
            </Button>
            <Button onClick={submit} loading={busy} loadingText="Releasing…" icon={Send}>
              Mark as Released
            </Button>
          </>
        )
      }
    >
      {!payoutId ? (
        <Field label="Choose the payout" required hint="Unreleased payouts, earliest first.">
          <div className="scroll-thin max-h-80 overflow-y-auto rounded-lg border border-line">
            {candidates.map((p) => {
              const s = idx.slot.get(p.slotId)!;
              const g = idx.group.get(p.groupId)!;
              return (
                <button
                  key={p.id}
                  onClick={() => setPayoutId(p.id)}
                  className="flex w-full items-center gap-3 border-b border-line px-3 py-2.5 text-left transition last:border-0 hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none"
                >
                  <Avatar name={idx.person.get(s.holderId!)!.fullName} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-ink">{idx.person.get(s.holderId!)!.fullName}</span>
                    <span className="block truncate text-xs text-muted">
                      {g.name} · position {s.position} · {formatDate(p.scheduledDate)}
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <span className="num text-sm">{formatPeso(p.scheduledAmount)}</span>
                    <StatusBadge status={idx.pStatus.get(p.id)!} />
                  </span>
                </button>
              );
            })}
          </div>
        </Field>
      ) : ctx ? (
        step === "form" ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-line bg-slate-50/60 p-4">
              <Avatar name={ctx.holder?.fullName ?? "?"} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink">{ctx.holder?.fullName ?? "No holder"}</p>
                <p className="text-xs text-muted">
                  {ctx.group.name} · position {ctx.slot.position} · scheduled {formatDate(ctx.po.scheduledDate)} ({relativeDays(ctx.po.scheduledDate, idx.today)})
                </p>
                {ctx.slot.originalMemberId !== ctx.slot.holderId && (
                  <p className="mt-0.5 text-xs text-violet-700">Benta Slot buyer · original member {idx.person.get(ctx.slot.originalMemberId!)?.fullName}</p>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs text-muted">Scheduled</p>
                <p className="num font-medium">{formatPeso(ctx.po.scheduledAmount)}</p>
              </div>
            </div>
            {!presetPayoutId && (
              <button className="text-[13px] text-primary-700 hover:underline" onClick={() => setPayoutId(null)}>
                Choose a different payout
              </button>
            )}
            {ctx.po.release && (
              <Callout tone="error" icon={AlertTriangle} title="Already released">
                This payout was released on {formatDate(ctx.po.release.date)}. Recording it again will be blocked and logged as a critical notification.
              </Callout>
            )}
            {ctx.sale && (ctx.sale.status === "Available" || ctx.sale.status === "Reserved") && (
              <Callout tone="warning" icon={AlertTriangle} title="Open Benta Slot sale">
                This slot is {ctx.sale.status.toLowerCase()} for sale. Finish or cancel the sale before releasing.
              </Callout>
            )}
            {ctx.arrearsTotal > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5">
                <p className="flex items-center gap-2 text-[13px] font-medium text-amber-900">
                  <AlertTriangle className="size-4" />
                  {ctx.holder?.fullName} still owes {ctx.arrears.length} contribution(s) in this group: {formatPeso(ctx.arrearsTotal)}
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {(["full", "deduct"] as const).map((v) => (
                    <label
                      key={v}
                      className={cn(
                        "flex cursor-pointer items-start gap-2.5 rounded-lg border bg-white p-3 text-[13px] transition",
                        deduct === v ? "border-primary ring-2 ring-primary/20" : "border-line hover:border-slate-300"
                      )}
                    >
                      <input type="radio" name="deduct" checked={deduct === v} onChange={() => setDeduct(v)} className="mt-0.5 accent-primary" />
                      <span>
                        <span className="block font-medium text-ink">{v === "full" ? "Release in full" : "Deduct arrears"}</span>
                        <span className="text-muted">
                          {v === "full" ? `Send ${formatPeso(ctx.po.scheduledAmount)}; arrears stay unpaid.` : `Send ${formatPeso(ctx.po.scheduledAmount - ctx.arrearsTotal)}; the arrears are marked Paid by payout deduction.`}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Amount sent" required hint={`Expected: ${formatPeso(expected)}`} error={cents !== null && cents !== expected ? "Does not match the expected amount; the release will be blocked." : null}>
                <MoneyInput value={amount} onChange={(e) => setAmount(e.target.value)} invalid={cents !== null && cents !== expected} />
              </Field>
              <Field label="Actual release date" required>
                <Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label="Method" required>
                <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                  {db.settings.paymentMethods.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Reference number">
                <Input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} />
              </Field>
            </div>
            {error && (
              <Callout tone="error" icon={AlertTriangle} title="Payout release blocked">
                {error}
              </Callout>
            )}
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <div className="rounded-xl border border-line bg-slate-50/60 p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Recipient</span>
                <span className="font-medium">{ctx.holder?.fullName}</span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-muted">Group · position</span>
                <span>
                  {ctx.group.name} · {ctx.slot.position}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-muted">Sent on</span>
                <span>
                  {formatDate(date)} via {method}
                  {reference && ` · ${reference}`}
                </span>
              </div>
              {deduct === "deduct" && ctx.arrearsTotal > 0 && (
                <div className="mt-2 flex items-center justify-between gap-3">
                  <span className="text-muted">Arrears deducted</span>
                  <span className="num">− {formatPeso(ctx.arrearsTotal)}</span>
                </div>
              )}
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
                <span className="font-medium">Amount sent</span>
                <span className="num text-lg font-medium">{formatPeso(cents ?? 0)}</span>
              </div>
            </div>
          </div>
        )
      ) : null}
    </Modal>
  );
}
