import Image from "next/image";
import Link from "next/link";
import { FamilyStick, type StickPerson } from "@/components/home/family-stick";
import { site } from "@/components/home/site";
import { ButtonLink } from "@/components/button-link";
import { Compare } from "@/components/tally";
import { isOpen, slips, testedLabel } from "@/components/words";
import { mehtaFamily } from "@/data/mehta-family";
import { checkFamily, type FamilyResult } from "@/engine/check";
import { rupees } from "@/engine/money";
import ownerView from "../../public/screens/ramesh-own.webp";
import familyView from "../../public/screens/ramesh-from-asha.webp";

const records = [
  { name: "Linked accounts", from: "Banks, funds and brokers, with your consent", shows: "The balances and payments you remembered to link", misses: "Anything nobody linked" },
  { name: "Tax statement (AIS)", from: "The same institutions, reporting to the tax department", shows: "Interest and dividends paid on your PAN", misses: "Loans, and accounts that paid nothing" },
  { name: "Credit report", from: "Lenders", shows: "Loans and cards that lenders reported", misses: "Deposits and savings" },
];

const results = [
  {
    name: "Hidden accounts found, out of 203",
    bars: [
      ["Simple rules", 106, "106"],
      ["Wholecount", 203, "203"],
    ],
    full: 203,
  },
  {
    name: "Family totals that were right, out of 100",
    bars: [
      ["Adding up every record", 0, "0"],
      ["Wholecount", 100, "100"],
    ],
    full: 100,
  },
  {
    name: "False alarms per family",
    bars: [
      ["Simple rules", 2.6, "2.60"],
      ["Wholecount", 0.91, "0.91"],
    ],
    full: 2.6,
  },
] as const;

const limits = [
  ["It cannot see everything.", "PPF, gold, cash and most insurance leave no trace in these three records."],
  ["It does not stop a scam.", "It looks at records after the money has moved, not while it is moving."],
  ["It does not accuse anyone.", "It says two records don’t agree. You decide what that means."],
  ["It has not read a real tax statement yet.", "The file layout comes from public open-source work. Every record here is made up."],
];

