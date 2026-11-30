type Field =
  | { type: "integer"; default?: number; min?: number; max?: number }
  | { type: "boolean"; default?: boolean };

export interface ConfigIssue {
  readonly key: string;
  readonly code: "missing" | "invalid" | "invalid-schema";
}

export class ConfigError extends Error {
  constructor(readonly issues: readonly ConfigIssue[]) {
    super(`Invalid configuration (${issues.map(({ key, code }) => `${key}: ${code}`).join(", ")})`);
    this.name = "ConfigError";
  }
}

type Parsed<Schema> = {
  -readonly [Key in keyof Schema]: Schema[Key] extends { type: "integer" } ? number : boolean;
};

/** Validate known configuration fields and report all failures together. */
export function readConfig<const Schema extends Record<string, Field>>(
  input: Readonly<Record<string, string | undefined>>,
  schema: Schema,
): Parsed<Schema> {
  const issues: ConfigIssue[] = [];
  const values: [string, number | boolean][] = [];

  for (const [key, field] of Object.entries(schema)) {
    const raw = Object.hasOwn(input, key) ? input[key] : undefined;
    let value: number | boolean | undefined;
    if (field.type === "integer") {
      const { min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER } = field;
      if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min > max ||
        (field.default !== undefined && !isIntegerInRange(field.default, min, max))) {
        issues.push({ key, code: "invalid-schema" });
        continue;
      }
      const candidate = raw === undefined ? field.default : /^-?\d+$/.test(raw) ? Number(raw) : NaN;
      if (candidate !== undefined && isIntegerInRange(candidate, min, max)) value = candidate;
    } else {
      if (field.default !== undefined && typeof field.default !== "boolean") {
        issues.push({ key, code: "invalid-schema" });
        continue;
      }
      if (raw === undefined) value = field.default;
      if (raw === "true" || raw === "false") value = raw === "true";
    }

    if (value === undefined) issues.push({ key, code: raw === undefined ? "missing" : "invalid" });
    else values.push([key, value]);
  }

  if (issues.length) throw new ConfigError(issues);
  return Object.fromEntries(values) as Parsed<Schema>;
}

function isIntegerInRange(value: number, min: number, max: number): boolean {
  return Number.isSafeInteger(value) && value >= min && value <= max;
}
