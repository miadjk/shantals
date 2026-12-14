"use client";

import { AlertTriangle, ArrowLeftRight, BadgeCheck, HandCoins, RotateCcw, Tag, UserCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { saleBlockers, takeoverContributions } from "@/lib/domain";
import { centsToInput, formatDate, formatPeso, parsePeso, todayISO } from "@/lib/format";
import { useData } from "@/lib/store";
import type { ID, PaymentMethod, SlotSale } from "@/lib/types";
import { Modal } from "@/components/ui/modal";
import { Avatar, Button, Callout, Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/primitives";
import { PersonPicker } from "./person-picker";

function SlotSummaryBox({ slotId, transferDate }: { slotId: ID; transferDate: string }) {
  const data = useData()!;
  const { idx } = data;
  const s = idx.slot.get(slotId)!;
  const g = idx.group.get(s.groupId)!;
  const po = idx.payoutBySlot.get(slotId)!;
  const takeover = takeoverContributions(idx, slotId, transferDate);
  const takeoverTotal = takeover.reduce((a, c) => a + c.amountDue - (idx.paid.get(c.id) ?? 0), 0);
  return (
    <div className="rounded-xl border border-line bg-slate-50/60 p-4 text-[13px]">
      <p className="text-sm font-medium text-ink">
        {g.name} · position {s.position}
      </p>
      <p className="text-muted">Current holder: {idx.person.get(s.holderId ?? "")?.fullName ?? "—"}</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div>
          <dt className="text-muted">Payout amount</dt>
          <dd className="num font-medium text-ink">{formatPeso(po.scheduledAmount)}</dd>
        </div>
        <div>
          <dt className="text-muted">Payout date</dt>
          <dd className="font-medium text-ink">{formatDate(po.scheduledDate)}</dd>
        </div>
        <div>
          <dt className="text-muted">Buyer takes over</dt>
          <dd className="num font-medium text-ink">
            {takeover.length} period(s) · {formatPeso(takeoverTotal)}
          </dd>
        </div>
      </dl>
      {takeover.length > 0 && (
        <p className="mt-2 text-xs text-muted">Due dates: {takeover.map((c) => formatDate(c.dueDate)).join(", ")}</p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ List slot --- */

export function SellSlotModal({ open, onClose, presetSlotId }: { open: boolean; onClose: () => void; presetSlotId?: ID }) {
  const data = useData();
  const [slotId, setSlotId] = useState<ID | null>(null);
  const [price, setPrice] = useState("");
  const [step, setStep] = useState<"form" | "review">("form");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect -- reset when opened */
  useEffect(() => {
    if (!open) return;
    setSlotId(presetSlotId ?? null);
    setPrice("");
    setStep("form");
    setErr(null);
  }, [open, presetSlotId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const eligible = useMemo(() => {
    if (!data) return [];
    return data.db.slots
      .filter((s) => saleBlockers(data.db, data.idx, s.id).length === 0)
      .sort((a, b) => data.idx.payoutBySlot.get(a.id)!.scheduledDate.localeCompare(data.idx.payoutBySlot.get(b.id)!.scheduledDate));
  }, [data]);

  if (!data) return null;
  const { db, idx, actions } = data;
  const blockers = slotId ? saleBlockers(db, idx, slotId) : [];
  const cents = parsePeso(price);
  const po = slotId ? idx.payoutBySlot.get(slotId) : null;
  const priceErr = price && (cents === null || cents <= 0) ? "Enter a valid price." : cents && po && cents > po.scheduledAmount ? "Cannot be more than the payout." : null;

  async function submit() {
    if (!slotId || !cents) return;
    setBusy(true);
    setErr(null);
    const r = await actions.listSlot(slotId, cents);
    setBusy(false);
    if (r.ok) onClose();
    else {
      setErr(r.error);
      setStep("form");
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      size="lg"
      icon={Tag}
      title={step === "review" ? "Confirm listing" : "Sell this Slot"}
      description="The payout slot is sold, not the person. The buyer takes the payout and every remaining contribution of the slot."
      footer={
        step === "form" ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => setStep("review")} disabled={!slotId || blockers.length > 0 || !cents || !!priceErr}>
              Review listing
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => setStep("form")} disabled={busy}>
              Edit
            </Button>
            <Button onClick={submit} loading={busy} loadingText="Listing…">
              List as Available
            </Button>
          </>
        )
      }
    >
      {!slotId ? (
        <Field label="Choose an eligible slot" required hint="Only slots that pass every eligibility rule are shown.">
          {eligible.length === 0 ? (
            <Callout tone="info">No slot is eligible right now.</Callout>
          ) : (
            <div className="scroll-thin max-h-80 overflow-y-auto rounded-lg border border-line">
              {eligible.map((s) => {
                const p = idx.payoutBySlot.get(s.id)!;
                return (
                  <button key={s.id} onClick={() => setSlotId(s.id)} className="flex w-full items-center gap-3 border-b border-line px-3 py-2.5 text-left transition last:border-0 hover:bg-slate-50">
                    <Avatar name={idx.person.get(s.holderId!)!.fullName} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{idx.person.get(s.holderId!)!.fullName}</span>
                      <span className="block truncate text-xs text-muted">
                        {idx.group.get(s.groupId)!.name} · position {s.position} · pays {formatDate(p.scheduledDate)}
                      </span>
                    </span>
                    <span className="num text-sm">{formatPeso(p.scheduledAmount)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </Field>
      ) : (
        <div className="space-y-4">
          <SlotSummaryBox slotId={slotId} transferDate={todayISO()} />
          {blockers.length > 0 ? (
            <Callout tone="error" icon={AlertTriangle} title="This slot cannot be sold">
              <ul className="list-disc pl-4">
                {blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </Callout>
          ) : step === "form" ? (
            <Field label="Selling price" required error={priceErr} hint={po ? `Buyer pays this to you now; they receive ${formatPeso(po.scheduledAmount)} on the payout date.` : undefined}>
              <MoneyInput value={price} onChange={(e) => setPrice(e.target.value)} invalid={!!priceErr} data-autofocus />
            </Field>
          ) : (
            <Callout tone="info">List for {formatPeso(cents ?? 0)}?</Callout>
          )}
          {!presetSlotId && step === "form" && (
            <button className="text-[13px] text-primary-700 hover:underline" onClick={() => setSlotId(null)}>
              Choose a different slot
            </button>
          )}
          {err && (
            <Callout tone="error" icon={AlertTriangle}>
              {err}
            </Callout>
          )}
        </div>
      )}
    </Modal>
  );
}

/* -------------------------------------------------------------- Reserve --- */

export function ReserveModal({ sale, onClose, onAddPerson }: { sale: SlotSale | null; onClose: () => void; onAddPerson: () => void }) {
  const data = useData();
  const [buyer, setBuyer] = useState<ID | null>(null);
  const [busy, setBusy] = useState(false);
  /* eslint-disable-next-line react-hooks/set-state-in-effect */
  useEffect(() => setBuyer(null), [sale?.id]);
  if (!data) return null;
  return (
    <Modal
      open={!!sale}
      onClose={onClose}
      busy={busy}
      icon={UserCheck}
      title="Reserve for a buyer"
      description="Pick or create the buyer in People. Status becomes Reserved until their payment is recorded."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            disabled={!buyer}
            loading={busy}
            loadingText="Reserving…"
            onClick={async () => {
              setBusy(true);
              const r = await data.actions.reserveSale(sale!.id, buyer!);
              setBusy(false);
              if (r.ok) onClose();
            }}
          >
            Reserve slot
          </Button>
        </>
      }
    >
      {sale && <PersonPicker value={buyer} onChange={setBuyer} exclude={[sale.sellerId]} onCreateNew={onAddPerson} autoFocus />}
    </Modal>
  );
}

/* ------------------------------------------------------ Record & Transfer --- */

export function TransferModal({ sale, onClose }: { sale: SlotSale | null; onClose: () => void }) {
  const data = useData();
  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("GCash");
  const [reference, setReference] = useState("");
  const [step, setStep] = useState<"form" | "review">("form");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect -- reset when opened */
  useEffect(() => {
    if (!sale) return;
    setDate(todayISO());
    setAmount(centsToInput(sale.price));
    setReference("");
    setStep("form");
    setErr(null);
  }, [sale]);
  /* eslint-enable react-hooks/set-state-in-effect */

  if (!data || !sale) return <Modal open={false} onClose={onClose} title="" />;
  const { idx, actions } = data;
  const buyer = idx.person.get(sale.buyerId ?? "");
  const seller = idx.person.get(sale.sellerId);
  const cents = parsePeso(amount);
  const blockers = saleBlockers(data.db, idx, sale.slotId, sale.id);

  async function submit() {
    if (cents === null) return;
    setBusy(true);
    setErr(null);
    const r = await actions.recordTransfer(sale!.id, { amount: cents, date, method, reference });
    setBusy(false);
    if (r.ok) onClose();
    else {
      setErr(r.error);
      setStep("form");
    }
  }

  return (
    <Modal
      open={!!sale}
      onClose={onClose}
      busy={busy}
      size="lg"
      icon={ArrowLeftRight}
      title={step === "review" ? "Confirm Record & Transfer" : "Record buyer payment & transfer"}
      description="The system re-checks eligibility, then makes the buyer the slot holder."
      footer={
        step === "form" ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => setStep("review")} disabled={cents === null || cents !== sale.price || !date || blockers.length > 0}>
              Review transfer
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => setStep("form")} disabled={busy}>
              Edit
            </Button>
            <Button onClick={submit} loading={busy} loadingText="Transferring…" icon={ArrowLeftRight}>
              Record &amp; Transfer
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        <SlotSummaryBox slotId={sale.slotId} transferDate={date || todayISO()} />
        {blockers.length > 0 && (
          <Callout tone="error" icon={AlertTriangle} title="Eligibility re-check failed">
            {blockers.join(" ")}
          </Callout>
        )}
        {step === "form" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Amount received from buyer" required hint={`Must equal the selling price, ${formatPeso(sale.price)}.`} error={cents !== null && cents !== sale.price ? "Does not match the selling price." : null}>
              <MoneyInput value={amount} onChange={(e) => setAmount(e.target.value)} invalid={cents !== null && cents !== sale.price} />
            </Field>
            <Field label="Date received" required>
              <Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Method" required>
              <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                {data.db.settings.paymentMethods.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </Select>
            </Field>
            <Field label="Reference number">
              <Input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} />
            </Field>
          </div>
        ) : (
          <Callout tone="warning" icon={AlertTriangle} title="This changes who receives the payout">
            <strong>{buyer?.fullName}</strong> becomes the holder and pays every contribution due from {formatDate(date)}.{" "}
            <strong>{seller?.fullName}</strong> stops owing future contributions on this slot; their earlier payments stay under their name. Seller proceeds of {formatPeso(sale.price)} will show as not yet paid until you mark them paid.
          </Callout>
        )}
        {err && (
          <Callout tone="error" icon={AlertTriangle} title="Transfer blocked">
            {err}
          </Callout>
        )}
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------- Seller paid --- */

export function SellerPaidModal({ sale, onClose }: { sale: SlotSale | null; onClose: () => void }) {
  const data = useData();
  const [date, setDate] = useState(todayISO());
  const [method, setMethod] = useState<PaymentMethod>("GCash");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setDate(todayISO());
    setReference("");
  }, [sale?.id]);
  /* eslint-enable react-hooks/set-state-in-effect */
  if (!data) return null;
  const seller = sale ? data.idx.person.get(sale.sellerId) : null;
  return (
    <Modal
      open={!!sale}
      onClose={onClose}
      busy={busy}
      icon={HandCoins}
      title="Mark Seller Paid"
      description={sale ? `Confirm you sent ${formatPeso(sale.price)} to ${seller?.fullName}. This records a Seller proceeds (out) ledger entry.` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            icon={BadgeCheck}
            loading={busy}
            loadingText="Saving…"
            onClick={async () => {
              setBusy(true);
              const r = await data.actions.markSellerPaid(sale!.id, { date, method, reference });
              setBusy(false);
              if (r.ok) onClose();
            }}
          >
            Confirm seller paid
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date sent" required>
          <Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Method" required>
          <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {data.db.settings.paymentMethods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </Select>
        </Field>
        <Field label="Reference number" className="sm:col-span-2">
          <Input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} />
        </Field>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------ Reverse transfer --- */

export function ReverseModal({ sale, onClose }: { sale: SlotSale | null; onClose: () => void }) {
  const data = useData();
  const [reason, setReason] = useState("");
  const [refund, setRefund] = useState("");
  const [repaid, setRepaid] = useState("0");
  const [date, setDate] = useState(todayISO());
  const [method, setMethod] = useState<PaymentMethod>("GCash");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // 5-second countdown before the final Reverse button can be clicked
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!confirm) return;
    const t = setInterval(() => setLeft((n) => (n > 0 ? n - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [confirm]);
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!sale) return;
    setReason("");
    setRefund(centsToInput(sale.price));
    setRepaid(sale.sellerPaid ? centsToInput(sale.price) : "0");
    setDate(todayISO());
    setConfirm(false);
    setErr(null);
  }, [sale]);
  /* eslint-enable react-hooks/set-state-in-effect */
  if (!data) return null;
  const refundC = parsePeso(refund);
  const repaidC = parsePeso(repaid || "0");
  const valid = reason.trim().length >= 10 && refundC !== null && repaidC !== null;
  return (
    <Modal
      open={!!sale}
      onClose={onClose}
      busy={busy}
      size="lg"
      icon={RotateCcw}
      tone="danger"
      title="Reverse Transfer"
      description="No automatic undo. Record the refund to the buyer and the seller's repayment first. The original member becomes holder again only after the money is settled."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          {confirm ? (
            <Button
              variant="danger"
              loading={busy}
              loadingText="Reversing…"
              disabled={left > 0}
              onClick={async () => {
                setBusy(true);
                setErr(null);
                const r = await data.actions.reverseTransfer(sale!.id, { reason, refund: refundC!, repaid: repaidC!, date, method });
                setBusy(false);
                if (r.ok) onClose();
                else {
                  setErr(r.error);
                  setConfirm(false);
                }
              }}
            >
              {left > 0 ? `Yes, reverse transfer (${left}s)` : "Yes, reverse transfer"}
            </Button>
          ) : (
            <Button
              variant="outline-danger"
              disabled={!valid}
              onClick={() => {
                setLeft(5);
                setConfirm(true);
              }}
            >
              Continue
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Reason for reversal" required className="sm:col-span-2" hint="At least 10 characters. Kept in the audit log.">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} data-autofocus />
        </Field>
        <Field label="Refund to buyer" required hint="Selling price plus any contributions the client agrees to return.">
          <MoneyInput value={refund} onChange={(e) => setRefund(e.target.value)} />
        </Field>
        <Field label="Repaid by seller" required={!!sale?.sellerPaid} hint={sale?.sellerPaid ? "Seller proceeds were already paid out." : "Seller proceeds were not paid yet."}>
          <MoneyInput value={repaid} onChange={(e) => setRepaid(e.target.value)} />
        </Field>
        <Field label="Settlement date" required>
          <Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Method" required>
          <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {data.db.settings.paymentMethods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </Select>
        </Field>
      </div>
      {confirm && (
        <Callout tone="error" icon={AlertTriangle} className="mt-4" title="Please confirm">
          This records a refund of {formatPeso(refundC ?? 0)} and a seller repayment of {formatPeso(repaidC ?? 0)}, then returns the slot to the original member. Exact refund rules are still to be confirmed with the client.
        </Callout>
      )}
      {err && (
        <Callout tone="error" icon={AlertTriangle} className="mt-4">
          {err}
        </Callout>
      )}
    </Modal>
  );
}
