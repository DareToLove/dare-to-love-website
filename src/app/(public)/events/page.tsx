import { PageHero } from "@/components/PageHero";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Button } from "@/components/Button";
import { pageMetadata } from "@/lib/seo";
import { formatDateLong, todayToronto } from "@/lib/dates";
import { publishedEvents } from "@/lib/queries/club-events";
import {
  eventPriceLabel,
  eventState,
  eventStateLabel,
  eventTimeLabel,
  pastEvents,
  upcomingEvents,
  type ClubEvent,
} from "@/lib/club-events";

export const metadata = pageMetadata({
  title: "Upcoming Events",
  description:
    "Glow in the Dark New Year's Eve, Cardiac Crash, Money Balls, Dink & Dash and everything else DARE to LOVE Sports Club has coming up.",
  path: "/events",
  image: "/og/pickleball.jpg",
  imageAlt: "Players celebrating at a DARE to LOVE pickleball night",
});
export const dynamic = "force-dynamic";

function EventCard({ event, today }: { event: ClubEvent; today: string }) {
  const state = eventState(event, today);
  const time = eventTimeLabel(event.start_time, event.end_time);

  return (
    <li className="rounded-xl border-2 border-ink bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-2xl font-bold">{event.title}</h3>
        <span
          className={`rounded-full border-2 px-2 py-0.5 text-base font-bold ${
            state === "cancelled" ? "border-brand bg-brand text-white" : "border-ink bg-court text-ink"
          }`}
        >
          {eventStateLabel(state)}
        </span>
      </div>

      <p className="mt-2 text-lg font-bold">
        {formatDateLong(event.event_date)}
        {time ? ` · ${time}` : ""}
      </p>
      {event.location_name && (
        <p className="text-lg">
          {event.location_name}
          {event.address ? `, ${event.address}` : ""}
        </p>
      )}
      <p className="text-lg font-bold">{eventPriceLabel(event.price_cents)}</p>

      {event.summary && <p className="mt-2 text-lg">{event.summary}</p>}
      {event.description && <p className="mt-2 whitespace-pre-line text-lg">{event.description}</p>}

      {state !== "cancelled" && event.signup_url && (
        <div className="mt-4">
          <Button href={event.signup_url}>Sign up</Button>
        </div>
      )}
      {state !== "cancelled" && !event.signup_url && (
        <p className="mt-3 text-lg">
          To come, message the club on WhatsApp or use the{" "}
          <a className="underline" href="/contact">
            contact form
          </a>
          .
        </p>
      )}
    </li>
  );
}

export default async function EventsPage() {
  const today = todayToronto();
  let events: ClubEvent[] = [];
  try {
    events = await publishedEvents();
  } catch (error) {
    // The page is worth rendering without the list: the club's events are also
    // announced on WhatsApp, and an error page tells a player nothing at all.
    console.warn(String(error));
  }

  const coming = upcomingEvents(events, today);
  const past = pastEvents(events, today).slice(0, 8);

  return (
    <>
      <Breadcrumbs trail={[{ name: "Events", href: "/events" }]} />
      <PageHero
        compact
        eyebrow="What's on"
        title="Upcoming events"
        intro="The nights that are not ordinary nights: Glow in the Dark, Cardiac Crash, Money Balls and Dink & Dash."
        image="/images/pickleball-paddle.jpg"
        imageAlt="A pickleball paddle and ball on a blue court by the net"
      />

      <section className="px-4 py-8 sm:px-8">
        <div className="mx-auto max-w-4xl">
          {coming.length === 0 ? (
            <p className="rounded-xl border-2 border-ink bg-white p-5 text-lg">
              Nothing on the calendar right now. The season nights are still running -{" "}
              <a className="underline" href="/pickleball">
                find a court and play
              </a>
              .
            </p>
          ) : (
            <ul className="space-y-4">
              {coming.map((event) => (
                <EventCard key={event.id} event={event} today={today} />
              ))}
            </ul>
          )}

          {past.length > 0 && (
            <>
              <h2 className="mt-10 text-3xl font-bold">Already happened</h2>
              <ul className="mt-4 space-y-4">
                {past.map((event) => (
                  <EventCard key={event.id} event={event} today={today} />
                ))}
              </ul>
            </>
          )}
        </div>
      </section>
    </>
  );
}
