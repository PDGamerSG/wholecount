import type { Metadata } from "next";
import { ButtonLink } from "@/components/button-link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="wrap py-24">
      <h1 className="heading">There is no page here</h1>
      <p className="mt-4 text-lg text-muted-foreground">The link may be old or mistyped.</p>
      <ButtonLink href="/" className="mt-7 h-12 px-5 text-base">
        Go to the home page
      </ButtonLink>
    </main>
  );
}
