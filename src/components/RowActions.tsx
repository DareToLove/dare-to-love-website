"use client";

import {
  applyPromoToRegistration,
  markPaid,
  cancelRegistration,
  checkCardPayment,
  recordWaiverAccepted,
  resendConfirmation,
  restoreRegistration,
} from "@/app/admin/(dashboard)/registrations/actions";

export function RowActions({
  registrationId,
  status,
  name,
  paymentMethod,
  waiverOnFile,
}: {
  registrationId: string;
  status: string;
  name: string;
  /** "stripe" rows get a Stripe re-check instead of a judgement call. */
  paymentMethod?: string;
  /** False for imported rosters and anyone who never saw the waiver. */
  waiverOnFile?: boolean;
}) {
  return (
    <div className="flex gap-2">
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
            className="min-h-10 w-40 border-2 border-ink px-2 uppercase" />
          <button className="min-h-10 px-3 border-2 border-ink font-bold hover:bg-court">
            Apply code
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
      {status === "cancelled" && (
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
    </div>
  );
}
