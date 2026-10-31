import type { Metadata } from "next";
import { Icon } from "@/components/Icon";
import { notFound } from "next/navigation";
import {
  getRegistrationByConfirmationToken,
  sessionSummaryFor,
} from "@/lib/queries/registrations";
import { reconcileStripePayment } from "@/lib/queries/stripe-reconcile";
import { getRedemptionForRegistration } from "@/lib/queries/dropin-codes";
import { Button } from "@/components/Button";
import { CopyButton } from "@/components/CopyButton";
import { formatPriceForMethod, formatSubtotalPlusHst, formatTotalWithHst } from "@/lib/tax";
import { SisterSiteNote } from "@/components/SisterSiteNote";
import { onSisterSite, whatToBring } from "@/lib/programs";

export const metadata: Metadata = {
  title: "Registration confirmed | DARE to LOVE Sports Club",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function ConfirmedPage({
  params,
}: {
  params: Promise<{ registrationId: string }>;
}) {
  const { registrationId: confirmationToken } = await params;
  const found = await getRegistrationByConfirmationToken(confirmationToken);
  if (!found) notFound();
  // Stripe sends the player here the moment checkout succeeds, which can beat
  // the webhook - and if the webhook never arrives at all, the booking would
  // sit pending with the money already taken. Asking Stripe directly settles
  // it here; it can only ever confirm what Stripe already says was paid.
  const reg = (await reconcileStripePayment(found.id)) ?? found;
  const summary = await sessionSummaryFor(reg);
  if (!summary) notFound();
  // A booking a code paid for showed only "$0.00", and players were left
  // asking whether the code had worked (Lillian, 2026-10-20). Name the code.
  const redemption = await getRedemptionForRegistration(reg.id);

  // Card payments carried the processing fee and its tax on top of the package,
  // so the receipt has to be told which way this one was paid.
  const money = formatPriceForMethod(reg.amount_cents, reg.payment_method);
  const isPendingEtransfer = reg.status === "pending_payment" && reg.payment_method === "etransfer";
  // Still pending after the reconcile above: a delayed payment method that
  // has not settled yet, or Stripe being unreachable.
  const isProcessingCard = reg.status === "pending_payment" && reg.payment_method === "stripe";

  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-ink bg-brand text-white">
        <Icon name="check" className="h-9 w-9" />
      </span>
      <h1 className="font-display text-3xl md:text-4xl uppercase mt-4">
        {isPendingEtransfer ? `One step left, ${reg.first_name}` : `You're registered, ${reg.first_name}!`}
      </h1>

      <div className="rounded-xl mt-8 border-2 border-ink p-6 text-lg space-y-2">
        <p className="font-bold text-xl">{summary.locationName} · {summary.programName}</p>
        <p>{summary.dayLabel} · {summary.timeLabel}</p>
        <p>{summary.address}{summary.entryNotes ? ` · ${summary.entryNotes}` : ""}</p>
        {summary.nights && summary.nights.length > 0 && (
          <p>
            <strong>Your night{summary.nights.length === 1 ? "" : "s"}:</strong>{" "}
            {summary.nights.join(", ")}
          </p>
        )}
        <p>Package: {summary.packageLabel}, {money}</p>
        {redemption && (
          <p>
            Code <strong>{redemption.code}</strong> applied: {redemption.nights_free} night
            {redemption.nights_free === 1 ? "" : "s"} free.
          </p>
        )}
      </div>

      {reg.status === "paid" && (
        <p className="rounded-xl mt-8 text-lg border-2 border-ink bg-court p-6">
          Your spot is confirmed. A confirmation email is on its way to{" "}
          <strong>{reg.email}</strong>. Nothing more to do but turn up.
        </p>
      )}

      {isPendingEtransfer && (
        <div className="rounded-xl mt-8 border-2 border-brand p-6 text-lg space-y-3">
          <h2 className="font-bold text-xl">Send your e-transfer to hold your spot</h2>
          <ol className="list-decimal list-inside space-y-2">
            <li>
              Send an Interac e-Transfer of{" "}
              <strong>{formatTotalWithHst(reg.amount_cents)}</strong>{" "}
              ({formatSubtotalPlusHst(reg.amount_cents)}) to{" "}
              <strong>daretolovesportsclub@yahoo.com</strong>.
            </li>
            <li>
              Put this code in the message field:
              <span className="mt-2 flex flex-wrap items-center gap-3">
                <strong className="text-2xl">{reg.etransfer_ref}</strong>
                {reg.etransfer_ref && (
                  <CopyButton value={reg.etransfer_ref} label="Copy code" />
                )}
              </span>
            </li>
          </ol>
          <p>Your spot is confirmed once the transfer arrives. We&apos;ve also emailed you these instructions.</p>
        </div>
      )}

      {isProcessingCard && (
        <p className="rounded-xl mt-8 text-lg border-2 border-ink p-6">
          Your card payment is processing. You&apos;ll get a confirmation email shortly.
        </p>
      )}

      <div className="mt-8 text-lg space-y-2">
        <p><strong>What to bring:</strong> {whatToBring(summary.programSlug)}</p>
      </div>

      {onSisterSite(summary.programSlug) && <SisterSiteNote className="mt-8" newTab={false} />}

      <div className="mt-10">
        <Button href="/" variant="outline" size="lg">Back to home</Button>
      </div>
    </div>
  );
}
