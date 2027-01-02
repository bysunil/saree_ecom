import type { Metadata } from "next";
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/context/StoreContext";
import { StoreShell } from "@/components/StoreShell";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-cormorant",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jakarta",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://sasilks.com"),
  title: "Sasilks | Limited-Edition Handwoven Sarees",
  description:
    "Single-brand Indian D2C platform for 1-of-1 handwoven Kanchipuram, Banarasi, and bespoke heirloom sarees.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/brand/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/brand/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    siteName: "Sasilks",
    title: "Sasilks | Limited-Edition Handwoven Sarees",
    description:
      "Direct-from-master-weaver Kanchipuram, Banarasi, and bespoke heirloom sarees.",
    images: [{ url: "/brand/og-image.png", width: 1200, height: 630, alt: "Sasilks" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Sasilks | Limited-Edition Handwoven Sarees",
    description:
      "Direct-from-master-weaver Kanchipuram, Banarasi, and bespoke heirloom sarees.",
    images: ["/brand/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${cormorant.variable} ${jakarta.variable}`}>
      <body className="font-sans bg-ivory-silk text-charcoal-ink min-h-screen">
        <StoreProvider>
          <StoreShell>{children}</StoreShell>
        </StoreProvider>
      </body>
    </html>
  );
}
