import type { Metadata } from "next";
import { unsubscribeSignatureValid } from "@/lib/email-blast";
import { isOptedOut } from "@/lib/queries/email-blasts";
import { unsubscribe } from "./actions";

export const metadata: Metadata = {
  title: "Unsubscribe | DARE to LOVE Sports Club",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/**
 * One click out of the club's announcements.
 *
 * CASL requires the way out to work in one click and to keep working, so there
 * is no sign-in here and no account to find: the link carries the address and a
 * signature over it, and that is enough. The signature is what stops the link
 * being edited into somebody else's address.
 *
 * The page still says plainly what stops and what does not - a member who opts
 * out of announcements is not opting out of being told where to turn up on
 * Tuesday, and somebody who thinks otherwise will miss a night.
 */
export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string; t?: string; done?: string }>;
}) {
  const { e = "", t = "", done } = await searchParams;
  const secret = process.env.EMAIL_UNSUBSCRIBE_SECRET ?? "";
  const linkValid = Boolean(secret) && unsubscribeSignatureValid(e, t, secret);
  const already = linkValid ? await isOptedOut(e).catch(() => false) : false;

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="font-display text-3xl uppercase md:text-4xl">Club announcements</h1>

      {!linkValid ? (
        <p className="mt-6 rounded-xl border-2 border-ink bg-white p-5 text-lg">
          That link is not one of ours, or it has been changed on the way here. Reply to any email
          from the club and we will take you off the list by hand.
        </p>
      ) : done === "1" || already ? (
        <>
          <p
            role="status"
            className="mt-6 rounded-xl border-2 border-ink bg-sun px-4 py-3 text-lg font-bold"
          >
            Done. {e} will not get club announcements any more.
          </p>
          <p className="mt-4 text-lg">
            You will still get emails about bookings you make - confirmations, payment reminders and
            anything about a night you are registered for. Those are not announcements, and turning
            them off would mean not being told where to turn up.
          </p>
        </>
      ) : (
        <>
          <p className="mt-6 text-lg">
            This stops announcements to <strong>{e}</strong>: tournaments, events and partner
            offers.
          </p>
          <p className="mt-3 text-lg">
            It does not stop emails about bookings you have made. Those keep coming, because they
            are how you find out where and when you are playing.
          </p>
          <form action={unsubscribe} className="mt-6">
            <input type="hidden" name="email" value={e} />
            <input type="hidden" name="token" value={t} />
            <label className="block text-lg font-bold" htmlFor="reason">
              Anything you want to tell the club? (optional)
            </label>
            <input
              id="reason"
              name="reason"
              maxLength={255}
              className="mt-1 w-full min-h-12 rounded-lg border-2 border-ink bg-white px-4 text-lg"
            />
            <button
              type="submit"
              className="mt-5 min-h-12 rounded-xl border-2 border-ink bg-sun px-6 text-lg font-bold"
            >
              Unsubscribe
            </button>
          </form>
        </>
      )}
    </div>
  );
}
