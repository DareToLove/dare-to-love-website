"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./Button";
import { AGE_BRACKETS, SKILL_LEVELS, type AgeBracket, type PriceKind } from "@/lib/db/types";
import { WAIVER_SUMMARY, WAIVER_TEXT, MEDIA_CONSENT_TEXT, REFUND_POLICY_TEXT } from "@/lib/waiver";
import { formatDateLong } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { BookingSummary, type CourtInfo } from "./BookingSummary";
import { submitRegistration } from "@/app/(public)/register/[sessionId]/actions";

export interface PriceChoice {
  id: string;
  kind: PriceKind;
  label: string;
  amount_cents: number;
  window_start: string | null;
  window_end: string | null;
}

export interface DateTile {
  id: string;
  date: string;
  available: boolean;
  spotsLeft: number;
  /** Why the tile is unavailable, so the UI can name the reason instead of relying on color alone. Null when available. */
  unavailableReason: "full" | "cancelled" | null;
}

export function RegistrationForm({
  sessionId,
  prices,
  dates,
  court,
}: {
  sessionId: string;
  prices: PriceChoice[];
  dates: DateTile[];
  court: CourtInfo;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [priceId, setPriceId] = useState(prices[0]?.id ?? "");
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [ageBracket, setAgeBracket] = useState<AgeBracket | "">("");
  const [skillLevel, setSkillLevel] = useState("");
  const [waiver, setWaiver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const price = prices.find((p) => p.id === priceId);
  const isDropin = price?.kind === "dropin";

  const total = useMemo(() => {
    if (!price) return 0;
    return price.kind === "dropin"
      ? price.amount_cents * selectedDates.length
      : price.amount_cents;
  }, [price, selectedDates]);

  const selection = {
    packageLabel: price?.label ?? null,
    packagePerNight: isDropin,
    packageCents: price?.amount_cents ?? 0,
    dates: isDropin
      ? dates.filter((d) => selectedDates.includes(d.id)).map((d) => ({ date: d.date }))
      : [],
    totalCents: total,
  };

  // A per-night total is meaningless until at least one date is picked —
  // otherwise it reads as a finished $0 price instead of "nothing chosen yet".
  const hasPriceableSelection = !isDropin || selectedDates.length > 0;

  function toggleDate(id: string) {
    setSelectedDates((cur) =>
      cur.includes(id) ? cur.filter((d) => d !== id) : [...cur, id]
    );
  }

  function submit(paymentMethod: "stripe" | "etransfer") {
    setError(null);
    if (!ageBracket) {
      setError("Please choose your age group.");
      return;
    }
    startTransition(async () => {
      const res = await submitRegistration({
        sessionId,
        priceOptionId: priceId,
        selectedDateIds: isDropin ? selectedDates : [],
        firstName,
        lastName,
        email,
        phone,
        ageBracket,
        skillLevel,
        waiverAccepted: waiver,
        paymentMethod,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (res.mode === "stripe") {
        window.location.href = res.checkoutUrl;
      } else {
        router.push(`/register/confirmed/${res.registrationId}`);
      }
    });
  }

  const inputCls =
    "w-full min-h-12 border-2 border-ink px-4 text-lg bg-white placeholder:text-ink/50";
  const labelCls = "block font-bold text-lg mb-1";

  return (
    <div className="lg:grid lg:grid-cols-5 lg:items-start lg:gap-10">
      <aside className="mb-8 lg:order-2 lg:col-span-2 lg:sticky lg:top-[var(--header-h)] lg:mb-0">
        <BookingSummary court={court} selection={selection} />
      </aside>

      <form
        onSubmit={(e) => e.preventDefault()}
        className="space-y-10 pb-24 lg:order-1 lg:col-span-3 lg:pb-0"
      >
      {/* Package */}
      <fieldset>
        <legend className="font-display text-2xl uppercase mb-4">1. Choose your package</legend>
        <div className="space-y-3">
          {prices.map((p) => (
            <label
              key={p.id}
              className={`relative flex items-center gap-4 cursor-pointer text-lg ${
                priceId === p.id
                  ? "border-4 border-brand bg-brand/5 p-[14px]"
                  : "border-2 border-ink p-4"
              }`}
            >
              {priceId === p.id && (
                <span
                  aria-hidden="true"
                  className="absolute -top-3 -right-3 flex h-8 w-8 items-center justify-center rounded-full border-2 border-ink bg-brand text-lg font-bold leading-none text-white"
                >
                  ✓
                </span>
              )}
              <input
                type="radio"
                name="package"
                checked={priceId === p.id}
                onChange={() => setPriceId(p.id)}
                className="h-6 w-6 accent-[#e22b2b]"
              />
              <span className="flex-1">
                <strong>{p.label}</strong>
                {p.window_start && p.window_end && (
                  <span className="block text-ink/70">
                    {formatDateLong(p.window_start)} – {formatDateLong(p.window_end)}
                  </span>
                )}
              </span>
              <strong className="text-xl text-right shrink-0">
                {formatMoney(p.amount_cents)}
                {p.kind === "dropin" ? "/night" : ""}
                <span className="block text-sm font-normal">+tax</span>
              </strong>
            </label>
          ))}
        </div>

        {isDropin && (
          <div className="mt-6">
            <p className={labelCls}>Pick your night(s):</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {dates.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  disabled={!d.available}
                  aria-pressed={selectedDates.includes(d.id)}
                  onClick={() => toggleDate(d.id)}
                  className={`min-h-14 border-2 px-2 text-lg font-bold ${
                    !d.available
                      ? "border-ink/30 text-ink/40 line-through"
                      : selectedDates.includes(d.id)
                        ? "border-brand bg-brand text-white"
                        : "border-ink bg-white hover:bg-court"
                  }`}
                >
                  {formatDateLong(d.date)}
                  {d.available && d.spotsLeft <= 5 && (
                    <span className="block text-sm font-normal">{d.spotsLeft} left</span>
                  )}
                  {!d.available && (
                    <span className="block text-sm font-normal">
                      {d.unavailableReason === "cancelled" ? "Cancelled" : "Full"}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </fieldset>

      {/* About you */}
      <fieldset>
        <legend className="font-display text-2xl uppercase mb-4">2. About you</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="firstName" className={labelCls}>First name</label>
            <input id="firstName" className={inputCls} value={firstName}
              onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" />
          </div>
          <div>
            <label htmlFor="lastName" className={labelCls}>Last name</label>
            <input id="lastName" className={inputCls} value={lastName}
              onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" />
          </div>
          <div>
            <label htmlFor="email" className={labelCls}>Email</label>
            <input id="email" type="email" className={inputCls} value={email}
              onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
          <div>
            <label htmlFor="phone" className={labelCls}>Phone</label>
            <input id="phone" type="tel" className={inputCls} value={phone}
              onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
          </div>
          <div>
            <label htmlFor="ageBracket" className={labelCls}>Age group</label>
            <select id="ageBracket" className={inputCls} value={ageBracket}
              onChange={(e) => setAgeBracket(e.target.value as AgeBracket)}>
              <option value="">Choose…</option>
              {AGE_BRACKETS.map((b) => (
                <option key={b.value} value={b.value}>{b.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="skillLevel" className={labelCls}>Skill level</label>
            <select id="skillLevel" className={inputCls} value={skillLevel}
              onChange={(e) => setSkillLevel(e.target.value)}>
              <option value="">Choose…</option>
              {SKILL_LEVELS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>
      </fieldset>

      {/* Waiver */}
      <fieldset>
        <legend className="font-display text-2xl uppercase mb-4">3. Waiver</legend>
        <p className="text-lg mb-3">{WAIVER_SUMMARY}</p>
        <details className="mb-4 border-2 border-ink p-4">
          <summary className="cursor-pointer font-bold text-lg">Read the full waiver</summary>
          <div className="mt-3 space-y-3 text-base">
            <p>{WAIVER_TEXT}</p>
            <p>{MEDIA_CONSENT_TEXT}</p>
            <p>{REFUND_POLICY_TEXT}</p>
          </div>
        </details>
        <label className="flex items-start gap-3 text-lg cursor-pointer">
          <input type="checkbox" checked={waiver} onChange={(e) => setWaiver(e.target.checked)}
            className="mt-1 h-6 w-6 accent-[#e22b2b]" />
          <span>I have read the waiver and media consent, and I agree.</span>
        </label>
      </fieldset>

      {/* Payment */}
      <fieldset id="payment" tabIndex={-1}>
        <legend className="font-display text-2xl uppercase mb-4">4. Pay & finish</legend>
        <p className="text-2xl mb-6">
          {hasPriceableSelection ? (
            <>
              Total: <strong>{formatMoney(total)} +tax</strong>
            </>
          ) : (
            "Pick your night(s) above to see the total."
          )}
        </p>
        {error && (
          <p role="alert" className="mb-4 border-2 border-brand text-brand font-bold p-4 text-lg">
            {error}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Button size="lg" disabled={pending} onClick={() => submit("stripe")}>
            {pending ? "One moment…" : "Pay by card"}
          </Button>
          <Button size="lg" variant="outline" disabled={pending} onClick={() => submit("etransfer")}>
            {pending ? "One moment…" : "Pay by Interac e-Transfer"}
          </Button>
        </div>
        <p className="mt-4 text-lg text-ink/70">
          Card payments are secure via Stripe. E-transfer instructions arrive by email.
        </p>
      </fieldset>
      </form>

      {price && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t-2 border-ink bg-white p-3 lg:hidden">
          <p className="text-lg font-bold">
            {hasPriceableSelection
              ? `Total: ${formatMoney(total)} +tax`
              : "Pick your night(s) to see the total."}
          </p>
          <a
            href="#payment"
            className="inline-flex min-h-12 items-center border-2 border-ink bg-brand px-5 text-lg font-bold text-white"
          >
            Continue to payment
          </a>
        </div>
      )}
    </div>
  );
}
