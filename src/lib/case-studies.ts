/**
 * Member stories shown on the site.
 *
 * Deliberately empty. Every entry here is a claim about a real person that the
 * club has to stand behind, and an invented one is a fabricated testimonial -
 * illegal to publish in Canada under the Competition Act's reviews provisions
 * and, more to the point, not ours to write. The section renders nothing while
 * this list is empty, so the structure can ship today and the club can fill it
 * in without a code change beyond this file.
 *
 * To add one, get the member's permission first, then:
 *
 *   export const CASE_STUDIES: CaseStudy[] = [
 *     {
 *       name: "Jane D.",
 *       context: "Joined the Tuesday 50+ session in Bolton, September 2025",
 *       quote: "...what the member actually said...",
 *       outcome: "Plays twice a week and brought three neighbours with her",
 *       image: "/images/pickleball-friends.jpg",
 *       imageAlt: "Description of what is in the photo",
 *     },
 *   ];
 *
 * `image` is optional and must be a photo the club has the right to use, with
 * the media consent on file that registration already collects.
 */
export interface CaseStudy {
  /** As the member agreed to be named. A first name and last initial is fine. */
  name: string;
  /** Which program, where, and roughly when - the detail that makes it real. */
  context: string;
  /** The member's own words. Never paraphrased into something stronger. */
  quote: string;
  /** What changed for them, in one line. */
  outcome: string;
  image?: string;
  imageAlt?: string;
}

export const CASE_STUDIES: CaseStudy[] = [];
