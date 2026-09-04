"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { CopyButton } from "@/components/CopyButton";
import { Icon } from "@/components/Icon";
import { groupByMonth, monthGrid } from "@/lib/calendar";
import { appointSub, removeSub, setNightRsvp } from "./actions";

export interface ScheduleNight {
  registrationId: string;
  dateId: string;
  playDate: string;
  time: string | null;
  location: string;
  playerName: string;
  rsvp: "in" | "out" | null;
  kind: "season" | "session" | "dropin";
  sub: {
    token: string;
    firstName: string;
    lastName: string;
    filledAt: string | null;
  } | null;
}

const dateFromIso = (iso: string) => new Date(`${iso}T00:00:00Z`);

function dateParts(iso: string) {
  const date = dateFromIso(iso);
  return {
    weekday: date.toLocaleDateString("en-CA", { weekday: "short", timeZone: "UTC" }),
    day: date.toLocaleDateString("en-CA", { day: "numeric", timeZone: "UTC" }),
    full: date.toLocaleDateString("en-CA", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }),
    short: date.toLocaleDateString("en-CA", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }),
    month: date.toLocaleDateString("en-CA", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }),
  };
}

function nightKey(night: ScheduleNight) {
  return `${night.registrationId}-${night.dateId}`;
}

function statusFor(night: ScheduleNight) {
  if (night.sub?.filledAt) return { label: `Covered by ${night.sub.firstName}`, tone: "good" };
  if (night.sub) return { label: "Sub invite sent", tone: "attention" };
  if (night.rsvp === "in") return { label: "Coming", tone: "good" };
  if (night.rsvp === "out") return { label: "Not attending", tone: "off" };
  return { label: "Scheduled", tone: "neutral" };
}

function calendarDotFor(night: ScheduleNight) {
  if (night.sub) return "border-sun bg-sun";
  if (night.rsvp === "out") return "border-brand bg-white";
  if (night.rsvp === "in") return "border-go bg-go";
  return "border-ink bg-ink";
}

function HiddenNightFields({ night }: { night: ScheduleNight }) {
  return (
    <>
      <input type="hidden" name="registrationId" value={night.registrationId} />
      <input type="hidden" name="dateId" value={night.dateId} />
    </>
  );
}

function TodayAction({ night }: { night: ScheduleNight }) {
  if (night.sub?.filledAt) {
    return (
      <Button type="button" size="lg" variant="dark" disabled>
        Covered by {night.sub.firstName} ✓
      </Button>
    );
  }

  if (night.sub) {
    return (
      <Button type="button" size="lg" variant="dark" disabled>
        Sub invite sent ✓
      </Button>
    );
  }

  if (night.rsvp === "in") {
    return (
      <Button type="button" size="lg" variant="dark" disabled>
        I’m coming today ✓
      </Button>
    );
  }

  return (
    <form action={setNightRsvp}>
      <HiddenNightFields night={night} />
      <input type="hidden" name="answer" value="in" />
      <Button type="submit" size="lg">
        {night.rsvp === "out" ? "I can make it after all" : "I’m coming today"}
      </Button>
    </form>
  );
}

