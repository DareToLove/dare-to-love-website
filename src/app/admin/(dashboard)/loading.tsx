import { PageLoading } from "@/components/PageLoading";

/**
 * Covers every admin screen: they all read the shared database, several of them
 * across a few tables, and staff open them from a sidebar that stays put - so
 * without this the content area just sits empty after a click.
 */
export default function Loading() {
  return <PageLoading title="Loading" rows={4} className="max-w-none" />;
}
