import { adAuthEnMessages, type AdAuthMessageKey, type AdAuthMessageOverrides, type AdAuthMessages } from "./en-messages.ts";
import { formatAdAuthMessage, type AdAuthMessageValues } from "./format.ts";

export type AdAuthI18nOptions = {
  locale?: string;
  messages?: AdAuthMessageOverrides | AdAuthMessages | null;
};

export type AdAuthI18n = {
  locale: string;
  messages: AdAuthMessages;
  t: (key: AdAuthMessageKey, values?: AdAuthMessageValues) => string;
  formatDateTime: (value: string | Date) => string;
  formatDate: (value: string | Date) => string;
};

function resolveLocale(locale?: string) {
  const next = locale?.trim();
  return next || "en";
}

function resolveMessages(overrides?: AdAuthMessageOverrides | AdAuthMessages | null): AdAuthMessages {
  const messages = { ...adAuthEnMessages } as AdAuthMessages;
  if (!overrides) return messages;
  for (const key of Object.keys(adAuthEnMessages) as AdAuthMessageKey[]) {
    const value = overrides[key];
    if (typeof value === "string" && value.trim()) messages[key] = value;
  }
  return messages;
}

function formatWith(locale: string, value: string | Date, options: Intl.DateTimeFormatOptions) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(locale, options).format(date);
  } catch {
    return new Intl.DateTimeFormat("en", options).format(date);
  }
}

export function createAdAuthI18n(options: AdAuthI18nOptions = {}): AdAuthI18n {
  const locale = resolveLocale(options.locale);
  const messages = resolveMessages(options.messages);
  return {
    locale,
    messages,
    t(key, values) {
      return formatAdAuthMessage(messages[key] || adAuthEnMessages[key] || key, values, locale);
    },
    formatDateTime(value) {
      return formatWith(locale, value, { dateStyle: "medium", timeStyle: "short" });
    },
    formatDate(value) {
      return formatWith(locale, value, { dateStyle: "medium" });
    },
  };
}

export const defaultAdAuthI18n = createAdAuthI18n();
