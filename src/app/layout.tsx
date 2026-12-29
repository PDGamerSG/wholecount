import type { Metadata, Viewport } from "next";
import { Anek_Latin } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { Frame } from "@/components/frame";
import "./globals.css";

const anek = Anek_Latin({ variable: "--font-anek", subsets: ["latin", "latin-ext"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: "Wholecount",
  description: "A money check for the whole family. See where two records that should agree, do not.",
};
export const viewport: Viewport = { themeColor: "#eef2f4", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={anek.variable}>
      <body className="min-h-dvh antialiased">
        <Frame>{children}</Frame>
        <Toaster position="bottom-center" theme="light" />
      </body>
    </html>
  );
}
