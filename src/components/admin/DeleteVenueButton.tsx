"use client";

import { useRef, useState } from "react";
import { removeVenue } from "@/app/admin/(dashboard)/venues/actions";
import { confirmsVenueDelete, venueDeletePhrase } from "@/lib/venue-delete";

/**
 * Deleting a venue, behind a phrase the admin has to type.
 *
 * Cancelling is one tap on a calendar square because staff do it most weeks.
 * This is the opposite thing and gets the opposite shape: a dialog, a warning
 * that names what goes, and a submit button that stays disabled until
 * `delete <venue name>` has actually been typed out. `window.confirm` was not
 * enough - it is dismissed by muscle memory, and the whole point here is that
 * the person stops and reads the name.
 *
 * The button being disabled is a courtesy, not the guard. The action re-checks
 * the same phrase with the same function server-side, and refuses outright if
 * anybody has registered.
 */
export function DeleteVenueButton({
  sessionId,
  venueName,
  nights,
}: {
  sessionId: string;
  venueName: string;
  /** How many play dates go with it, so the warning is specific. */
  nights: number;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState("");
  const phrase = venueDeletePhrase(venueName);
  const matches = confirmsVenueDelete(typed, venueName);

  // Cleared on the way in rather than on the way out. A dialog reopened with
  // the phrase still in it would be a one-tap delete, which is what this whole
  // component exists to prevent - but clearing it on close would also clear it
  // during submit, and the field being submitted is the confirmation itself.
  const open = () => {
    setTyped("");
    dialogRef.current?.showModal();
  };

  const close = () => dialogRef.current?.close();

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="min-h-12 px-5 border-2 border-brand text-brand font-bold text-lg hover:bg-brand hover:text-white"
      >
        Delete this venue
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="delete-venue-title"
        className="overflow-hidden rounded-xl w-[min(34rem,92vw)] border-2 border-ink p-0 backdrop:bg-ink/50"
        onClick={(e) => {
          if (e.target === dialogRef.current) close();
        }}
      >
        <div className="max-h-[80vh] overflow-y-auto p-5">
          <h2 id="delete-venue-title" className="font-display text-2xl uppercase text-brand">
            Delete {venueName}
          </h2>
          <p className="mt-3 text-lg">
            This removes the venue and all {nights} of its dates, its prices, its private
            group link and everyone assigned to run it. It cannot be undone.
          </p>
          <p className="mt-3 text-lg">
            <strong>This is not the same as cancelling.</strong> To call off a night but keep
            the court, its bookings and its roster, close this and cancel the night in the
            calendar instead.
          </p>

          <form action={removeVenue} onSubmit={close} className="mt-5">
            <input type="hidden" name="sessionId" value={sessionId} />
            <label htmlFor="delete-confirmation" className="block font-bold text-lg mb-1">
              Type <code className="bg-court px-1">{phrase}</code> to confirm
            </label>
            <input
              id="delete-confirmation"
              name="confirmation"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              className="w-full min-h-12 border-2 border-ink px-3 text-lg"
            />
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={!matches}
                className="min-h-12 px-5 border-2 border-brand bg-brand text-white font-bold text-lg disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Delete this venue
              </button>
              <button
                type="button"
                onClick={close}
                className="min-h-12 px-5 border-2 border-ink font-bold text-lg hover:bg-court"
              >
                Keep it
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </>
  );
}
