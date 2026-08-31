/**
 * Builds the 1200x630 social cards in public/og from the club's own photos.
 *
 * Why generate them instead of pointing og:image at the photo directly: the
 * source photos are 3:2 and 2:3, and Facebook, LinkedIn and X all crop to
 * roughly 1.91:1. Handing them a portrait photo gets a band out of somebody's
 * midriff. Cropping here, once, with the interesting part of each frame chosen
 * by `position`, means every share looks deliberate.
 *
 * Run with `npm run og` after adding or replacing a source photo. Output is
 * committed, so a deploy never has to run sharp.
 */
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public", "og");

const WIDTH = 1200;
const HEIGHT = 630;

/** `position` picks what survives the crop - "top" keeps faces in tall photos. */
const CARDS = [
  { out: "home.jpg", src: "home-hero.jpg", position: "attention" },
  { out: "pickleball.jpg", src: "pickleball-community-hero.png", position: "attention" },
  { out: "schedule.jpg", src: "pickleball-friends.jpg", position: "attention" },
  // Not faith-over-fear-basketball.jpg: that file is byte-identical to
  // home-hero.jpg, so it gave the basketball page the home page's card under a
  // different alt text.
  { out: "basketball.jpg", src: "youth-basketball.jpg", position: "top" },
  { out: "faq.jpg", src: "community-group.jpg", position: "attention" },
  { out: "who-we-are.jpg", src: "our-story-team.jpg", position: "attention" },
  { out: "contact.jpg", src: "community.jpg", position: "attention" },
  { out: "volunteer.jpg", src: "coach-youth.jpg", position: "top" },
  { out: "lead-the-way.jpg", src: "team-huddle.jpg", position: "top" },
  { out: "policies.jpg", src: "basketballs-court.jpg", position: "attention" },
];

await mkdir(outDir, { recursive: true });

for (const card of CARDS) {
  const from = join(root, "public", "images", card.src);
  const to = join(outDir, card.out);
  await sharp(from)
    .resize(WIDTH, HEIGHT, { fit: "cover", position: card.position })
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(to);
  console.log(`og/${card.out}  <-  images/${card.src}`);
}
