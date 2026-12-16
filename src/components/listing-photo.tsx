import { creaPhotoUrl } from "@/lib/crea-photo";

/** CREA listing photo. Loaded from the listing CDN, never through /_next/image. */
export function ListingPhoto({
  src,
  alt,
  width,
  height,
  className,
  priority = false,
  eager = false,
  variant = "full",
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
  /** First photo: eager and high priority, so the browser preloads it once. */
  priority?: boolean;
  /** Next couple of photos: eager, without another high-priority preload. */
  eager?: boolean;
  /** card = small CDN file. responsive = small on phones, full on desktop. full = original highres. */
  variant?: "card" | "responsive" | "full";
}) {
  if (!src || src.includes("/_next/image")) return null;
  const full = creaPhotoUrl(src, "high");
  const med = creaPhotoUrl(src, "med");
  const low = creaPhotoUrl(src, "low");
  const loading = priority || eager ? "eager" : "lazy";
  const fetchPriority = priority ? "high" : "auto";
  if (variant === "card" && low !== med) {
    return (
      <picture>
        <source media="(max-width: 767px)" srcSet={low} />
        <img
          src={med}
          alt={alt}
          width={width}
          height={height}
          loading={loading}
          fetchPriority={fetchPriority}
          decoding="async"
          className={className}
        />
      </picture>
    );
  }
  if (variant === "responsive" && med !== full) {
    return (
      <picture>
        <source media="(min-width: 768px)" srcSet={full} />
        <img
          src={med}
          alt={alt}
          width={width}
          height={height}
          loading={loading}
          fetchPriority={fetchPriority}
          decoding="async"
          className={className}
        />
      </picture>
    );
  }
  const chosen = variant === "card" ? med : full;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={chosen}
      alt={alt}
      width={width}
      height={height}
      loading={loading}
      fetchPriority={fetchPriority}
      decoding="async"
      className={className}
    />
  );
}
