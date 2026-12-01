// A small JSON Schema (2020-12) checker for the keywords our schemas use, so
// the data build needs no dependencies. A keyword it does not know throws
// instead of passing silently, so a schema edit can never weaken a check
// without a test noticing.
const KNOWN = new Set([
  '$schema', '$id', '$defs', '$ref', 'title', 'type', 'const', 'enum', 'required', 'properties',
  'additionalProperties', 'items', 'minItems', 'maxItems', 'minLength', 'maxLength', 'pattern',
  'minimum', 'maximum', 'format',
]);

const TYPES = {
  object: (v) => v !== null && typeof v === 'object' && !Array.isArray(v),
  array: Array.isArray,
  string: (v) => typeof v === 'string',
  number: (v) => typeof v === 'number' && Number.isFinite(v),
  integer: Number.isInteger,
  boolean: (v) => typeof v === 'boolean',
};

const FORMATS = {
  // Only web links: no javascript:, data: or file: URLs reach a card.
  uri: (v) => URL.canParse(v) && /^https?:$/.test(new URL(v).protocol),
  'date-time': (v) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(v) && !Number.isNaN(Date.parse(v)),
};

// Returns a list of { path, message }; empty means valid. Paths are JSON
// Pointers into the value, e.g. /artifacts/0/sources.
export function validate(schema, value) {
  const errors = [];
  check(schema, value, '', schema, errors);
  return errors;
}

function resolve(ref, root) {
  const match = /^#\/\$defs\/([\w-]+)$/.exec(ref);
  const target = match && root.$defs?.[match[1]];
  if (!target) throw new Error(`validate: cannot resolve $ref ${ref}`);
  return target;
}

function check(schema, value, path, root, errors) {
  for (const key of Object.keys(schema)) {
    if (!KNOWN.has(key)) throw new Error(`validate: unsupported keyword ${key} at ${path || '/'}`);
  }
  const fail = (message) => errors.push({ path: path || '/', message });

  if (schema.$ref) return check(resolve(schema.$ref, root), value, path, root, errors);
  if ('const' in schema && value !== schema.const) return fail(`must be ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(value)) return fail(`must be one of ${schema.enum.join(', ')}`);
  if (schema.type && !TYPES[schema.type](value)) return fail(`must be ${schema.type}`);

  if (typeof value === 'string') {
    if (value.length < (schema.minLength ?? 0)) fail(`must have at least ${schema.minLength} characters`);
    if (value.length > (schema.maxLength ?? Infinity)) fail(`must have at most ${schema.maxLength} characters`);
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) fail(`must match ${schema.pattern}`);
    if (schema.format && !FORMATS[schema.format](value)) fail(`must be a valid ${schema.format}`);
  }
  if (typeof value === 'number') {
    if (value < (schema.minimum ?? -Infinity)) fail(`must be at least ${schema.minimum}`);
    if (value > (schema.maximum ?? Infinity)) fail(`must be at most ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (value.length < (schema.minItems ?? 0)) fail(`must have at least ${schema.minItems} item(s)`);
    if (value.length > (schema.maxItems ?? Infinity)) fail(`must have at most ${schema.maxItems} items`);
    if (schema.items) value.forEach((item, i) => check(schema.items, item, `${path}/${i}`, root, errors));
  }
  if (TYPES.object(value)) {
    for (const key of schema.required ?? []) {
      if (!Object.hasOwn(value, key)) fail(`must have ${key}`);
    }
    for (const [key, item] of Object.entries(value)) {
      const sub = schema.properties?.[key];
      if (sub) check(sub, item, `${path}/${key}`, root, errors);
      else if (schema.additionalProperties === false) fail(`must not have ${key}`);
    }
  }
}
