type Item = { id: string; question: string; answer: string[] };

export function Faq({ items }: { items: Item[] }) {
  return (
    <div className="divide-y divide-line rounded-3xl border border-line bg-white px-6">
      {items.map((item) => (
        <details key={item.id} className="group py-5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
            {item.question}
            <span aria-hidden className="text-2xl font-light text-muted transition-transform group-open:rotate-45">+</span>
          </summary>
          {item.answer.map((paragraph) => (
            <p key={paragraph} className="mt-3 leading-relaxed text-muted">{paragraph}</p>
          ))}
        </details>
      ))}
    </div>
  );
}
