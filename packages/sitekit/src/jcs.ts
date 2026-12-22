// RFC 8785 JSON Canonicalization Scheme (JCS). Isomorphic (browser, Node, edge); no dependencies.
//
// JCS was designed so that ECMAScript's own JSON serialisation of primitives is already canonical:
//   - numbers: ES Number.prototype.toString (shortest round-trip form, "1e+30", "-0" -> "0"); NaN / ±Infinity
//     are not JSON and are rejected
//   - strings: JSON.stringify escaping (only ", \\ and U+0000..U+001F are escaped, as \b \t \n \f \r or \u00xx
//     lowercase); lone surrogates are not I-JSON (RFC 7493) and are rejected
//   - objects: members sorted by their keys' UTF-16 code units (Array.prototype.sort's default comparison),
//     no whitespace; members whose value is `undefined` are skipped like JSON.stringify does
// Ported unchanged from the profile gateway (core/jcs.ts). Tests: tests/jcs.test.ts (the RFC's own examples).

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

function str(s: string): string {
  if (LONE_SURROGATE.test(s)) throw new TypeError('JCS: string contains a lone surrogate (not I-JSON)');
  return JSON.stringify(s);
}

function ser(v: unknown, path: string): string {
  if (v === null) return 'null';
  switch (typeof v) {
    case 'boolean':
      return v ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(v)) throw new TypeError(`JCS: non-finite number at ${path || '$'}`);
      return JSON.stringify(v);
    case 'string':
      return str(v);
    case 'object': {
      if (Array.isArray(v)) return `[${v.map((x, i) => ser(x === undefined ? null : x, `${path}[${i}]`)).join(',')}]`;
      const o = v as Record<string, unknown>;
      if (typeof (o as { toJSON?: unknown }).toJSON === 'function') return ser((o as { toJSON: () => unknown }).toJSON(), path);
      const keys = Object.keys(o).filter(k => o[k] !== undefined).sort();
      return `{${keys.map(k => `${str(k)}:${ser(o[k], `${path}.${k}`)}`).join(',')}}`;
    }
    default:
      throw new TypeError(`JCS: ${typeof v} is not JSON at ${path || '$'}`);
  }
}

/** the RFC 8785 canonical JSON text of a value */
export function canonicalize(value: unknown): string {
  return ser(value, '');
}
