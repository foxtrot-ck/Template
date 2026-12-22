// The profile schema as a site reads it: the visibility defaults (generated from the gateway's schema, see
// scripts/generate-schema.mjs) and the version check for projections signed before v2.5.
export { SCHEMA_VERSION, SCHEMA_VISIBILITY } from './schema-visibility.generated.ts';

/** true for a projection signed before schema v2.5: the gateway serves those redacted, without the signature */
export function isBeforeCurrentSchema(version: string | undefined): boolean {
  const match = /^(\d+)\.(\d+)/.exec(version ?? '');
  if (!match) return false;
  const [major, minor] = [Number(match[1]), Number(match[2])];
  return major < 2 || (major === 2 && minor < 5);
}
