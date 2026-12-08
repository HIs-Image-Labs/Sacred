import Image from 'next/image';

/** Illustrations of app screens, drawn in HTML. */
function Frame({ label, className = '', children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div
      role="img"
      aria-label={label}
      className={`aspect-[300/612] w-[272px] shrink-0 rounded-[3rem] bg-neutral-800 p-2.5 shadow-[0_50px_80px_-35px_rgba(6,60,54,0.55)] ring-1 ring-black/10 ${className}`}
    >
      <div className="relative flex h-full flex-col overflow-hidden rounded-[2.4rem] bg-[#080808] px-5 pt-14 pb-7 text-neutral-100">
        <div className="absolute top-3 left-1/2 h-6 w-20 -translate-x-1/2 rounded-full bg-black" />
        {children}
      </div>
    </div>
  );
}

export function ShieldPhone({ className }: { className?: string }) {
  return (
    <Frame label="The screen shown over a paused app: pray in Sacred to unlock" className={className}>
      <div className="absolute inset-x-0 top-0 h-2/3 bg-[radial-gradient(circle_at_50%_35%,rgba(20,184,166,0.22),transparent_65%)]" />
      <div className="relative flex flex-1 flex-col items-center text-center">
        <Image src="/logo.png" alt="" width={72} height={72} unoptimized className="mt-8 rounded-2xl" />
        <p className="mt-5 text-2xl font-semibold">Morning Prayer</p>
        <p className="mt-2 text-sm text-neutral-400">Pray in Sacred to unlock.</p>
        <p className="mt-9 text-[17px] leading-relaxed italic">“Be still, and know that I am God.”</p>
        <p className="mt-2 text-xs text-neutral-500">Psalm 46:10</p>
        <div className="mt-auto w-full rounded-2xl bg-teal-600 py-3.5 text-sm font-semibold">Begin Prayer</div>
        <p className="pt-3.5 text-xs text-neutral-500">Not Now</p>
      </div>
    </Frame>
  );
}

export function SchedulePhone({ className }: { className?: string }) {
  const prayers = [
    ['Morning Prayer', '7:00 AM', '10 min'],
    ['Midday Pause', '12:30 PM', '5 min'],
    ['Evening Prayer', '9:00 PM', '15 min'],
  ];
  return (
    <Frame label="A daily prayer schedule with three prayer times" className={className}>
      <p className="text-xl font-semibold">Prayer Schedule</p>
      <div className="mt-5 space-y-3">
        {prayers.map(([name, time, length]) => (
          <div key={name} className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
            <p className="text-2xl font-semibold tabular-nums">{time}</p>
            <div className="mt-1 flex justify-between text-xs text-neutral-400">
              <span>{name}</span>
              <span>{length}</span>
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}
