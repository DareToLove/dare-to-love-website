"use client";

import { markPaid, cancelRegistration } from "@/app/admin/(dashboard)/registrations/actions";

export function RowActions({
  registrationId,
  status,
  name,
}: {
  registrationId: string;
  status: string;
  name: string;
}) {
  return (
    <div className="flex gap-2">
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
