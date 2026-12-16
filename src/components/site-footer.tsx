import Link from "next/link";
import { BrandPicture } from "@/components/brand-picture";
import { DDF_DISCLAIMER } from "@/components/ddf-attribution";
import { QUICK_SEARCHES, quickSearchHref } from "@/lib/quick-searches";
import { SITE } from "@/lib/site";

const MENU = [
  { href: "/", label: "Home" },
  { href: "/search", label: "Search Homes" },
  { href: "/featured", label: "Featured" },
  { href: "/about", label: "About" },
  { href: "/contact#inquiry", label: "Contact" },
  { href: "/seller/homeestimate/homevaluation", label: "Home Estimate" },
];

const NEIGHBOURHOODS = QUICK_SEARCHES.filter((item) =>
  [
    "homes-for-sale-in-kitsilano",
    "homes-for-sale-in-yaletown",
    "homes-for-sale-in-coal-harbour",
    "homes-for-sale-in-mount-pleasant",
    "homes-for-sale-in-dunbar",
    "homes-for-sale-in-point-grey",
    "homes-for-sale-in-fairview",
    "homes-for-sale-in-cambie",
    "homes-for-sale-in-arbutus",
    "homes-for-sale-in-lynn-valley",
  ].includes(item.slug)
);
const LEGAL = [
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/faq", label: "FAQ" },
  { href: "/disclaimer", label: "Disclaimer" },
];

function Social({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      className="mr-3 inline-flex text-[22px] text-[#7b97aa] hover:text-[#3498d8]"
    >
      {children}
    </a>
  );
}

export function SiteFooter() {
  return (
    <footer id="footer" className="mt-auto border-t-4 border-[#04427d] bg-[#ebeff2] text-[#1f2930]">
      <div className="mx-auto grid max-w-[1350px] gap-8 px-4 py-10 md:grid-cols-3">
        <div>
          <Link href="/" prefetch={false} className="inline-block">
            <BrandPicture
              name="archibald-logo"
              fallback="png"
              alt="Archibald Real Estate Group"
              width={420}
              height={98}
              className="h-[42px] w-[180px] object-contain"
            />
          </Link>
          <p className="mt-4 text-sm leading-6">
            {SITE.company}
            <br />
            {SITE.agent}
            <br />
            {SITE.addressLine}
            <br />
            {SITE.cityLine}
            <br />
            <a href={`tel:${SITE.phoneTel}`} className="hover:underline">
              {SITE.phoneDisplay}
            </a>
          </p>
          <BrandPicture
            name="remax-logo"
            fallback="png"
            alt="RE/MAX"
            width={351}
            height={64}
            className="mt-4 h-8 w-[175px] object-contain"
          />
          <div className="mt-4">
            <Social href={SITE.facebook} label="Go to Facebook">
              <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden>
                <path d="M14 9h3V6h-3c-1.7 0-3 1.3-3 3v2H8v3h3v7h3v-7h3l1-3h-4V9c0-.6.4-1 1-1z" />
              </svg>
            </Social>
            <Social href={SITE.linkedin} label="Go to LinkedIn">
              <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden>
                <path d="M6.5 9H4V20h2.5V9zM5.2 4C4.3 4 3.6 4.7 3.6 5.6S4.3 7.2 5.2 7.2 6.8 6.5 6.8 5.6 6.1 4 5.2 4zM20 20h-2.5v-5.6c0-1.6-.6-2.6-2-2.6-1 0-1.6.7-1.9 1.4-.1.2-.1.6-.1.9V20H11V9h2.4v1.5c.4-.7 1.3-1.8 3.2-1.8 2.3 0 4 1.5 4 4.8V20z" />
              </svg>
            </Social>
            <Social href={SITE.instagram} label="Go to Instagram">
              <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden>
                <path d="M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zm0 2a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H7zm11 1.4a1 1 0 1 1 0 2 1 1 0 0 1 0-2zM12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" />
              </svg>
            </Social>
            <Social href={SITE.youtube} label="Go to Youtube">
              <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden>
                <path d="M23 12.2s0-3.2-.4-4.6c-.2-.9-.9-1.6-1.8-1.8C19.2 5.4 12 5.4 12 5.4s-7.2 0-8.8.4c-.9.2-1.6.9-1.8 1.8C1 9 1 12.2 1 12.2s0 3.2.4 4.6c.2.9.9 1.6 1.8 1.8 1.6.4 8.8.4 8.8.4s7.2 0 8.8-.4c.9-.2 1.6-.9 1.8-1.8.4-1.4.4-4.6.4-4.6zM9.8 15.5v-6.6l6.2 3.3-6.2 3.3z" />
              </svg>
            </Social>
          </div>
        </div>

        <div>
          <h4 className="text-base font-bold text-[#1f2930]">Menu</h4>
          <ul className="mt-3 columns-2 text-sm">
            {MENU.map((item) => (
              <li key={item.href} className="mb-2 break-inside-avoid">
                <Link href={item.href} prefetch={item.href === "/" ? false : undefined} className="uppercase hover:underline">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="text-base font-bold text-[#1f2930]">Neighbourhoods</h4>
          <ul className="mt-3 columns-2 text-sm">
            {NEIGHBOURHOODS.map((item) => (
              <li key={item.slug} className="mb-2 break-inside-avoid">
                <Link href={quickSearchHref(item)} className="hover:underline">
                  {item.label.replace("Homes for Sale in ", "")}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mx-auto flex max-w-[1350px] flex-col gap-4 px-4 pb-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <BrandPicture
          name="fair-housing"
          fallback="png"
          alt="Fair Housing/Equal Opportunity"
          width={91}
          height={64}
          className="h-8 w-[46px] object-contain"
        />
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-[12px] font-bold tracking-[1px] uppercase">
          {LEGAL.map((item) => (
            <Link key={item.href} href={item.href}>
              {item.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="bg-white px-4 py-4 text-[12px] leading-relaxed text-[#7b97aa] sm:px-6">
        <div className="mx-auto max-w-[1350px] space-y-3">
          <img src="/brand/mls-vancouver.gif" alt="MIMLS" width={80} height={28} className="h-7 w-20 object-contain" />
          <p>{DDF_DISCLAIMER}</p>
          <p>
            Each listing shows the listing brokerage. The Powered by REALTOR.ca mark links to that listing on REALTOR.ca.
            Confirm price, status, and availability with the listing brokerage. Real estate services on this site are provided by {SITE.company}.
          </p>
        </div>
      </div>
    </footer>
  );
}
