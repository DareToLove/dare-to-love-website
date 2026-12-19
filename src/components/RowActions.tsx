"use client";

import {
  applyPromoToRegistration,
  applyDropinCodeToRegistration,
  markPaid,
  cancelRegistration,
  checkCardPayment,
  recordWaiverAccepted,
  resendConfirmation,
  restoreRegistration,
  deleteRegistration,
  recoverRegistration,
  recordRefundGiven,
} from "@/app/admin/(dashboard)/registrations/actions";
import { todayToronto } from "@/lib/dates";
import { refundTotalCents } from "@/lib/registration-refund";

export function RowActions({
  registrationId,
  status,
  name,
  paymentMethod,
  waiverOnFile,
  deleted = false,
  refunded = false,
  amountCents,
  canTakeDropinCode = false,
}: {
  registrationId: string;
  status: string;
  name: string;
  /** "stripe" rows get a Stripe re-check instead of a judgement call. */
  paymentMethod?: string;
  /** False for imported rosters and anyone who never saw the waiver. */
  waiverOnFile?: boolean;
  deleted?: boolean;
  refunded?: boolean;
  amountCents?: number;
  /** A drop-in booking with no drop-in code on it yet. */
  canTakeDropinCode?: boolean;
}) {
  if (deleted) return (
    <form action={recoverRegistration}>
      <input type="hidden" name="registrationId" value={registrationId} />
      <button className="min-h-12 px-3 border-2 border-ink font-bold hover:bg-court">Recover deleted entry</button>
      <p className="text-base mt-1">Returns to Cancelled; does not reserve a spot.</p>
    </form>
  );
  const refundMaximum = refundTotalCents(amountCents ?? 0, paymentMethod ?? "manual") / 100;
  return (
    <div className="reveal-actions flex flex-wrap gap-2 min-w-64">
      {status === "pending_payment" && paymentMethod === "stripe" && (
        // The webhook usually does this. When it has not - endpoint not
        // configured yet, signing secret rotated, Stripe running behind - this
        // asks Stripe directly rather than leaving staff to guess from a bank
        // statement.
        <form action={checkCardPayment}>
          <input type="hidden" name="registrationId" value={registrationId} />
          <button className="min-h-10 px-3 border-2 border-ink font-bold hover:bg-court">
            Check card
          </button>
        </form>
      )}
      {status === "pending_payment" && (
        <form
          action={markPaid}
          onSubmit={(e) => {
            if (!confirm(`Mark ${name} as paid?`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="registrationId" value={registrationId} />
          <button className="min-h-10 px-3 border-2 border-go text-go font-bold hover:bg-go hover:text-white">
            Mark paid
          </button>
        </form>
      )}
      {status === "pending_payment" && (
        // For the player who was sent a code and registered without it.
        <form action={applyPromoToRegistration} className="flex gap-1">
          <input type="hidden" name="registrationId" value={registrationId} />
          <input name="promoCode" required placeholder="Promo code" aria-label="Promo code"
            className="min-h-10 w-40 border-2 border-ink px-2 text-sm uppercase" />
          <button aria-label="Apply promo code"
            className="min-h-10 px-3 border-2 border-ink font-bold whitespace-nowrap hover:bg-court">
            Apply
          </button>
        </form>
      )}
      {status === "pending_payment" && canTakeDropinCode && (
        // The same, for a birthday or free-night code: drop-in bookings only,
        // and only one drop-in code per booking.
        <form action={applyDropinCodeToRegistration} className="flex gap-1">
          <input type="hidden" name="registrationId" value={registrationId} />
          <input name="dropinCode" required placeholder="Drop-in code" aria-label="Drop-in code"
            className="min-h-10 w-40 border-2 border-ink px-2 text-sm uppercase" />
          {/* One short word: a longer label wraps and stretches the whole row. */}
          <button aria-label="Apply drop-in code"
            className="min-h-10 px-3 border-2 border-ink font-bold whitespace-nowrap hover:bg-court">
            Apply
          </button>
        </form>
      )}
      {status === "paid" && (
        // Sends the confirmation again, which is also how a bundler gets their
        // gift codes a second time - they are printed in it.
        <form
          action={resendConfirmation}
          onSubmit={(e) => {
            if (!confirm(`Send ${name} their confirmation email again?`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="registrationId" value={registrationId} />
          <button className="min-h-10 px-3 border-2 border-ink font-bold hover:bg-court">
            Resend email
          </button>
        </form>
      )}
      {waiverOnFile === false && status !== "cancelled" && (
        // The other half of the "not on file" column. The acceptance happens
        // off the site, so the confirm text spells out what is being attested
        // to rather than asking "are you sure?".
        <form
          action={recordWaiverAccepted}
          onSubmit={(e) => {
            if (
              !confirm(
                `Record that ${name} has accepted the waiver, liability terms and media consent?

Only do this once they actually have - by email, on paper, or at the door.`
              )
            ) {
              e.preventDefault();
            }
          }}
        >
          <input type="hidden" name="registrationId" value={registrationId} />
          <button className="min-h-10 px-3 border-2 border-ink font-bold hover:bg-ink hover:text-white">
            Record consent
          </button>
        </form>
      )}
      {status === "cancelled" && !refunded && (
        <form
          action={restoreRegistration}
          onSubmit={(e) => {
            if (!confirm(`Put ${name}'s registration back to pending? This takes a spot again.`))
              e.preventDefault();
          }}
        >
          <input type="hidden" name="registrationId" value={registrationId} />
          <button className="min-h-10 px-3 border-2 border-ink font-bold hover:bg-court">
            Restore
          </button>
        </form>
      )}
      {status !== "cancelled" && (
        <form
          action={cancelRegistration}
          onSubmit={(e) => {
            if (!confirm(`Cancel ${name}'s registration? This frees their spot.`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="registrationId" value={registrationId} />
          <button className="min-h-10 px-3 border-2 border-brand text-brand font-bold hover:bg-brand hover:text-white">
            Cancel
          </button>
        </form>
      )}
      {!refunded && refundMaximum > 0 && (status === "paid" || status === "cancelled") && (
        <details className="w-full">
          <summary className="min-h-12 px-3 py-2 border-2 border-ink font-bold cursor-pointer">Refund given</summary>
          <form action={recordRefundGiven} className="space-y-3 p-3 border-2 border-t-0 border-ink"
            onSubmit={(e) => {
              if (!confirm(`Record the refund already given to ${name} and cancel this booking? This does not send money.`)) e.preventDefault();
            }}>
            <input type="hidden" name="registrationId" value={registrationId} />
            <p className="text-base">Record a refund already sent through Stripe, e-transfer or cash. This cancels the booking and frees its spot.</p>
            <label className="block font-bold">Amount returned ($, including tax)
              <input name="refundAmount" type="number" min="0.01" max={refundMaximum} step="0.01" required
                defaultValue={refundMaximum.toFixed(2)} className="block w-full min-h-12 border-2 border-ink px-2" />
            </label>
            <label className="block font-bold">Date given
              <input name="refundGivenOn" type="date" max={todayToronto()} defaultValue={todayToronto()} required
                className="block w-full min-h-12 border-2 border-ink px-2" />
            </label>
            <label className="block font-bold">Method / reference
              <input name="refundReference" required maxLength={255} placeholder="E-transfer reference, Stripe refund ID, or cash"
                className="block w-full min-h-12 border-2 border-ink px-2" />
            </label>
            <label className="flex gap-2 text-base">
              <input name="refundConfirmed" type="checkbox" required className="h-6 w-6" />
              I confirm this money has already been returned.
            </label>
            <button className="min-h-12 px-3 border-2 border-ink font-bold hover:bg-court">Save refund record</button>
          </form>
        </details>
      )}
      <form action={deleteRegistration} onSubmit={(e) => {
        if (!confirm(`Move ${name}'s registration to Deleted? This cancels the booking and frees its spot. You can recover it using the Deleted filter. No money is refunded.`)) e.preventDefault();
      }}>
        <input type="hidden" name="registrationId" value={registrationId} />
        <button className="min-h-12 px-3 border-2 border-brand text-brand font-bold hover:bg-brand hover:text-white">Delete</button>
      </form>
    </div>
  );
}
