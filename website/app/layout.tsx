import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import Image from 'next/image';
import Link from 'next/link';
import './globals.css';

// Downloaded at build time and served from this site; visitors never call Google.
const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

const description =
  'Sacred pauses your most distracting iPhone apps at your prayer times, until you have prayed.';

export const metadata: Metadata = {
  title: { default: 'Sacred: pray before you scroll', template: '%s | Sacred' },
  description,
  openGraph: { title: 'Sacred: pray before you scroll', description, type: 'website' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <header className="sticky top-0 z-20 border-b border-line/70 bg-paper/75 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
            <Link href="/" className="flex items-center gap-2.5 text-lg font-semibold">
              <Image src="/logo.png" alt="" width={32} height={32} className="rounded-lg" unoptimized />
              Sacred
            </Link>
            <nav className="flex gap-5 text-sm text-muted sm:gap-8">
              <Link href="/#how" className="hidden hover:text-ink sm:block">How it works</Link>
              <Link href="/#features" className="hidden hover:text-ink sm:block">Features</Link>
              <Link href="/support" className="hover:text-ink">Support</Link>
              <Link href="/privacy" className="hover:text-ink">Privacy</Link>
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-10 text-sm text-muted">
            <span>© 2026 Sacred</span>
            <div className="flex gap-6">
              <Link href="/privacy" className="hover:text-ink">Privacy Policy</Link>
              <Link href="/support" className="hover:text-ink">Support</Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
