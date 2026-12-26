import assert from "node:assert/strict";
import test from "node:test";
import { createAdAuthI18n } from "../../packages/react/src/i18n/create.ts";
import { adAuthEnMessages } from "../../packages/react/src/i18n/en-messages.ts";
import { formatAdAuthMessage } from "../../packages/react/src/i18n/format.ts";

test("English remains the default and missing overrides fall back", () => {
  const i18n = createAdAuthI18n({
    locale: "ru",
    messages: { change: "Изменить" },
  });
  assert.equal(i18n.t("change"), "Изменить");
  assert.equal(i18n.t("password"), adAuthEnMessages.password);
  assert.equal(createAdAuthI18n().t("signInMethods"), "Sign-in methods");
});

test("messages interpolate values and pluralize with Intl", () => {
  assert.equal(formatAdAuthMessage("Rename {name}", { name: "Laptop" }), "Rename Laptop");
  const english = createAdAuthI18n();
  assert.equal(english.t("passkeyCount", { count: 1 }), "1 passkey");
  assert.equal(english.t("passkeyCount", { count: 3 }), "3 passkeys");
  const russian = createAdAuthI18n({
    locale: "ru",
    messages: {
      passkeyCount: "{count, plural, one {# ключ доступа} few {# ключа доступа} many {# ключей доступа} other {# ключа доступа}}",
    },
  });
  assert.equal(russian.t("passkeyCount", { count: 1 }), "1 ключ доступа");
  assert.equal(russian.t("passkeyCount", { count: 2 }), "2 ключа доступа");
  assert.equal(russian.t("passkeyCount", { count: 5 }), "5 ключей доступа");
});

test("dates use Intl for the requested locale", () => {
  const value = "2026-12-26T11:00:00.000Z";
  const english = createAdAuthI18n({ locale: "en-US" }).formatDateTime(value);
  const russian = createAdAuthI18n({ locale: "ru-RU" }).formatDateTime(value);
  assert.match(english, /2026/);
  assert.match(russian, /2026/);
  assert.notEqual(english, russian);
  assert.equal(createAdAuthI18n().formatDateTime("not-a-date"), "");
});
