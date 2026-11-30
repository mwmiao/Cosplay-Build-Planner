import Link from "next/link";
import { DressFormIcon } from "@/components/Icons";
import { getI18n } from "@/i18n/server";

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <DressFormIcon className="h-16 w-16 text-zinc-400" />
      <h1 className="font-display text-3xl font-semibold">{t.notFound.title}</h1>
      <p className="text-zinc-600 dark:text-zinc-400">{t.notFound.text}</p>
      <Link href="/projects" className="btn-primary">
        {t.notFound.back}
      </Link>
    </main>
  );
}
