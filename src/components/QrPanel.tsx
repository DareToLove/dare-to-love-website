import { PrintButton } from "./admin/PrintButton";

/**
 * A QR code folded away behind a native `<details>`, with a print and a save
 * button, for links that get pinned to a gym door or passed round a group chat.
 *
 * Print hides everything but the open panel's sheet (globals.css, keyed on
 * `.qr-panel[open]`); Save is the SVG itself as a data link,
 * which every phone and laptop opens and prints. No PNG: the SVG is sharp at
 * any size and half the bytes.
 */
export function QrPanel({
  svg,
  title,
  url,
  summary = "Show QR code",
}: {
  /** Server-rendered SVG markup from src/lib/qr.ts. */
  svg: string;
  /** Printed above the code so a poster says what scanning it does. */
  title: string;
  url: string;
  summary?: string;
}) {
  const href = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return (
    <details className="qr-panel mt-4 rounded-xl border-2 border-ink bg-white">
      <summary className="cursor-pointer select-none px-4 py-3 text-lg font-bold">
        {summary}
      </summary>
      <div className="qr-sheet border-t-2 border-ink p-4">
        <p className="qr-title font-display text-2xl uppercase">{title}</p>
        <div
          className="mx-auto mt-3 w-64 max-w-full [&_svg]:h-auto [&_svg]:w-full"
          role="img"
          aria-label={`QR code for ${url}`}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <p className="qr-url mt-3 break-all text-center text-base text-ink/70">{url}</p>
        <div className="no-print mt-4 flex flex-wrap gap-3">
          <PrintButton label="Print" />
          <a
            href={href}
            download={`${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.svg`}
            className="inline-flex min-h-12 items-center rounded-xl border-2 border-ink bg-white px-5 text-lg font-bold hover:bg-court"
          >
            Save
          </a>
        </div>
      </div>
    </details>
  );
}