function NightDialog({
  night,
  siteOrigin,
  onClose,
}: {
  night: ScheduleNight;
  siteOrigin: string;
  onClose: () => void;
}) {
  const status = statusFor(night);
  const date = dateParts(night.playDate);

  return (
    <>
      <div className="flex items-start justify-between gap-4 border-b-2 border-ink px-5 py-4 sm:px-6">
        <div>
          <p className="eyebrow text-sm text-brand">Your night</p>
          <h3 id="night-dialog-title" className="mt-1 font-display text-2xl uppercase leading-tight">
            {date.full}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border-2 border-ink bg-white hover:bg-court"
          aria-label="Close night details"
        >
          <Icon name="close" className="h-6 w-6" />
        </button>
      </div>

      <div className="max-h-[min(68vh,36rem)] overflow-y-auto px-5 py-5 sm:px-6">
        <p className="text-xl font-bold">{night.location}</p>
        <p className="mt-1 text-lg text-ink/70">
          {night.time ? `${night.time} · ` : ""}for {night.playerName}
        </p>
        <p className="mt-4">
          <span
            className={`inline-flex min-h-10 items-center rounded-full border-2 px-4 font-bold ${
              status.tone === "good"
                ? "border-go bg-court text-go"
                : status.tone === "attention"
                  ? "border-sun bg-court text-ink"
                  : status.tone === "off"
                    ? "border-brand bg-brand-tint text-brand-deep"
                    : "border-ink/40 bg-white text-ink/70"
            }`}
          >
            {status.label}
          </span>
        </p>

        {night.sub?.filledAt ? (
          <div className="mt-5 rounded-xl border-2 border-go bg-court p-4">
            <p className="text-lg font-bold">
              {night.sub.firstName} {night.sub.lastName} is covering your seat.
            </p>
            <p className="mt-1 text-lg">
              They completed their details and waiver, so there is nothing else to do.
            </p>
            <form action={removeSub} className="mt-4">
              <HiddenNightFields night={night} />
              <Button type="submit" variant="outline">
                They can no longer come
              </Button>
            </form>
          </div>
        ) : night.sub ? (
          <div className="mt-5 rounded-xl border-2 border-ink bg-court p-4">
            <p className="text-lg font-bold">Waiting for your substitute</p>
            <p className="mt-1 text-lg">
              Send them this link. They will add their details and sign the waiver themselves.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start">
              <p className="min-w-0 flex-1 select-all break-all rounded-lg border-2 border-ink bg-white p-3 text-base">
                {`${siteOrigin}/sub/${night.sub.token}`}
              </p>
              <CopyButton
                value={`${siteOrigin}/sub/${night.sub.token}`}
                label="Copy link"
                className="shrink-0"
              />
            </div>
            <form action={removeSub} className="mt-4">
              <HiddenNightFields night={night} />
              <Button type="submit" variant="outline">
                Cancel substitute invite
              </Button>
            </form>
          </div>
        ) : (
          <div className="mt-6">
            <p className="text-lg font-bold">Can’t make this night?</p>
            <p className="mt-1 text-lg text-ink/70">
              {night.kind === "dropin"
                ? "Let the group know you will not be there."
                : "Ask someone to cover your seat, or let the group know you will not be there."}
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {night.kind !== "dropin" && (
                <form action={appointSub}>
                  <HiddenNightFields night={night} />
                  <Button type="submit" className="w-full">
                    Find a substitute
                  </Button>
                </form>
              )}
              {night.rsvp === "out" ? (
                <form action={setNightRsvp}>
                  <HiddenNightFields night={night} />
                  <input type="hidden" name="answer" value="in" />
                  <Button type="submit" variant="outline" className="w-full">
                    I can make it after all
                  </Button>
                </form>
              ) : (
                <form action={setNightRsvp}>
                  <HiddenNightFields night={night} />
                  <input type="hidden" name="answer" value="out" />
                  <Button type="submit" variant="outline" className="w-full">
                    Cancel my attendance
                  </Button>
                </form>
              )}
            </div>
            {night.kind !== "dropin" && (
              <p className="mt-4 text-base text-ink/65">
                Your booking remains yours. A substitute receives a private link to add their own
                details and waiver.
              </p>
            )}
          </div>
        )}
      </div>
    </>
  );
}

