import type { Metadata, Viewport } from "next";
import { Anek_Latin } from "next/font/google";
import { site } from "@/components/home/site";
import "./globals.css";

const anek = Anek_Latin({ variable: "--font-anek", subsets: ["latin", "latin-ext"], axes: ["wdth"] });

const description = "A money check for the whole family. It compares linked accounts, tax statements and credit reports, and shows where two records that should agree, don’t.";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: "Wholecount: does your family’s money add up?", template: "%s | Wholecount" },
  description,
  openGraph: { type: "website", siteName: "Wholecount", url: "/", title: "Does your family’s money add up?", description },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#eef2f4", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={anek.variable}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
