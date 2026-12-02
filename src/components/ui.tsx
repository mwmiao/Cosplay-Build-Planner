import Link from "next/link";
import { ChevronLeftIcon, DressFormIcon } from "./Icons";

const statusColors: Record<string, string> = {
  idea: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  researching: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  building: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  finished: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
  needed: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  ordered: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  arrived: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
  done: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
};

export function StatusBadge({ status, label }: { status: string; label: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border border-zinc-900/10 dark:border-white/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
        statusColors[status] ?? statusColors.idea
      }`}
    >
      {label}
    </span>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      className="tape h-3 w-full overflow-hidden rounded-sm"
    >
      <div className="h-full rounded-sm bg-brand-600 dark:bg-brand-400 transition-all" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-zinc-300 px-6 py-10 text-center dark:border-zinc-700">
      <DressFormIcon className="mx-auto mb-2 h-12 w-12 text-zinc-400 dark:text-zinc-500" />
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      {children ? <div className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{children}</div> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
    >
      <ChevronLeftIcon className="h-4 w-4" />
      {children}
    </Link>
  );
}

export function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="card p-3">
      <div className="font-mono text-[11px] font-medium uppercase tracking-widest text-zinc-600 dark:text-zinc-400">{label}</div>
      <div className="mt-1 font-display text-xl font-semibold leading-tight tabular-nums sm:text-2xl">{value}</div>
      {sub ? <div className="text-xs text-zinc-600 dark:text-zinc-400">{sub}</div> : null}
    </div>
  );
}