export function NightSchedule({
  nights,
  today,
  siteOrigin,
}: {
  nights: ScheduleNight[];
  today: string;
  siteOrigin: string;
}) {
  const [activeNight, setActiveNight] = useState<ScheduleNight | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const todaysNights = nights.filter((night) => night.playDate === today);
  const months = useMemo(() => groupByMonth(nights.map((night) => night.playDate)), [nights]);
  const nightsByDate = useMemo(() => {
    const grouped = new Map<string, ScheduleNight[]>();
    for (const night of nights) {
      grouped.set(night.playDate, [...(grouped.get(night.playDate) ?? []), night]);
    }
    return grouped;
  }, [nights]);
  const [monthIdx, setMonthIdx] = useState(() => {
    const current = months.findIndex((month) => month.key === today.slice(0, 7));
    return current === -1 ? 0 : current;
  });
  const month = months[monthIdx] ?? months[0];

  useEffect(() => {
    if (activeNight && dialogRef.current && !dialogRef.current.open) {
      dialogRef.current.showModal();
    }
  }, [activeNight]);

  const closeDialog = () => {
    dialogRef.current?.close();
    setActiveNight(null);
  };

  if (!month) return null;

  const { firstWeekday, daysInMonth } = monthGrid(month.year, month.month);
  const monthNights = nights.filter((night) => night.playDate.startsWith(month.key));
  const arrowClass =
    "flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border-2 border-ink bg-white text-2xl font-bold hover:bg-court disabled:border-ink/25 disabled:text-ink/30 disabled:hover:bg-white";

  return (
    <section id="nights" className="overflow-hidden rounded-2xl border-2 border-ink bg-white shadow-[0_12px_0_rgb(27_42_94_/_0.08)]">
      {todaysNights.length > 0 && (
        <div className="border-b-2 border-ink bg-court p-5 sm:p-6 lg:px-8">
          <div className="flex items-center gap-2 text-brand">
            <Icon name="sun" className="h-5 w-5" />
            <p className="eyebrow text-sm">Today</p>
          </div>
          <div className="mt-3 grid gap-5 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              {todaysNights.map((night) => (
                <div key={nightKey(night)}>
                  <h2 className="font-display text-2xl uppercase leading-tight">
                    {night.location}
                  </h2>
                  <p className="mt-1 text-lg text-ink/70">
                    {night.time ? `${night.time} · ` : ""}for {night.playerName}
                  </p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-3">
              {todaysNights.map((night) => (
                <TodayAction key={nightKey(night)} night={night} />
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="p-5 sm:p-6 lg:p-8">
        <div className="flex items-start gap-3 border-b-2 border-ink pb-5">
          <span className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-ink text-white">
            <Icon name="calendar" className="h-6 w-6" />
          </span>
          <div>
            <h2 className="font-display text-2xl uppercase">Your schedule</h2>
            <p className="mt-1 text-lg text-ink/70">
              Your booked nights are marked on the calendar. Select one to change your plans.
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-7 lg:grid-cols-[minmax(0,1.8fr)_minmax(16rem,0.72fr)] lg:items-start">
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => setMonthIdx((index) => index - 1)}
                disabled={monthIdx === 0}
                aria-label="Previous month"
                className={arrowClass}
              >
                ‹
              </button>
              <h3 aria-live="polite" className="font-display text-xl uppercase sm:text-2xl">
                {month.label}
              </h3>
              <button
                type="button"
                onClick={() => setMonthIdx((index) => index + 1)}
                disabled={monthIdx === months.length - 1}
                aria-label="Next month"
                className={arrowClass}
              >
                ›
              </button>
            </div>

            <div
              role="group"
              aria-label={`${month.label} account calendar`}
              className="mt-4 grid grid-cols-7 overflow-hidden rounded-xl border-2 border-ink bg-ink gap-px"
            >
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((weekday) => (
                <span
                  key={weekday}
                  aria-hidden="true"
                  className="bg-ink px-1 py-2 text-center text-xs font-bold uppercase tracking-wide text-white sm:text-sm"
                >
                  <span className="sm:hidden">{weekday.slice(0, 1)}</span>
                  <span className="hidden sm:inline">{weekday}</span>
                </span>
              ))}
              {Array.from({ length: firstWeekday }, (_, index) => (
                <span key={`pad-${index}`} aria-hidden="true" className="min-h-16 bg-court/65 sm:min-h-24" />
              ))}
              {Array.from({ length: daysInMonth }, (_, index) => {
                const day = index + 1;
                const iso = `${month.key}-${String(day).padStart(2, "0")}`;
                const dayNights = nightsByDate.get(iso) ?? [];
                const isToday = iso === today;
                const date = dateParts(iso);
                const label = dayNights.length
                  ? `${date.full}. ${dayNights.length} booked ${dayNights.length === 1 ? "night" : "nights"}: ${dayNights
                      .map((night) => `${night.location}, ${night.time ?? "time to be confirmed"}`)
                      .join("; ")}`
                  : date.full;

                if (dayNights.length === 0) {
                  return (
                    <span
                      key={iso}
                      aria-current={isToday ? "date" : undefined}
                      className="relative flex min-h-16 items-start justify-end bg-white p-2 text-base text-ink/45 sm:min-h-24 sm:p-3"
                    >
                      <span
                        className={
                          isToday
                            ? "flex h-8 w-8 items-center justify-center rounded-full bg-brand font-bold text-white"
                            : ""
                        }
                      >
                        {day}
                      </span>
                    </span>
                  );
                }

                return (
                  <button
                    key={iso}
                    type="button"
                    aria-label={label}
                    aria-haspopup="dialog"
                    aria-controls="night-details-dialog"
                    aria-current={isToday ? "date" : undefined}
                    onClick={() => setActiveNight(dayNights[0])}
                    className="group relative flex min-h-16 flex-col items-end justify-between bg-white p-2 text-base font-bold hover:bg-brand-tint sm:min-h-24 sm:p-3"
                  >
                    <span
                      className={
                        isToday
                          ? "flex h-8 w-8 items-center justify-center rounded-full bg-brand text-white"
                          : "flex h-8 w-8 items-center justify-center"
                      }
                    >
                      {day}
                    </span>
                    <span className="flex max-w-full flex-wrap justify-end gap-1" aria-hidden="true">
                      {dayNights.slice(0, 3).map((night) => (
                        <span
                          key={nightKey(night)}
                          className={`h-2.5 w-2.5 rounded-full border-2 ${calendarDotFor(night)}`}
                        />
                      ))}
                      {dayNights.length > 3 && (
                        <span className="text-xs leading-none text-ink/65">+{dayNights.length - 3}</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink/70">
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full border-2 border-ink bg-ink" /> Scheduled
              </span>
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full border-2 border-go bg-go" /> Confirmed
              </span>
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full border-2 border-sun bg-sun" /> Substitute
              </span>
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full border-2 border-brand bg-white" /> Not attending
              </span>
            </div>
          </div>

          <aside className="overflow-hidden rounded-xl border-2 border-ink bg-court">
            <div className="border-b-2 border-ink px-4 py-3">
              <p className="eyebrow text-sm text-brand">List view</p>
              <h3 className="mt-1 font-display text-xl uppercase">{month.label}</h3>
            </div>
            <ul className="max-h-[34rem] divide-y-2 divide-ink/20 overflow-y-auto bg-white">
              {monthNights.map((night) => {
                const date = dateParts(night.playDate);
                return (
                  <li key={nightKey(night)}>
                    <button
                      type="button"
                      onClick={() => setActiveNight(night)}
                      aria-haspopup="dialog"
                      aria-controls="night-details-dialog"
                      className="group flex min-h-24 w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-brand-tint"
                    >
                      <span className="min-w-0">
                        <span className="block text-base font-bold text-brand-deep">{date.short}</span>
                        <span className="mt-1 block text-lg font-bold leading-tight">{night.location}</span>
                        <span className="mt-1 block text-base text-ink/65">
                          {night.time ?? "Time to be confirmed"}
                        </span>
                      </span>
                      <Icon name="chevron" className="h-5 w-5 shrink-0 -rotate-90" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>
        </div>
      </div>

      <dialog
        ref={dialogRef}
        id="night-details-dialog"
        aria-labelledby="night-dialog-title"
        onClose={() => setActiveNight(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDialog();
        }}
        className="m-auto w-[min(42rem,calc(100%-2rem))] overflow-hidden rounded-xl border-2 border-ink bg-white p-0 text-body shadow-[0_24px_70px_rgb(19_26_48_/_0.35)] backdrop:bg-night/65"
      >
        {activeNight && (
          <NightDialog night={activeNight} siteOrigin={siteOrigin} onClose={closeDialog} />
        )}
      </dialog>
    </section>
  );
}
