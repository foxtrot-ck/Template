// What the directory holds about one profile.
import type { ProfileProjection } from './profile-view.ts';
import type { SignatureMeta } from './signing.ts';

/** a redacted envelope (signed before v2.5): the worker's signature is withheld, see the gateway README */
export interface ProjectionRedaction {
  reason?: string;
  signed_schema_version?: string;
  current_schema_version?: string;
  withheld_paths?: string[];
  signature?: string;
  signed_by?: { public_key?: string; fingerprint?: string; signed_at?: string; purpose?: string };
}

/** what GET /api/v1/profiles[/{id}] serves for one profile */
export interface ServedEnvelope {
  projection: ProfileProjection;
  signature_meta: SignatureMeta | null;
  redaction?: ProjectionRedaction | null;
}

/** a directory the gateway names as showing a profile (GET /api/v1/profiles/{id}/directories) */
export interface ShownAtDirectory {
  id: string;
  name: string;
  origin: string | null;
}

/** one profile granted to this directory, checked and ready to show */
export interface DirectoryProfile {
  profileId: string;
  slug: string;
  /** what signed-in humans see: the projection the worker signed for directories */
  directory: ProfileProjection;
  /** what anonymous visitors see */
  public: ProfileProjection;
  /** when the worker signed the revision shown (ISO 8601) */
  signedAt: string;
  /** key fingerprint of the signature (gateway mode) */
  fingerprint?: string;
  /** served redacted by the gateway (signed before v2.5): the signature could not be checked */
  signatureWithheld?: boolean;
  /** gateway mode: where the gateway says the profile is shown (content mode: undefined, data/clubs.json decides) */
  shownAt?: ShownAtDirectory[];
}
