"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { Button } from "@/components/Button";
import { submitContactInquiry } from "@/app/(public)/contact/actions";
import {
  INQUIRY_TOPICS,
  MESSAGE_MAX,
  NAME_MAX,
  initialContactState,
} from "@/lib/contact-inquiry";

const inputCls =
  "w-full min-h-12 rounded-lg border-2 border-ink bg-white px-4 text-lg focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2";
const labelCls = "block font-bold text-lg mb-1";

/**
 * The submit button, split out only so it can read useFormStatus - that hook
 * reports the status of the form above it, so it has to live in a child.
 * Without it a slow send looks like a dead button and gets clicked again.
 */
function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={pending}>
      {pending ? "Sending…" : "Send message"}
    </Button>
  );
}

/**
 * The contact form.
 *
 * A client component holding action state, rather than the redirect-with-an-
 * error-in-the-query-string pattern the volunteer and partner forms use. Those
 * forms are short. This one has a 2000-character message box, and a redirect
 * re-renders the page with empty fields - so a mistyped phone number costs
 * someone their whole question, which for an audience the club describes as
 * skewing 50+ is where the message gets abandoned rather than retyped.
 *
 * On success the action redirects to /thank-you and this state never renders.
 */
export function ContactForm() {
  const [state, formAction] = useActionState(submitContactInquiry, initialContactState);
  const v = state.values;

  return (
    <form action={formAction} className="mt-7 space-y-5">
      {/* Inside the form, not above it: the message is about this form's
          contents, and someone moving through with a screen reader or a
          keyboard should meet it on the way to the fields it describes. */}
      {state.error && (
        <p
          role="alert"
          className="rounded-lg border-2 border-brand bg-brand-tint px-4 py-3 text-lg font-bold"
        >
          {state.error}
        </p>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className={labelCls} htmlFor="name">
            Your name
          </label>
          <input
            id="name"
            name="name"
            required
            maxLength={NAME_MAX}
            autoComplete="name"
            defaultValue={v.name}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls} htmlFor="email">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            defaultValue={v.email}
            className={inputCls}
          />
        </div>
      </div>

      <div>
        <label className={labelCls} htmlFor="phone">
          Phone <span className="font-normal text-muted">(optional)</span>
        </label>
        <input
          id="phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          defaultValue={v.phone}
          className={inputCls}
        />
      </div>

      <div>
        <label className={labelCls} htmlFor="topic">
          What is your question about?
        </label>
        {/* Keyed on the value, which forces a fresh mount when the action
            echoes one back. `defaultValue` on a <select> is applied by React
            only at mount - it becomes the `selected` attribute on an option
            and is not revisited on re-render - so without this the topic is
            the one field that silently empties on a validation error, while
            every text field around it restores. */}
        <select
          key={`topic-${v.topic}`}
          id="topic"
          name="topic"
          required
          defaultValue={v.topic}
          className={inputCls}
        >
          <option value="" disabled>
            Choose one
          </option>
          {INQUIRY_TOPICS.map((topic) => (
            <option key={topic} value={topic}>
              {topic}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className={labelCls} htmlFor="message">
          Your message
        </label>
        <textarea
          id="message"
          name="message"
          required
          rows={6}
          maxLength={MESSAGE_MAX}
          defaultValue={v.message}
          placeholder="Tell us which program or location you're asking about."
          className={`${inputCls} min-h-40 py-3 leading-relaxed`}
        />
      </div>

      {/* Honeypot. Hidden from people and from screen readers; only a bot
          fills it in. */}
      <input
        type="text"
        name="company_url"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />

      <SubmitButton />
      <p className="text-base text-muted">
        We use your details only to answer you. See our{" "}
        <Link href="/privacy" className="font-bold underline underline-offset-4">
          privacy policy
        </Link>
        .
      </p>
    </form>
  );
}
