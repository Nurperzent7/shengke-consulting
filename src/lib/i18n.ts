import { defaultLocale, locales, type Locale } from "./constants";
import { getMessages } from "@/lib/site-content";
import { messages } from "@/messages";

export { localizedPath } from "@/lib/locale-path";

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

export function getLocale(param?: string): Locale {
  if (param && isLocale(param)) return param;
  return defaultLocale;
}

/** Sync baseline (build-time / fallback). Prefer `tAsync` in request paths. */
export function t(locale: Locale) {
  return messages[locale];
}

export async function tAsync(locale: Locale) {
  return getMessages(locale);
}
