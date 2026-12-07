import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { locales, type Locale } from "@/lib/constants";
import { getLocale, isLocale, tAsync } from "@/lib/i18n";
import { getSiteContacts } from "@/lib/site-content";
import { pageMetadata } from "@/lib/seo";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { FloatingActions } from "@/components/FloatingActions";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = getLocale(raw);
  const dict = await tAsync(locale);
  return pageMetadata(locale, "/", dict.meta);
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;
  const [dict, siteContacts] = await Promise.all([tAsync(locale), getSiteContacts()]);

  return (
    <div lang={locale} className="flex min-h-full flex-1 flex-col">
      <Header locale={locale} dict={dict} />
      <main className="flex-1">{children}</main>
      <Footer locale={locale} dict={dict} contacts={siteContacts} />
      <FloatingActions dict={dict} contacts={siteContacts} />
    </div>
  );
}
