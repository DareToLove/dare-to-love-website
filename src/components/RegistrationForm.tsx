"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./Button";
import { AGE_BRACKETS, SKILL_LEVELS, type AgeBracket, type PriceKind } from "@/lib/db/types";
import { WAIVER_SUMMARY, WAIVER_TEXT, MEDIA_CONSENT_TEXT, REFUND_POLICY_TEXT } from "@/lib/waiver";
import { formatDateLong } from "@/lib/dates";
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
}

const money = (c: number) => `$${(c / 100).toFixed(c % 100 === 0 ? 0 : 2)}`;

export function RegistrationForm({
  sessionId,
  prices,
  dates,
}: {
  sessionId: string;
  prices: PriceChoice[];
  dates: DateTile[];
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
    <form onSubmit={(e) => e.preventDefault()} className="space-y-10">
      {/* Package */}
      <fieldset>
        <legend className="font-display text-2xl uppercase mb-4">1. Choose your package</legend>
        <div className="space-y-3">
          {prices.map((p) => (
            <label
              key={p.id}
              className={`flex items-center gap-4 border-2 p-4 cursor-pointer text-lg ${
                priceId === p.id ? "border-brand bg-brand/5" : "border-ink"
              }`}
            >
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
              <strong>
                {money(p.amount_cents)}
                {p.kind === "dropin" ? "/night" : ""} +tax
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
      <fieldset>
        <legend className="font-display text-2xl uppercase mb-4">4. Pay & finish</legend>
        <p className="text-2xl mb-6">
          Total: <strong>{money(total)} +tax</strong>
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
  );
}
