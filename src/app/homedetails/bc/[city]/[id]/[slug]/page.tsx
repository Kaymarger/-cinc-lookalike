import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { preload } from "react-dom";
import { PropertyDetail } from "@/components/property-detail";
import { catalogListing } from "@/lib/catalog";
import { creaPhotoUrl } from "@/lib/crea-photo";
import { listingMetadataDescription } from "@/lib/listing-safe";
import { propertyHref, propertySlug } from "@/lib/listing-url";
import { formatPrice } from "@/lib/search";
import { properties } from "@/lib/properties";

type Params = Promise<{ city: string; id: string; slug: string }>;

export const dynamicParams = true;

export function generateStaticParams() {
  return properties.slice(0, 24).map((p) => {
    const href = propertyHref(p);
    // /homedetails/bc/{city}/{id}/{slug}
    const parts = href.split("/");
    return {
      city: parts[3],
      id: parts[4],
      slug: parts[5],
    };
  });
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { id } = await params;
  const property = await catalogListing(id);
  if (!property) return { title: "Listing not found" };
  const canonical = propertyHref(property);
  const title = `${property.address}, ${property.city} ${property.province} ${property.postalCode} Home for Sale`;
  const description = `${formatPrice(property.price)} · ${listingMetadataDescription(property)}`;
  const image = property.images?.[0] ? creaPhotoUrl(property.images[0], "med") : "/brand/hero.jpg";
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, images: [image] },
  };
}

export default async function HomeDetailsPage({
  params,
}: {
  params: Params;
}) {
  const { id, slug } = await params;
  const property = await catalogListing(id);
  if (!property) notFound();

  const canonicalSlug = propertySlug(property);
  if (slug !== canonicalSlug) {
    redirect(propertyHref(property));
  }

  const photo = property.images?.[0];
  if (photo) {
    preload(creaPhotoUrl(photo, "low"), { as: "image", fetchPriority: "high", media: "(max-width: 767px)" });
    preload(creaPhotoUrl(photo, "med"), { as: "image", fetchPriority: "high", media: "(min-width: 768px)" });
  }
  return <PropertyDetail property={property} />;
}
