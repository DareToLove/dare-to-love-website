import { serializeJsonLd, type JsonLdNode } from "@/lib/seo";

/**
 * Structured data for one page.
 *
 * The JSON goes in through dangerouslySetInnerHTML because a JSX child would
 * be HTML-escaped and crawlers would read `&quot;` instead of a quote. That
 * makes the escaping in serializeJsonLd load-bearing rather than decorative -
 * see the note there, and its test.
 */
export function JsonLd({ data }: { data: JsonLdNode | JsonLdNode[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
