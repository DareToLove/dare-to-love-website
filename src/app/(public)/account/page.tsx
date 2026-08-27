import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { getBookingsForEmail } from "@/lib/queries/players";
import { describeBooking } from "@/lib/player-bookings";
import { formatDateLong, formatTimestampToronto } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { Button } from "@/components/Button";
import { signOut } from "@/lib/auth-actions";
import { setPlayerPassword } from "./actions";

export const metadata: Metadata = {
  title: "My bookings | DARE to LOVE Sports Club",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const TONE: Record<string, string> = {
  good: "border-go text-go",
  owing: "border-brand text-brand",
  off: "border-ink/40 text-ink/60",
};

/**
 * Everything booked on this address, across everybody on it.
 *
 * Keyed on the email alone rather than email plus name, because a household
 * books on one address and the household should see the household: a parent who
 * booked their child's night has to be able to find it.
 *
 * No health information appears here or anywhere a member can reach. Allergies
 * and medical notes go to the coach's roster and nowhere else - see
 * src/lib/player-prefill.ts.
 */
export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ password?: string }>;
}) {
  const { email } = await requireRole("player");
  const { password } = await searchParams;
  const bookings = email ? await getBookingsForEmail(email) : [];

  const passwordMessage =
    password === "saved"
      ? "Your password is ready. You can use it the next time you sign in."
      : password === "short"
        ? "Please use at least 8 characters."
        : password === "mismatch"
          ? "The two passwords don’t match."
          : password === "weak"
            ? "That password was rejected. Try a longer, less common one."
            : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl md:text-4xl uppercase">My bookings</h1>
          <p className="mt-2 text-lg text-ink/70 break-words">{email}</p>
        </div>
        <form action={signOut}>
          <Button type="submit" variant="outline">
            Sign out
          </Button>
        </form>
      </div>

      {passwordMessage && (
        <p
          role={password === "saved" ? "status" : "alert"}
          className={`mt-6 border-2 p-4 text-lg font-bold ${
            password === "saved" ? "border-go text-go" : "border-brand text-brand"
          }`}
        >
          {passwordMessage}
        </p>
      )}

      <details className="mt-8 rounded-xl border-2 border-ink p-5">
        <summary className="cursor-pointer text-lg font-bold">Set or change my password</summary>
        <p className="mt-3 text-lg text-ink/70">
          Optional. You can always keep signing in with an emailed code instead.
        </p>
        <form action={setPlayerPassword} data-clarity-mask="true" className="mt-5 space-y-4">
          <div>
            <label htmlFor="playerPassword" className="mb-1 block text-lg font-bold">
              New password
            </label>
            <input
              id="playerPassword"
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className="min-h-12 w-full border-2 border-ink px-4 text-lg"
            />
          </div>
          <div>
            <label htmlFor="playerPasswordConfirm" className="mb-1 block text-lg font-bold">
              Confirm new password
            </label>
            <input
              id="playerPasswordConfirm"
              name="confirm"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className="min-h-12 w-full border-2 border-ink px-4 text-lg"
            />
          </div>
          <Button type="submit" size="lg">Save password</Button>
        </form>
      </details>

      {bookings.length === 0 ? (
        <div className="mt-8 rounded-xl border-2 border-ink bg-court p-6 text-xl">
          <p>
            <strong>Nothing booked on this address yet.</strong>
          </p>
          <p className="mt-3 text-lg">
            When you book, it will show up here - and the form will already know your details.
          </p>
          <Button href="/pickleball" size="lg" className="mt-5">
            See the schedule
          </Button>
        </div>
      ) : (
        <ul className="mt-8 space-y-5">
          {bookings.map((b) => {
            const shown = describeBooking(b);
            return (
              <li key={b.id} className="rounded-xl border-2 border-ink p-5 text-lg">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h2 className="font-display text-2xl uppercase">{b.location}</h2>
                  <span
                    className={`inline-block border-2 px-3 py-1 text-base font-bold ${
                      TONE[shown.tone] ?? TONE.off
                    }`}
                  >
                    {shown.label}
                  </span>
                </div>
                <p className="mt-1 text-ink/70">
                  {b.program} · {b.package_label} · {formatMoney(b.amount_cents)}
                </p>
                <p className="mt-1 text-ink/70">
                  Booked for <strong>{b.name}</strong> on{" "}
                  {formatTimestampToronto(b.created_at)}
                </p>
                {shown.dates.length > 0 && (
                  <p className="mt-3">
                    <strong>Your nights:</strong>{" "}
                    {shown.dates.map((d) => formatDateLong(d)).join(", ")}
                  </p>
                )}
                {shown.reference && (
                  // Shown only while the money is outstanding: see
                  // describeBooking(). This is the whole reason a player who
                  // has lost the confirmation email comes to this page.
                  <p className="mt-3 rounded-xl border-2 border-brand bg-brand-tint p-4">
                    <strong>Still to pay.</strong> Send your e-transfer and put this reference in
                    the message: <strong className="whitespace-nowrap">{shown.reference}</strong>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Out of scope on purpose: changing or cancelling a booking touches
          capacity, refunds and drop-in code burn-down - real money logic, and
          its own piece of work. Until then, say who to ask. */}
      <p className="mt-10 text-lg text-ink/70">
        Need to change or cancel something? Please{" "}
        <a className="font-bold underline decoration-2 underline-offset-4" href="/contact">
          get in touch
        </a>{" "}
        and we will sort it out.
      </p>
    </div>
  );
}
