import Link from "next/link";
import type { Dict } from "@/i18n";

/** Shown on every page while using a guest account: days left and how to keep the projects. */
export function GuestBanner({ expiresAt, t }: { expiresAt: Date; t: Dict }) {
  const G = t.guest;
  const days = Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / 86_400_000));
  return (
    <div
      role="status"
      data-testid="guest-banner"
      className={`mb-3 flex flex-wrap items-center justify-between gap-x-3 border-y py-1 text-xs ${
        days <= 5
          ? "border-amber-500 text-amber-900 dark:border-amber-600 dark:text-amber-200"
          : "border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400"
      }`}
    >
      <span className="min-w-[10rem] flex-1">{G.banner(days)}</span>
      <span className="flex gap-3">
        <Link href="/register" className="link inline-flex min-h-11 items-center">
          {G.createAccount}
        </Link>
        <Link href="/login" className="link inline-flex min-h-11 items-center">
          {G.logIn}
        </Link>
      </span>
    </div>
  );
}
