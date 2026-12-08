import Link from 'next/link';
import { Faq } from '@/components/Faq';
import { SchedulePhone, ShieldPhone } from '@/components/Phone';
import { FAQ_ITEMS } from '@/site';

const steps = [
  ['Set your prayer times', 'Give each prayer a name, a time and a length that fits your day.'],
  ['Choose what to pause', 'Pick the apps, categories and websites that pull you away, with Apple’s own Screen Time picker.'],
  ['Pray to unlock', 'At prayer time those apps are paused until you pray or the window closes.'],
];

const features = [
  ['Streaks with grace', 'Grace days forgive a missed day, so one hard day does not erase your progress.', 'md:col-span-2'],
  ['Prayer reminders', 'Notifications at the times you set, delivered by your iPhone itself.', ''],
  ['Your own prayers', 'Write prayers, group them into collections and find them again with search.', ''],
  ['Journey', 'Look back on when you prayed, for how long, and what stayed with you.', 'md:col-span-2'],
  ['Intentions and journal', 'Note what you are praying for and what you want to remember afterwards.', 'md:col-span-2'],
  ['No ads, no tracking', 'There is no analytics or advertising code in the app.', ''],
];

const featuredFaq = ['screen-time-permission', 'app-names', 'prayer-times', 'streaks'];

function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className="text-center text-3xl font-semibold tracking-tight sm:text-5xl">{children}</h2>;
}

export default function Home() {
  return (
    <>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(60%_60%_at_75%_30%,rgba(45,212,191,0.22),transparent)]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-16 px-6 py-16 lg:grid-cols-2 lg:py-24">
          <div className="animate-rise text-center lg:text-left">
            <p className="inline-block rounded-full border border-teal-700/20 bg-teal-50 px-4 py-1.5 text-sm font-medium text-teal-800">
              Now in testing
            </p>
            <h1 className="mt-6 text-5xl leading-[1.05] font-bold tracking-tighter sm:text-7xl">
              Pray before
              <br />
              <span className="bg-linear-to-r from-teal-700 to-teal-400 bg-clip-text text-transparent">you scroll.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-md text-lg leading-relaxed text-muted lg:mx-0">
              Sacred pauses your most distracting apps at your prayer times, so the day has room to pray in. The pause lifts the moment you have prayed.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-4 lg:justify-start">
              <span className="rounded-full bg-ink px-7 py-3.5 font-medium text-white">Coming soon to iPhone</span>
              <Link href="/#how" className="px-3 py-3.5 font-medium text-muted hover:text-ink">See how it works →</Link>
            </div>
          </div>
          <div className="flex animate-rise justify-center [animation-delay:150ms]">
            <ShieldPhone className="z-10 animate-float" />
            <SchedulePhone className="mt-14 -ml-5 hidden rotate-6 sm:block" />
          </div>
        </div>
      </section>

      <section id="how" className="scroll-mt-16 border-t border-line py-24">
        <div className="mx-auto max-w-6xl px-6">
          <Heading>Set it up once.</Heading>
          <ol className="mt-14 grid gap-5 md:grid-cols-3">
            {steps.map(([title, text], index) => (
              <li key={title} className="reveal rounded-3xl border border-line bg-white p-8">
                <span className="grid size-10 place-items-center rounded-full bg-teal-50 font-semibold text-teal-700">{index + 1}</span>
                <h3 className="mt-8 text-xl font-semibold">{title}</h3>
                <p className="mt-2 leading-relaxed text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="features" className="scroll-mt-16 py-24">
        <div className="mx-auto max-w-6xl px-6">
          <Heading>Built for a daily practice</Heading>
          <div className="mt-14 grid gap-5 md:grid-cols-3">
            {features.map(([title, text, span]) => (
              <div key={title} className={`reveal rounded-3xl border border-line bg-white p-8 transition hover:-translate-y-1 hover:shadow-xl hover:shadow-teal-900/5 ${span}`}>
                <h3 className="text-xl font-semibold">{title}</h3>
                <p className="mt-2 max-w-md leading-relaxed text-muted">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-6">
        <div className="reveal mx-auto max-w-6xl rounded-[2.5rem] bg-[radial-gradient(circle_at_50%_0%,#134e4a,#080808_70%)] px-6 py-24 text-center text-white">
          <Heading>What you pause stays on your phone.</Heading>
          <p className="mx-auto mt-5 max-w-lg text-lg text-neutral-300">
            Apple never tells Sacred which apps you chose, only how many. Your selection is never uploaded.
          </p>
          <Link href="/privacy" className="mt-9 inline-block rounded-full bg-white px-7 py-3.5 font-medium text-ink hover:bg-teal-50">
            Read the privacy policy
          </Link>
        </div>
      </section>

      <section className="py-24">
        <div className="mx-auto max-w-3xl px-6">
          <Heading>Questions</Heading>
          <div className="mt-12">
            <Faq items={FAQ_ITEMS.filter((item) => featuredFaq.includes(item.id))} />
          </div>
          <p className="mt-6 text-center">
            <Link href="/support" className="font-medium text-teal-700 hover:underline">See all questions →</Link>
          </p>
        </div>
      </section>
    </>
  );
}
