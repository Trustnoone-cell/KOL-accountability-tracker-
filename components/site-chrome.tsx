import Link from "next/link";

export function SiteChrome({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-8 md:px-8">
      <header className="space-y-4">
        <p className="text-xs uppercase tracking-[0.25em] text-sky-300">{eyebrow}</p>
        <h1 className="text-3xl font-semibold tracking-tight text-white md:text-4xl">{title}</h1>
        <nav className="flex flex-wrap gap-2">
          <Link
            href="/"
            className="rounded-full border border-slate-700 px-4 py-1.5 text-sm text-slate-300 hover:border-sky-400 hover:text-sky-200"
          >
            Tracker
          </Link>
          <Link
            href="/report"
            className="rounded-full border border-slate-700 px-4 py-1.5 text-sm text-slate-300 hover:border-sky-400 hover:text-sky-200"
          >
            Report a wallet
          </Link>
        </nav>
      </header>
      {children}
      <footer className="border-t border-slate-800 pt-6 text-xs text-slate-500">
        <p>
          Reports stay private. This site does not publish complaint counts, wallet labels, or screenshots. Nothing is
          sent to authorities automatically.
        </p>
      </footer>
    </div>
  );
}
