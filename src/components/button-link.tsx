import type { VariantProps } from "class-variance-authority";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** A link that looks like a button. It stays a link for screen readers and for opening in a new tab. */
export function ButtonLink({ variant, className, ...props }: React.ComponentProps<typeof Link> & Pick<VariantProps<typeof buttonVariants>, "variant">) {
  return <Link className={cn(buttonVariants({ variant }), className)} {...props} />;
}
