/**
 * The look of every box a player types into.
 *
 * These four strings used to be copy-pasted at the top of each form, in three
 * versions that had drifted apart: the registration form had one, the contact
 * and volunteer forms another, and the account pages a third with no focus
 * treatment at all. One import means the redesign lands everywhere at once,
 * and the next change to it does too.
 *
 * Focus is deliberately left to the `:focus-visible` rule in globals.css - a
 * 3px brand outline, which is what a 60-year-old on a bright gym wifi actually
 * sees. A tinted ring inside the border is not a substitute, so nothing here
 * sets `outline-none`. The border colour still changes on focus, on top of the
 * outline rather than instead of it.
 *
 * `aria-invalid` does the error state, so a field marked wrong for a screen
 * reader is the same field marked wrong in colour. Forms set that attribute
 * already; they do not need a second error class.
 *
 * Admin pages keep their own denser `px-3` variants. Staff work down a screen
 * of twenty fields on a laptop, which is a different problem from this one.
 */

const fieldBase =
  "w-full rounded-xl border-2 border-ink/70 bg-white px-4 text-lg shadow-sm transition " +
  "placeholder:text-ink/65 hover:border-ink focus:border-brand " +
  "aria-invalid:border-brand aria-invalid:bg-brand-tint/30";

/** Single-line inputs and selects. `min-h-12` is the 54px touch target. */
export const inputCls = `min-h-12 ${fieldBase}`;

/** Same box, sized by its rows rather than by a minimum height. */
export const textareaCls = `${fieldBase} py-3`;

export const labelCls = "mb-2 block text-lg font-bold leading-tight";

/** The white card a form section sits on, against the paper background. */
export const sectionCls =
  "rounded-2xl border-2 border-ink/15 bg-white p-5 shadow-[0_12px_35px_rgb(27_42_94_/_0.08)] sm:p-7";
