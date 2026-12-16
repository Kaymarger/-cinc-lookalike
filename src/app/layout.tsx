import type { Metadata } from "next";
import { Lato, Roboto, Work_Sans } from "next/font/google";
import { AdPixels, MetaPageViewBootstrap } from "@/components/ad-pixels";
import { AppChrome } from "@/components/app-chrome";
import { CompareProvider } from "@/lib/compare";
import { OfficeSessionProvider } from "@/components/cinc/office-session";
import { DemoAuthProvider } from "@/lib/demo-auth";
import { LeadsProvider } from "@/lib/leads";
import { RecentlyViewedProvider } from "@/lib/recently-viewed";
import { SavedHomesProvider } from "@/lib/saved-homes";
import { SavedSearchesProvider } from "@/lib/saved-searches";
import { SearchScrollMemory } from "@/components/search-scroll-memory";
import "./globals.css";

const lato = Lato({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
  adjustFontFallback: true,
  fallback: ["Lato Fallback", "Arial", "sans-serif"],
  preload: true,
});

const roboto = Roboto({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
  adjustFontFallback: true,
  fallback: ["Roboto Fallback", "Arial", "sans-serif"],
  preload: false,
});

const workSans = Work_Sans({
  variable: "--font-accent",
  subsets: ["latin"],
  weight: ["400", "600"],
  display: "swap",
  preload: false,
});

export const viewport = {
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL("https://vancouverpropertysearch.ca"),
  title: {
    default: "Greater Vancouver Area Home Search",
    template: "%s · Greater Vancouver Area Home Search",
  },
  description:
    "Search British Columbia homes for sale with Archibald Real Estate Group. Listing data is supplied through REALTOR.ca DDF.",
  openGraph: {
    title: "Greater Vancouver Area Home Search",
    description:
      "Search British Columbia homes for sale with Casey Archibald at Archibald Real Estate Group.",
    url: "https://vancouverpropertysearch.ca",
    siteName: "Greater Vancouver Area Home Search",
    locale: "en_CA",
    type: "website",
  },
  twitter: {
    card: "summary",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${lato.variable} ${roboto.variable} ${workSans.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <AdPixels />
        <SearchScrollMemory />
        <SavedHomesProvider>
          <SavedSearchesProvider>
            <CompareProvider>
              <RecentlyViewedProvider>
                <LeadsProvider>
                  <DemoAuthProvider>
                    <OfficeSessionProvider>
                      <AppChrome>{children}</AppChrome>
                    </OfficeSessionProvider>
                  </DemoAuthProvider>
                </LeadsProvider>
              </RecentlyViewedProvider>
            </CompareProvider>
          </SavedSearchesProvider>
        </SavedHomesProvider>
        <MetaPageViewBootstrap />
      </body>
    </html>
  );
}
