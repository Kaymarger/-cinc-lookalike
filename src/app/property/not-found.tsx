import Link from "next/link";

export default function PropertyNotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--cedar)]">Listing unavailable</p>
      <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl text-[var(--cedar-deep)] sm:text-4xl">
        This listing is no longer available
      </h1>
      <p className="mt-3 max-w-md text-[var(--ink-muted)]">
        The home may have sold, been withdrawn, or left the public feed. Search current listings to keep looking.
      </p>
      <Link
        href="/search"
        className="mt-8 inline-flex rounded-sm bg-[var(--cedar)] px-4 py-2 text-sm font-medium text-white hover:brightness-95"
      >
        Back to search
      </Link>
    </div>
  );
}
