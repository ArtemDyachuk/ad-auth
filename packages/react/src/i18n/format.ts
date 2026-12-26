export type AdAuthMessageValues = Record<string, string | number>;

const PLURAL_START = /\{([A-Za-z0-9_]+),\s*plural,/g;

function pluralCategory(locale: string, count: number) {
  try {
    return new Intl.PluralRules(locale).select(count);
  } catch {
    return new Intl.PluralRules("en").select(count);
  }
}

function readBalanced(source: string, start: number) {
  let depth = 0;
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (char === "{") depth += 1;
    if (char === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  return source.slice(start);
}

function parsePluralForms(body: string) {
  const forms: Record<string, string> = {};
  const pattern = /(=\d+|[A-Za-z]+)\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(body))) {
    const key = match[1];
    const open = match.index + match[0].length - 1;
    const block = readBalanced(body, open);
    forms[key] = block.slice(1, -1);
    pattern.lastIndex = open + block.length;
  }
  return forms;
}

function interpolate(template: string, values: AdAuthMessageValues) {
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (full, name: string) => (
    name in values ? String(values[name]) : full
  )).replace(/#/g, values.count == null ? "#" : String(values.count));
}

export function formatAdAuthMessage(
  template: string,
  values: AdAuthMessageValues = {},
  locale = "en",
) {
  let output = template;
  const matches = [...template.matchAll(PLURAL_START)];
  for (const match of matches.reverse()) {
    const name = match[1];
    const start = match.index ?? 0;
    const block = readBalanced(template, start);
    const forms = parsePluralForms(block.slice(match[0].length, -1));
    const raw = values[name];
    const count = typeof raw === "number" ? raw : Number(raw);
    const exact = Number.isFinite(count) ? forms[`=${count}`] : undefined;
    const category = Number.isFinite(count) ? pluralCategory(locale, count) : "other";
    const chosen = exact ?? forms[category] ?? forms.other ?? "";
    output = `${output.slice(0, start)}${interpolate(chosen, { ...values, count: Number.isFinite(count) ? count : raw ?? "" })}${output.slice(start + block.length)}`;
  }
  return interpolate(output, values);
}
