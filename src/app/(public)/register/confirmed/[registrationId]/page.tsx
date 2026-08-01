import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getRegistrationById, sessionSummaryFor } from "@/lib/queries/registrations";
import { Button } from "@/components/Button";
import { formatPriceWithHst, formatSubtotalPlusHst, formatTotalWithHst } from "@/lib/tax";
import { SisterSiteNote } from "@/components/SisterSiteNote";

export const metadata: Metadata = { title: "Registration confirmed | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

export default async function ConfirmedPage({
  params,
}: {
  params: Promise<{ registrationId: string }>;
}) {
  const { registrationId } = await params;
  const reg = await getRegistrationById(registrationId);
  if (!reg) notFound();
  const summary = await sessionSummaryFor(reg);
  if (!summary) notFound();

  const money = formatPriceWithHst(reg.amount_cents);
  const isPendingEtransfer = reg.status === "pending_payment" && reg.payment_method === "etransfer";
  // STRIPE DISABLED
  // const isProcessingCard = reg.status === "pending_payment" && reg.payment_method === "stripe";

  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <p className="text-5xl" aria-hidden="true">✅</p>
      <h1 className="font-display text-3xl md:text-4xl uppercase mt-4">
        {isPendingEtransfer ? `One step left, ${reg.first_name}` : `You're registered, ${reg.first_name}!`}
      </h1>

      <div className="mt-8 border-2 border-ink p-6 text-lg space-y-2">
        <p className="font-bold text-xl">{summary.locationName}</p>
        <p>{summary.dayLabel} · {summary.timeLabel}</p>
        <p>{summary.address}{summary.entryNotes ? ` · ${summary.entryNotes}` : ""}</p>
        <p>Package: {summary.packageLabel}, {money}</p>
      </div>

      {isPendingEtransfer && (
        <div className="mt-8 border-2 border-brand p-6 text-lg space-y-3">
          <h2 className="font-bold text-xl">Send your e-transfer to hold your spot</h2>
          <ol className="list-decimal list-inside space-y-2">
            <li>
              Send an Interac e-Transfer of{" "}
              <strong>{formatTotalWithHst(reg.amount_cents)}</strong>{" "}
              ({formatSubtotalPlusHst(reg.amount_cents)}) to{" "}
              <strong>daretolovesportsclub@yahoo.com</strong>.
            </li>
            <li>
              Put this code in the message field:{" "}
              <strong className="text-2xl">{reg.etransfer_ref}</strong>
            </li>
          </ol>
          <p>Your spot is confirmed once the transfer arrives. We&apos;ve also emailed you these instructions.</p>
        </div>
      )}

      {/* STRIPE DISABLED — card-processing notice:
      {isProcessingCard && (
        <p className="mt-8 text-lg border-2 border-ink p-6">
          Your card payment is processing. You&apos;ll get a confirmation email shortly.
        </p>
      )} */}

      <div className="mt-8 text-lg space-y-2">
        <p><strong>What to bring:</strong> indoor court shoes, water, and a paddle if you have one (we have loaners).</p>
      </div>

      <SisterSiteNote className="mt-8" newTab={false} />

      <div className="mt-10">
        <Button href="/" variant="outline" size="lg">Back to home</Button>
      </div>
    </div>
  );
}
