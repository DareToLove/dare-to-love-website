import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSupabaseAdmin } from "@/lib/db/server";
import { sessionSummaryFor } from "@/lib/queries/registrations";
import type { Registration } from "@/lib/db/types";
import { Button } from "@/components/Button";

export const metadata: Metadata = { title: "Registration confirmed | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

export default async function ConfirmedPage({
  params,
}: {
  params: Promise<{ registrationId: string }>;
}) {
  const { registrationId } = await params;
  const db = getSupabaseAdmin();
  const { data } = await db.from("registrations").select("*").eq("id", registrationId).single();
  if (!data) notFound();
  const reg = data as Registration;
  const summary = await sessionSummaryFor(reg);
  if (!summary) notFound();

  const money = `$${(reg.amount_cents / 100).toFixed(2)} +tax`;
  const isPendingEtransfer = reg.status === "pending_payment" && reg.payment_method === "etransfer";
  const isProcessingCard = reg.status === "pending_payment" && reg.payment_method === "stripe";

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
        <p>Package: {summary.packageLabel} — {money}</p>
      </div>

      {isPendingEtransfer && (
        <div className="mt-8 border-2 border-brand p-6 text-lg space-y-3">
          <h2 className="font-bold text-xl">Send your e-transfer to hold your spot</h2>
          <ol className="list-decimal list-inside space-y-2">
            <li>
              Send an Interac e-Transfer of <strong>{money}</strong> to{" "}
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

      {isProcessingCard && (
        <p className="mt-8 text-lg border-2 border-ink p-6">
          Your card payment is processing — you&apos;ll get a confirmation email shortly.
        </p>
      )}

      <div className="mt-8 text-lg space-y-2">
        <p><strong>What to bring:</strong> indoor court shoes, water, and a paddle if you have one (we have loaners).</p>
      </div>

      <div className="mt-10">
        <Button href="/" variant="outline" size="lg">Back to home</Button>
      </div>
    </div>
  );
}
