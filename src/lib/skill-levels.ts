import { SKILL_LEVELS } from "@/lib/db/types";

/**
 * What each rating band actually plays like, in plain language.
 *
 * Players pick their own level at registration, and a wrong pick puts someone on
 * a court that is either frustrating or intimidating - the club's most common
 * complaint. These follow the usual pickleball rating conventions.
 *
 * DRAFT WORDING, pending Lillian's review: the club may describe its own bands
 * differently, and hers wins. The labels themselves come from `SKILL_LEVELS` and
 * must keep matching it, so the two stay in step.
 */
export const SKILL_LEVEL_DEFINITIONS: Record<(typeof SKILL_LEVELS)[number], string> = {
  "Beginner (1.0 - 2.0)":
    "New to pickleball. Learning the serve, the score, and where to stand. You have played a few times or not at all.",
  "Beginner Novice (2.25 - 2.75)":
    "You can keep a rally going and serve consistently. Still working on the kitchen rules and returning deep serves.",
  "Novice (3.0 - 3.25)":
    "You sustain rallies, get to the net on purpose, and hit forehands and backhands with some control. Dinks are hit or miss.",
  "Intermediate (3.5 - 3.75)":
    "You dink with intent, place third shots, and cover your side. You know when to speed a ball up and when not to.",
  "Competitive (4.0+)":
    "Consistent drops and drives, deliberate shot selection, strong partner communication. You play to win points, not just return them.",
  "Professional (5.0+)":
    "Tournament-level. Precise control at speed, few unforced errors, and you exploit an opponent's weaknesses as a matter of course.",
};

/** Ordered pairs for rendering the whole scale at once. */
export const SKILL_LEVEL_GUIDE = SKILL_LEVELS.map((label) => ({
  label,
  description: SKILL_LEVEL_DEFINITIONS[label],
}));