export default function Home() {
  const checked = checkFamily(mehtaFamily);
  // The same family if the joint deposit is wrongly kept as two.
  const copied = checkFamily(mehtaFamily, { "dad:double:mum-sbi-2": "different" });
  const sbi = (r: FamilyResult) => r.people.flatMap((p) => p.findings).find((f) => f.id === "dad:account:2025:deposit:sbi")!;
  const people: StickPerson[] = mehtaFamily.people
    .filter((p) => !p.guardianId)
    .map((p) => ({
      id: p.id,
      name: p.name,
      notches: (checked.people.find((c) => c.personId === p.id)?.findings ?? []).map((f) => ({
        id: f.id,
        gap: isOpen(f) ? { id: f.id, title: f.title, why: f.why, slips: slips(f) } : undefined,
      })),
    }));
  const deposit = sbi(checked);

  return (
    <>
      <header className="wrap flex h-18 items-center justify-between gap-4">
        <Link href="/" className="text-2xl font-[650] tracking-tight [font-stretch:88%]">
          Wholecount
        </Link>
        <nav className="flex items-center gap-1 sm:gap-2">
          <a href="#how" className="hidden rounded-lg px-3 py-2.5 font-medium hover:bg-secondary md:block">
            How it works
          </a>
          <a href="#results" className="hidden rounded-lg px-3 py-2.5 font-medium hover:bg-secondary md:block">
            Test results
          </a>
          <a href={site.code} className="hidden rounded-lg px-3 min-[360px]:block py-2.5 font-medium hover:bg-secondary">
            Code
          </a>
          <ButtonLink href="/demo" className="h-11 px-4 text-base">
            Open the demo
          </ButtonLink>
        </nav>
      </header>

      <main>
        <section className="wrap grid items-end gap-x-16 gap-y-8 pt-10 pb-8 sm:pt-14 sm:pb-12 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <div>
            <h1 className="max-w-[17ch] text-[clamp(2.9rem,8.2vw,5.75rem)] leading-[0.98] [font-stretch:80%]">Does your family’s money add up?</h1>
            <p className="mt-6 max-w-[56ch] text-xl leading-snug text-muted-foreground">
              Wholecount compares the accounts you linked with your tax statement and credit report. Where two records should agree and don’t, it tells the person they belong to.
            </p>
          </div>
          <p className="max-w-[56ch] border-t border-input pt-4 text-muted-foreground lg:border-0 lg:pt-0">
            This is the Mehta family, who are made up. Each notch is one thing we compared. White means both sides agree.{" "}
            <span className="font-semibold text-gap-ink">Gold means one side is missing.</span> Pick one to see it.
          </p>
        </section>

        <FamilyStick people={people} first="dad:account:2025:deposit:sbi" />

        <section id="how" className="wrap scroll-mt-6 pt-24 lg:pt-32">
          <h2 className="heading max-w-[20ch]">Each record knows something the others don’t</h2>
          <table className="mt-10 block w-full text-left md:table">
            <thead className="sr-only md:not-sr-only">
              <tr className="border-b border-input text-muted-foreground">
                <th scope="col" className="py-3 pr-6 font-medium">
                  Record
                </th>
                <th scope="col" className="py-3 pr-6 font-medium">
                  Who writes it
                </th>
                <th scope="col" className="py-3 pr-6 font-medium">
                  What it shows
                </th>
                <th scope="col" className="py-3 font-medium">
                  What it misses
                </th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group">
              {records.map((r) => (
                <tr key={r.name} className="block border-b py-5 align-top md:table-row md:py-0">
                  <th scope="row" className="block text-xl font-semibold md:table-cell md:w-[23%] md:py-6 md:pr-6">
                    {r.name}
                  </th>
                  <td className="mt-1 block text-muted-foreground md:table-cell md:w-[27%] md:py-6 md:pr-6">{r.from}</td>
                  <td className="mt-3 block md:table-cell md:w-[27%] md:py-6 md:pr-6">
                    <span className="font-medium md:hidden">Shows: </span>
                    {r.shows}
                  </td>
                  <td className="mt-1 block md:table-cell md:py-6">
                    <span className="font-medium md:hidden">Misses: </span>
                    {r.misses}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="wrap pt-24 lg:pt-32">
          <h2 className="heading max-w-[24ch]">It counts each account once, or the copy hides something</h2>
          <p className="mt-5 max-w-[62ch] text-lg text-muted-foreground">
            Ramesh and Sunita hold one deposit together, and both added it. Counted twice, it adds {rupees(copied.linkedTotal - checked.linkedTotal)} that does not exist. It also seems to earn
            interest twice, which covers up part of what is missing.
          </p>
          <div className="mt-10 grid gap-10 lg:grid-cols-2 lg:gap-16">
            {[
              { name: "Added twice, counted twice", total: copied.linkedTotal, gap: sbi(copied) },
              { name: "Added twice, counted once", total: checked.linkedTotal, gap: sbi(checked) },
            ].map((c) => (
              <div key={c.name}>
                <h3 className="text-xl font-semibold">{c.name}</h3>
                <p className="figures mt-1 mb-5 text-muted-foreground">Family total {rupees(c.total)}</p>
                <Compare slips={slips(c.gap)} />
              </div>
            ))}
          </div>
        </section>

        <section className="mt-24 bg-primary text-primary-foreground lg:mt-32">
          <div className="wrap grid gap-12 py-20 lg:grid-cols-[5fr_6fr] lg:gap-16 lg:py-28">
            <div>
              <h2 className="heading">It looks for the ordinary reason first</h2>
              <p className="mt-5 max-w-[48ch] text-lg text-primary-foreground/80">
                Most differences are harmless. The same interest can be listed twice, or belong to a joint deposit already counted. Wholecount tests those reasons before it asks you to look at
                anything.
              </p>
              <p className="mt-4 max-w-[48ch] text-lg text-primary-foreground/80">When it cannot tell, it says so.</p>
            </div>
            <div>
              <h3 className="text-xl font-semibold">Ramesh’s bank reported ₹1,06,000 in interest. His linked deposits explain ₹38,237.</h3>
              <ul className="mt-5 divide-y divide-primary-foreground/20 border-y border-primary-foreground/20">
                {deposit.tested.map((t) => (
                  <li key={t.reason} className="flex justify-between gap-6 py-4">
                    <span>{t.reason}</span>
                    <span className="shrink-0 text-primary-foreground/75">{testedLabel(t.fits, false)}</span>
                  </li>
                ))}
              </ul>
              <p className="figures mt-5 text-xl font-semibold text-gap">₹67,763 is left with no reason</p>
            </div>
          </div>
        </section>

        <section className="wrap grid items-center gap-14 pt-24 lg:grid-cols-[5fr_6fr] lg:gap-16 lg:pt-32">
          <div>
            <h2 className="heading">You see yours first, and choose who else does</h2>
            <p className="mt-5 max-w-[48ch] text-lg text-muted-foreground">
              Ramesh sees both of his findings in full. His daughter Asha sees only that there are two. He can share one of them with her and keep the other to himself.
            </p>
            <p className="mt-4 max-w-[48ch] text-lg text-muted-foreground">The tax statement opens on the phone it was picked on. It is not uploaded.</p>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:gap-8">
            <Shot src={ownerView} alt="Ramesh’s phone, listing his unlinked SBI deposit and Cosmos Bank account" caption="On Ramesh’s phone" />
            <Shot src={familyView} alt="Asha’s phone, saying only Ramesh can see his findings" caption="On Asha’s phone" />
          </div>
        </section>

        <section id="results" className="wrap scroll-mt-6 pt-24 lg:pt-32">
          <h2 className="heading max-w-[22ch]">Tested on 100 families written without seeing its code</h2>
          <p className="mt-5 max-w-[62ch] text-lg text-muted-foreground">
            The families are made up. They were written from the data format alone, after the engine was finished, and it ran on them once. “Simple rules” is the quick version: one rule for each kind
            of problem, matching names only.
          </p>
          <div className="mt-10 grid gap-12 lg:grid-cols-3 lg:gap-12">
            {results.map((r) => (
              <div key={r.name}>
                <h3 className="text-lg font-semibold">{r.name}</h3>
                <ul className="mt-4 space-y-4">
                  {r.bars.map(([name, value, label], i) => (
                    <li key={name}>
                      <div className="mb-1.5 flex justify-between gap-4">
                        <span className={i ? "font-semibold" : "text-muted-foreground"}>{name}</span>
                        <span className={i ? "figures font-semibold" : "figures text-muted-foreground"}>{label}</span>
                      </div>
                      <div className="h-9 rounded-sm bg-secondary" aria-hidden>
                        <div className={i ? "h-full rounded-sm bg-primary" : "h-full rounded-sm bg-input"} style={{ width: `${(value / r.full) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-8 max-w-[62ch] text-muted-foreground">
            This is not real-world accuracy. It also missed 45 of 46 stopped pensions and rents on that run, which we then fixed.{" "}
            <a href={`${site.code}/blob/main/results/outside-first-run.md`} className="font-medium text-foreground underline underline-offset-4">
              Read what it got wrong
            </a>
            .
          </p>
        </section>

        <section className="wrap grid gap-6 pt-24 lg:grid-cols-[5fr_6fr] lg:gap-16 lg:pt-32">
          <h2 className="heading">Made to fit inside WealthNest</h2>
          <div className="max-w-[60ch] space-y-4 text-lg">
            <p>WealthNest can already link a family’s accounts and fetch a credit report. Wholecount needs one more record, the tax statement, and the check that compares all three.</p>
            <p className="text-muted-foreground">The check uses fixed rules, not a language model, so every result can show the records behind it.</p>
          </div>
        </section>

        <section className="wrap pt-24 lg:pt-32">
          <h2 className="heading">What it can’t do</h2>
          <dl className="mt-8 grid gap-x-16 gap-y-8 md:grid-cols-2">
            {limits.map(([name, text]) => (
              <div key={name} className="border-t border-input pt-4">
                <dt className="text-xl font-semibold">{name}</dt>
                <dd className="mt-1.5 max-w-[52ch] text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="wrap pt-24 pb-24 lg:pt-32 lg:pb-32">
          <h2 className="heading max-w-[18ch]">Pick up any phone in the Mehta family</h2>
          <p className="mt-5 max-w-[52ch] text-lg text-muted-foreground">Switch between four people, answer a finding, share it, or add a made-up tax statement. There is nothing to sign up for.</p>
          <ButtonLink href="/demo" className="mt-7 h-13 px-6 text-lg">
            Open the demo
          </ButtonLink>
        </section>
      </main>

      <footer className="border-t">
        <div className="wrap flex flex-col gap-3 py-8 text-[0.9375rem] text-muted-foreground md:flex-row md:justify-between md:gap-10">
          <p className="max-w-[70ch]">A student entry for the WealthNest National Case Study Challenge 2026. It is not a WealthNest product and is not connected to WealthNest’s systems.</p>
          <a href={site.code} className="shrink-0 font-medium text-foreground underline underline-offset-4">
            Code on GitHub
          </a>
        </div>
      </footer>
    </>
  );
}

const Shot = ({ src, alt, caption }: { src: typeof ownerView; alt: string; caption: string }) => (
  <figure>
    <Image src={src} alt={alt} sizes="(min-width: 1024px) 18rem, 45vw" placeholder="blur" className="h-auto w-full rounded-2xl border shadow-[0_24px_48px_-28px_rgb(23_38_77/0.4)] sm:rounded-3xl" />
    <figcaption className="mt-3 text-center text-[0.9375rem] font-medium">{caption}</figcaption>
  </figure>
);
