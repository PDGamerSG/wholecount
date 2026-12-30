import type { Metadata } from "next";
import { Frame } from "@/components/frame";
import { Toaster } from "@/components/ui/sonner";

export const metadata: Metadata = { title: "Demo" };

export default function DemoLayout({ children }: LayoutProps<"/demo">) {
  return (
    <>
      <Frame>{children}</Frame>
      <Toaster position="bottom-center" theme="light" />
    </>
  );
}
