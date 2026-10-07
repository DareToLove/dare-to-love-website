import { PageHero } from "@/components/PageHero";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { pageMetadata } from "@/lib/seo";
import { getSessionsByProgram } from "@/lib/queries/locations";
import { GROUP_TIERS, REGULAR_SEASON_MAX_CENTS } from "@/lib/group-booking";
import { formatMoney } from "@/lib/money";
import { formatPriceWithHst } from "@/lib/tax";
import { GroupBookingForm } from "@/components/GroupBookingForm";

export const metadata = pageMetadata({
  title: "Group Pickleball Bookings",
  description:
    "Bring a group and everybody saves: $25 a person off at eight or more, $50 at sixteen, $75 at twenty-four. One organiser, one roster, one price.",
  path: "/group-booking",
  image: "/og/pickleball.jpg",
  imageAlt: "A group of players together on a pickleball court",
});
export const dynamic = "force-dynamic";

/**
 * Booking a season for a group.
 *
 * The saving is always shown against the posted rate, because that is how the
 * club sells it: not "a group rate", but $25, $50 or $75 a head off the price
 * everybody else pays.
 */
export default async function GroupBookingPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string }>;
}) {
  const { sent } = await searchParams;
  const sessions = await getSessionsByProgram("pickleball");
  const options = sessions.map((session) => ({
    id: session.sessionId,
    label: `${session.locationName}, ${session.city} · ${session.dayLabel} ${session.timeLabel}`,
  }));

  return (
    <>
      <Breadcrumbs trail={[{ name: "Group bookings", href: "/group-booking" }]} />
      <PageHero
        compact
        eyebrow="Bring your group"
        title="Group bookings"
        intro="A church group, a workplace, a set of neighbours - one organiser books the season for everybody and the whole group pays less."
        image="/images/pickleball-paddle.jpg"
        imageAlt="A pickleball paddle and ball on a blue court by the net"
      />

      <section className="px-4 py-8 sm:px-8">
        <div className="mx-auto max-w-4xl">
          {sent && (
            <p
              role="status"
              className="mb-8 rounded-xl border-2 border-ink bg-sun px-4 py-3 text-lg font-bold"
            >
              Thanks - the club has your group of {sent} and will call the organiser with the total.
            </p>
          )}

          <div className="overflow-x-auto rounded-xl border-2 border-ink bg-white">
            <table className="w-full text-lg">
              <caption className="sr-only">Group savings, per person, before tax</caption>
              <thead>
                <tr className="border-b-2 border-ink text-left">
                  <th className="p-3">Group size</th>
                  <th className="p-3">Saving each</th>
                  <th className="p-3">Season each</th>
                </tr>
              </thead>
              <tbody>
                {[...GROUP_TIERS].reverse().map((tier) => (
                  <tr key={tier.minPeople} className="border-b border-ink/15 last:border-b-0">
                    <td className="p-3 font-bold">{tier.label}</td>
                    <td className="p-3">{formatMoney(tier.savingCents)}</td>
                    <td className="p-3">
                      {formatPriceWithHst(REGULAR_SEASON_MAX_CENTS - tier.savingCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-lg">
            Savings come off the regular season rate of up to {formatMoney(REGULAR_SEASON_MAX_CENTS)}{" "}
            plus tax. The tier is set by how many people are actually on the roster.
          </p>

          <h2 className="mt-10 font-display text-2xl uppercase">Your group</h2>
          <p className="mt-2 text-lg">
            Nothing is paid here. Send the club your list and the organiser gets a call with the
            total and how to settle it.
          </p>
          <GroupBookingForm sessions={options} />
        </div>
      </section>
    </>
  );
}
