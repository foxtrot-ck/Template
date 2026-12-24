// ProfileView: a worker-profile public projection (schema european-independent-worker v2.5, as served by the
// profile gateway's directory API) turned into a typed, display-ready view model.
//
// SELF-CONTAINED ON PURPOSE: this file imports nothing. It is copied verbatim into other repos, so everything it
// needs (input types, vocabulary labels in en / de / fr, formatting) lives here. Keep it that way.
//
//   toProfileView(projection, { locale, lexicon }) → ProfileView
//   reportUrl(gatewayUrl, profileId, { site, lang }) → the directory's report page for this profile (the Report link)
//
// Rules:
//   - Every section is optional. A missing, emptied or redacted field yields an ABSENT key, never an empty one, so
//     a renderer can write `view.rates && <Rates …/>` and never prints a heading without content.
//     `view.sections` lists the sections that are present, in display order.
//   - Vocabulary values of the schema (gender, hair colour, durations, hard limits …) come back as
//     `{ value, label }` with the label in the requested language (built-in en / de / fr, English otherwise;
//     override through `options.labels`). `prefer_not_to_say` is treated as "not stated": the field is absent.
//   - Service ids are labelled through the lexicon (gateway/lexicon/service-lexicon.json); without one, or for an
//     id it does not know, the id is humanised.
//   - Custom entries (`{ custom }`) are shown only when approved. A projection never carries `review_status` (the
//     gateway drops unapproved entries and strips the key), so an entry without it counts as approved; one that
//     still carries a status other than `approved` (a raw record, a hand-written fixture) is dropped.
//   - Copy: each text is taken from the entry of the requested locale, else from the language of truth.
//   - Projections signed before v2.5: measurements, bra and pubic_hair are withheld (their visibility default became
//     private in v2.5, gateway/README.md "Withheld fields"). The input may be the bare projection or the served
//     envelope (`{ projection, signature_meta, redaction? }`); the envelope's `redaction.withheld_paths` are applied
//     too, and the fact is reported in `view.redacted`.
//   - The module only selects and formats. It never widens what is public: fields that are not in the projection
//     cannot appear, and keys it does not know are ignored.

/* ------------------------------------------------------------------ input ------------------------------------------------------------------ */

export interface ProjectionCustomEntry { custom: string; review_status?: string; canonical_mapping?: string }
export type ProjectionChoice = string | ProjectionCustomEntry;
export interface ProjectionMoney { amount: number; currency: string }

export interface ProjectionCopyEntry {
  locale: string;
  is_language_of_truth?: boolean;
  headline?: string;
  bio?: string;
  about_favourites_text?: string;
  safer_sex_statement?: string;
  favourites?: { topic: string; custom_topic?: string; values: string[] }[];
  availability_note?: string;
  cancellation_policy?: string;
  shared_workspace_note?: string;
  service_notes?: Record<string, string>;
  media_alt?: Record<string, string>;
  provenance?: Record<string, unknown>;
}

export interface ProjectionMediaItem {
  id: string;
  kind: 'photo' | 'video';
  url: string;
  width?: number;
  height?: number;
  alt?: string;
  face_visible?: boolean;
  blurred?: boolean;
  is_cover?: boolean;
  verified?: boolean;
  consent_confirmed_at?: string;
  metadata_stripped?: boolean;
  /** gateway preview only (not in the signed v2.5 media item): a generated (AI) image */
  ai_generated?: boolean;
  /** gateway preview only: the dark-mode twin of a generated image (black background) */
  dark_url?: string;
}

/** the public projection of a v2.5 (or older) record: the record minus everything the audience may not see */
export interface ProfileProjection {
  projection_version?: string;
  audience?: string;
  schema_version?: string;
  profile_id?: string;
  revision?: number;
  language_of_truth?: string;
  identity?: {
    public?: {
      working_name?: string;
      slug?: string;
      gender?: ProjectionChoice;
      pronouns?: ProjectionChoice[];
      public_age?: { mode?: string; displayed_value?: string };
      profile_kinds?: ProjectionChoice[];
      attributes?: {
        height_cm?: number;
        weight_kg?: number;
        measurements?: { bust_cm?: number; waist_cm?: number; hips_cm?: number };
        bra?: { band_eu?: number; cup?: string; enhancement?: string };
        shoe_size_eu?: number;
        hair_color?: string;
        hair_length?: string;
        eye_color?: string;
        body_type?: string;
        tattoos?: string;
        piercings?: string;
        pubic_hair?: string;
        smoker?: string;
      };
      languages?: { language: string; proficiency?: string }[];
      nationality?: string;
      occupation?: string;
    };
  };
  about?: { clothing_styles?: ProjectionChoice[]; favourites?: { topic: string; custom_topic?: string; values: string[] }[] };
  location?: {
    country?: string;
    region?: string;
    city?: string;
    districts?: string[];
    travel?: { available?: boolean; regions?: { country: string; region?: string }[] };
  };
  availability?: { timezone?: string; schedule?: { days: string[]; from: string; to: string }[]; notice_required?: string; note?: string };
  copy?: ProjectionCopyEntry[];
  media?: ProjectionMediaItem[];
  services?: {
    menu?: { service: ProjectionChoice; status: string; direction?: string; touch?: string; extra_price?: ProjectionMoney; notes?: string }[];
  };
  collaborations?: { duo_partners_allowed?: boolean; colleague_profile_ids?: string[]; shared_workspace_note?: string };
  boundaries?: { safer_sex_policy?: { condom_required?: boolean; public_statement?: string }; hard_limits?: ProjectionChoice[] };
  booking?: {
    contact_channels?: { channel: ProjectionChoice; handle?: string }[];
    payment_methods?: ProjectionChoice[];
    screening_methods?: string[];
    client_genders?: string[];
    deposit?: ProjectionMoney;
    cancellation_policy?: string;
  };
  rates?: { basis?: string; currency?: string; rows?: { duration: ProjectionChoice; setting: string; amount?: number; on_request?: boolean; label?: string }[] };
}

/** what the directory API serves: the signed envelope, or (signed before v2.5) a redacted one */
export interface ServedProjection {
  projection: ProfileProjection;
  signature_meta?: unknown;
  redaction?: { reason?: string; signed_schema_version?: string; current_schema_version?: string; withheld_paths?: string[] } | null;
}

/** gateway/lexicon/service-lexicon.json (only the parts read here) */
export interface ServiceLexicon {
  services?: { id: string; icon?: string; labels?: Record<string, string> }[];
  attributes?: Record<string, Record<string, Record<string, string>>>;
}

export interface ProfileViewOptions {
  /** the page language: 'en', 'de', 'fr', also 'de-CH' (labels: en / de / fr built in, English otherwise) */
  locale: string;
  /** service labels + icons, direction / touch labels */
  lexicon?: ServiceLexicon;
  /** vocabulary label overrides: `{ gender: { woman: 'Femme' } }` (groups: VocabularyGroup) */
  labels?: Partial<Record<VocabularyGroup, Record<string, string>>>;
  /** rewrite a media URL (e.g. to a relative or CDN path) */
  mediaUrl?: (url: string) => string;
  /** names / links of colleague profiles this site also shows, by profile id; unknown ids are not listed */
  colleagues?: Record<string, { name: string; href?: string }>;
}

/* ------------------------------------------------------------------ output ------------------------------------------------------------------ */

/** a vocabulary value with its label in the page language; `custom` marks a worker's own (approved) entry */
export interface Labelled { value: string; label: string; custom?: true }
export interface MoneyView { amount: number; currency: string; text: string }
export interface PlaceView { code: string; name: string }

export const PROFILE_SECTIONS = [
  'identity', 'attributes', 'languages', 'about', 'services', 'rates', 'availability', 'location', 'booking', 'boundaries', 'collaborations', 'media',
] as const;
export type ProfileSectionId = (typeof PROFILE_SECTIONS)[number];

export type ProfileAttributeKey =
  | 'height' | 'weight' | 'measurements' | 'bra' | 'shoe_size' | 'hair_color' | 'hair_length' | 'eye_color' | 'body_type' | 'tattoos'
  | 'piercings' | 'pubic_hair' | 'smoker';
/** one physical attribute: `key` names the field (the renderer labels it), `text` is the display value */
export interface ProfileAttribute { key: ProfileAttributeKey; text: string; value: string | number }

export type ServiceStatus = 'included' | 'extra_fee' | 'on_request';
export interface ProfileService {
  /** the lexicon id, or the custom text for a custom entry */
  id: string;
  label: string;
  /** lucide icon name from the lexicon */
  icon?: string;
  custom?: true;
  status: ServiceStatus;
  direction?: Labelled;
  touch?: Labelled;
  extraPrice?: MoneyView;
  note?: string;
}
export interface ProfileRateRow { duration: Labelled; amount?: number; onRequest: boolean; /** "CHF 300" or "On request" */ price: string; /** package name, when the worker named the row */ name?: string }
export interface ProfileMedia {
  id: string;
  kind: 'photo' | 'video';
  url: string;
  width?: number;
  height?: number;
  alt: string;
  cover: boolean;
  blurred: boolean;
  faceVisible: boolean;
  verified: boolean;
  /** the dark-mode twin: shown instead of `url` while the page is dark */
  darkUrl?: string;
  /** set for a generated (AI) image: the visible label, in the view's language ("AI-generated") */
  aiLabel?: string;
  /** the frame edges the person is cut off at (club sites, scripts/club-photo-edges.mjs): her page lets the photo touch them */
  cut?: { top: boolean; right: boolean; bottom: boolean; left: boolean };
}

export interface ProfileView {
  profileId: string;
  schemaVersion: string;
  revision?: number;
  /** the locale asked for */
  locale: string;
  /** the sections present, in display order (a subset of PROFILE_SECTIONS) */
  sections: ProfileSectionId[];
  /** set when values were withheld because the projection was signed before v2.5 */
  redacted?: { signedSchemaVersion: string; withheldPaths: string[] };

  /** who: the identity line and the headline / bio of the page language */
  identity?: {
    name: string;
    slug?: string;
    /** "28" or "25–30" (absent when the age is hidden) */
    age?: string;
    gender?: Labelled;
    pronouns?: Labelled[];
    kinds?: Labelled[];
    nationality?: PlaceView;
    occupation?: string;
    headline?: string;
    /** paragraphs */
    bio?: string[];
    /** locale of the copy entry the headline / bio came from (the language of truth when there is no translation) */
    copyLocale?: string;
  };
  attributes?: ProfileAttribute[];
  languages?: { code: string; name: string; level?: Labelled }[];
  about?: {
    /** paragraphs (copy.about_favourites_text) */
    text?: string[];
    clothingStyles?: Labelled[];
    favourites?: { topic: Labelled; values: string[] }[];
  };
  services?: {
    count: number;
    /** included, extra fee, on request: only the groups that have items */
    groups: { status: Labelled & { value: ServiceStatus }; items: ProfileService[] }[];
  };
  rates?: {
    currency: string;
    basis: 'individual' | 'venue_standard';
    /** one group per setting (incall, outcall …), rows in the worker's order */
    settings: { setting: Labelled; rows: ProfileRateRow[] }[];
  };
  availability?: {
    timezone?: string;
    schedule?: { days: Labelled[]; /** "Mon – Thu" */ daysText: string; from: string; to: string }[];
    notice?: Labelled;
    note?: string;
  };
  location?: {
    country?: PlaceView;
    region?: string;
    city?: string;
    districts?: string[];
    /** "City, Region, Country" from the parts present */
    summary?: string;
    /** present only when the worker travels */
    travel?: { regions?: { country: PlaceView; region?: string; text: string }[] };
  };
  booking?: {
    channels?: { channel: Labelled; handle?: string; /** mailto: / tel: when the handle allows one */ href?: string }[];
    paymentMethods?: Labelled[];
    screening?: Labelled[];
    clientGenders?: Labelled[];
    deposit?: MoneyView;
    cancellationPolicy?: string;
  };
  boundaries?: {
    /** present (true) only when condoms are required */
    condomRequired?: true;
    saferSexStatement?: string;
    hardLimits?: Labelled[];
    /** menu items the worker marked as a hard limit */
    declinedServices?: { id: string; label: string; direction?: Labelled }[];
  };
  collaborations?: {
    /** present (true) only when duo bookings are possible */
    duoAllowed?: true;
    colleagues?: { profileId: string; name: string; href?: string }[];
    workspaceNote?: string;
  };
  media?: { cover?: ProfileMedia; items: ProfileMedia[] };
}

/* ------------------------------------------------------------------ vocabulary ------------------------------------------------------------------ */

export type VocabularyGroup =
  | 'gender' | 'pronouns' | 'profile_kind' | 'hair_color' | 'hair_length' | 'eye_color' | 'body_type' | 'tattoos' | 'piercings' | 'smoker'
  | 'pubic_hair' | 'enhancement' | 'clothing_style' | 'favourite_topic' | 'offer_status' | 'direction' | 'touch' | 'duration' | 'rate_setting'
  | 'proficiency' | 'hard_limit' | 'client_gender' | 'screening_method' | 'contact_channel' | 'payment_method' | 'notice_required' | 'misc';

// [en, de, fr]. FR / DE drafted: TODO(native speaker) review, like lib/i18n/messages.ts.
type Row = readonly [string, string, string];
export const VOCAB: Record<VocabularyGroup, Record<string, Row>> = {
  gender: {
    woman: ['Woman', 'Frau', 'Femme'], man: ['Man', 'Mann', 'Homme'], trans_woman: ['Trans woman', 'Trans Frau', 'Femme trans'],
    trans_man: ['Trans man', 'Trans Mann', 'Homme trans'], non_binary: ['Non-binary', 'Nicht-binär', 'Non binaire'],
    gender_fluid: ['Gender-fluid', 'Genderfluid', 'Genre fluide'], agender: ['Agender', 'Agender', 'Agenre'],
  },
  pronouns: {
    she_her: ['she / her', 'sie / ihr', 'elle'], he_him: ['he / him', 'er / ihm', 'il'], they_them: ['they / them', 'they / them', 'iel'],
    she_they: ['she / they', 'sie / they', 'elle / iel'], he_they: ['he / they', 'er / they', 'il / iel'], ze_zir: ['ze / zir', 'ze / zir', 'ze / zir'],
    any: ['any pronouns', 'alle Pronomen', 'tous les pronoms'], ask_me: ['ask me', 'frag mich', 'demandez-moi'],
  },
  profile_kind: {
    independent_escort: ['Independent escort', 'Unabhängige Escort', 'Escort indépendante'], companion: ['Companion', 'Begleitung', 'Accompagnement'],
    erotic_massage: ['Erotic massage', 'Erotische Massage', 'Massage érotique'], domination: ['Domination', 'Dominanz', 'Domination'],
    webcam: ['Webcam', 'Webcam', 'Webcam'], content_creator: ['Content creator', 'Content Creator', 'Création de contenu'],
    salon_roster: ['Salon', 'Salon', 'Salon'], event_host: ['Event host', 'Event-Begleitung', 'Hôte d’événements'],
  },
  hair_color: {
    black: ['Black', 'Schwarz', 'Noirs'], dark_brown: ['Dark brown', 'Dunkelbraun', 'Châtain foncé'], light_brown: ['Light brown', 'Hellbraun', 'Châtain clair'],
    blonde: ['Blonde', 'Blond', 'Blonds'], red: ['Red', 'Rot', 'Roux'], auburn: ['Auburn', 'Kastanienrot', 'Auburn'], blue: ['Blue', 'Blau', 'Bleus'],
    pink: ['Pink', 'Pink', 'Roses'], purple: ['Purple', 'Violett', 'Violets'], green: ['Green', 'Grün', 'Verts'], grey: ['Grey', 'Grau', 'Gris'],
    white: ['White', 'Weiß', 'Blancs'], dyed: ['Dyed', 'Gefärbt', 'Colorés'], bald: ['Bald', 'Glatze', 'Chauve'],
  },
  hair_length: {
    bald: ['Bald', 'Glatze', 'Chauve'], very_short: ['Very short', 'Sehr kurz', 'Très courts'], short: ['Short', 'Kurz', 'Courts'],
    chin_length: ['Chin length', 'Kinnlang', 'Au menton'], shoulder_length: ['Shoulder length', 'Schulterlang', 'Aux épaules'], long: ['Long', 'Lang', 'Longs'],
    very_long: ['Very long', 'Sehr lang', 'Très longs'], varies: ['Varies', 'Wechselnd', 'Variable'],
  },
  eye_color: {
    brown: ['Brown', 'Braun', 'Marron'], dark_brown: ['Dark brown', 'Dunkelbraun', 'Marron foncé'], blue: ['Blue', 'Blau', 'Bleus'], green: ['Green', 'Grün', 'Verts'],
    grey: ['Grey', 'Grau', 'Gris'], hazel: ['Hazel', 'Haselnuss', 'Noisette'], amber: ['Amber', 'Bernstein', 'Ambre'],
    heterochromia: ['Heterochromia', 'Heterochromie', 'Hétérochromie'],
  },
  body_type: {
    slim: ['Slim', 'Schlank', 'Mince'], athletic: ['Athletic', 'Athletisch', 'Athlétique'], toned: ['Toned', 'Trainiert', 'Tonique'],
    average: ['Average', 'Durchschnittlich', 'Moyenne'], curvy: ['Curvy', 'Kurvig', 'Pulpeuse'], full_figured: ['Full-figured', 'Vollschlank', 'Ronde'],
    muscular: ['Muscular', 'Muskulös', 'Musclée'], petite: ['Petite', 'Zierlich', 'Menue'], plus_size: ['Plus size', 'Plus Size', 'Grande taille'],
  },
  tattoos: { none: ['None', 'Keine', 'Aucun'], few: ['A few', 'Wenige', 'Quelques-uns'], many: ['Many', 'Viele', 'Nombreux'] },
  piercings: {
    none: ['None', 'Keine', 'Aucun'], ears_only: ['Ears only', 'Nur Ohren', 'Oreilles seulement'], few: ['A few', 'Wenige', 'Quelques-uns'],
    many: ['Many', 'Viele', 'Nombreux'], intimate: ['Intimate', 'Intim', 'Intimes'],
  },
  smoker: { no: ['No', 'Nein', 'Non'], occasionally: ['Occasionally', 'Gelegentlich', 'Occasionnellement'], yes: ['Yes', 'Ja', 'Oui'] },
  pubic_hair: {
    shaved: ['Shaved', 'Rasiert', 'Rasé'], smooth: ['Smooth', 'Glatt', 'Lisse'], trimmed: ['Trimmed', 'Getrimmt', 'Taillé'], natural: ['Natural', 'Natürlich', 'Naturel'],
    landing_strip: ['Landing strip', 'Landing Strip', 'Ticket de métro'], varies: ['Varies', 'Wechselnd', 'Variable'],
  },
  enhancement: { natural: ['natural', 'natürlich', 'naturelle'], enhanced: ['enhanced', 'vergrößert', 'augmentée'] },
  clothing_style: {
    casual: ['Casual', 'Leger', 'Décontracté'], elegant: ['Elegant', 'Elegant', 'Élégant'], business: ['Business', 'Business', 'Tailleur'],
    sporty: ['Sporty', 'Sportlich', 'Sportif'], alternative: ['Alternative', 'Alternativ', 'Alternatif'], lingerie: ['Lingerie', 'Dessous', 'Lingerie'],
  },
  favourite_topic: {
    sport: ['Sport', 'Sport', 'Sport'], interests: ['Interests', 'Interessen', 'Centres d’intérêt'], perfume: ['Perfume', 'Parfum', 'Parfum'],
    cuisine: ['Cuisine', 'Küche', 'Cuisine'], music: ['Music', 'Musik', 'Musique'], places: ['Places', 'Orte', 'Lieux'], books: ['Books', 'Bücher', 'Livres'],
    film: ['Film', 'Film', 'Cinéma'], drinks: ['Drinks', 'Getränke', 'Boissons'], custom: ['Other', 'Sonstiges', 'Autre'],
  },
  offer_status: {
    included: ['Included', 'Inklusive', 'Inclus'], extra_fee: ['Extra fee', 'Gegen Aufpreis', 'En supplément'], on_request: ['On request', 'Auf Anfrage', 'Sur demande'],
  },
  // the lexicon's `attributes` win over these (same wording)
  direction: {
    giving: ['Giving (active)', 'Aktiv', 'Actif (donne)'], receiving: ['Receiving (passive)', 'Passiv', 'Passif (reçoit)'], both: ['Both', 'Beides', 'Les deux'],
  },
  touch: { touch: ['Touching allowed', 'Berührbar', 'Contact autorisé'], no_touch: ['No touching', 'Unberührbar', 'Sans contact'] },
  duration: {
    '15m': ['15 min', '15 Min.', '15 min'], '30m': ['30 min', '30 Min.', '30 min'], '40m': ['40 min', '40 Min.', '40 min'], '45m': ['45 min', '45 Min.', '45 min'],
    '50m': ['50 min', '50 Min.', '50 min'], '1h': ['1 hour', '1 Stunde', '1 heure'], '75m': ['75 min', '75 Min.', '75 min'],
    '90m': ['90 min', '90 Min.', '90 min'], '105m': ['105 min', '105 Min.', '105 min'], '2h': ['2 hours', '2 Stunden', '2 heures'], '3h': ['3 hours', '3 Stunden', '3 heures'],
    half_day: ['Half day', 'Halber Tag', 'Demi-journée'], full_day: ['Full day', 'Ganzer Tag', 'Journée'], overnight: ['Overnight', 'Über Nacht', 'Nuit'],
    weekend: ['Weekend', 'Wochenende', 'Week-end'], dinner_date: ['Dinner date', 'Dinner-Date', 'Dîner'], custom: ['Other', 'Sonstiges', 'Autre'],
  },
  rate_setting: {
    incall: ['Incall', 'Bei mir', 'Je reçois'], outcall: ['Outcall', 'Haus- und Hotelbesuch', 'Je me déplace'], virtual: ['Virtual', 'Virtuell', 'Virtuel'],
    event: ['Event', 'Event', 'Événement'], travel: ['Travel', 'Reise', 'Voyage'],
  },
  proficiency: {
    native: ['Native', 'Muttersprache', 'Langue maternelle'], fluent: ['Fluent', 'Fließend', 'Courant'],
    conversational: ['Conversational', 'Konversation', 'Conversation'], basic: ['Basic', 'Grundkenntnisse', 'Notions'],
  },
  hard_limit: {
    no_photos_or_recording_by_client: ['No photos or recording', 'Keine Fotos oder Aufnahmen', 'Ni photos ni enregistrements'],
    no_anonymous_contact: ['No anonymous contact', 'Keine anonymen Anfragen', 'Pas de contact anonyme'],
    no_intoxicated_clients: ['No intoxicated clients', 'Keine alkoholisierten oder berauschten Gäste', 'Pas de clients en état d’ivresse'],
    no_drugs: ['No drugs', 'Keine Drogen', 'Pas de drogues'], no_weapons: ['No weapons', 'Keine Waffen', 'Pas d’armes'],
    no_violence: ['No violence', 'Keine Gewalt', 'Pas de violence'],
    no_unprotected_sex: ['No unprotected sex', 'Kein ungeschützter Sex', 'Pas de rapports non protégés'],
    no_bare_oral: ['No oral without protection', 'Kein Oralverkehr ohne Schutz', 'Pas de sexe oral sans protection'],
    no_kissing: ['No kissing', 'Keine Küsse', 'Pas de baisers'], no_anal: ['No anal', 'Kein Analverkehr', 'Pas de rapports anaux'],
    no_group: ['No groups', 'Keine Gruppen', 'Pas de groupes'], no_overnight: ['No overnight stays', 'Keine Übernachtungen', 'Pas de nuits complètes'],
    no_outcall: ['No outcall', 'Keine Haus- und Hotelbesuche', 'Pas de déplacements'], no_incall: ['No incall', 'Kein Empfang', 'Pas de réception'],
    shower_required_before: ['Shower required beforehand', 'Duschen vorher erforderlich', 'Douche obligatoire avant'],
    no_same_day_booking: ['No same-day bookings', 'Keine Buchungen am selben Tag', 'Pas de réservation le jour même'],
    id_verification_mandatory: ['ID verification required', 'Identitätsprüfung erforderlich', 'Vérification d’identité obligatoire'],
  },
  client_gender: {
    men: ['Men', 'Männer', 'Hommes'], women: ['Women', 'Frauen', 'Femmes'], trans_women: ['Trans women', 'Trans Frauen', 'Femmes trans'],
    trans_men: ['Trans men', 'Trans Männer', 'Hommes trans'], trans_man: ['Trans men', 'Trans Männer', 'Hommes trans'],
    non_binary: ['Non-binary people', 'Nicht-binäre Personen', 'Personnes non binaires'], couples: ['Couples', 'Paare', 'Couples'],
    groups: ['Groups', 'Gruppen', 'Groupes'],
  },
  screening_method: {
    video_call: ['Video call', 'Videoanruf', 'Appel vidéo'], deposit_required: ['Deposit', 'Anzahlung', 'Acompte'],
    verified_reference: ['Verified reference', 'Geprüfte Referenz', 'Référence vérifiée'], work_email: ['Work email', 'Geschäftliche E-Mail', 'E-mail professionnel'],
    government_id_sighted: ['ID shown', 'Ausweis vorgezeigt', 'Pièce d’identité présentée'],
    platform_messenger_only: ['Platform messenger only', 'Nur über den Plattform-Messenger', 'Messagerie de la plateforme uniquement'],
  },
  contact_channel: {
    phone: ['Phone', 'Telefon', 'Téléphone'], whatsapp: ['WhatsApp', 'WhatsApp', 'WhatsApp'], telegram: ['Telegram', 'Telegram', 'Telegram'],
    signal: ['Signal', 'Signal', 'Signal'], threema: ['Threema', 'Threema', 'Threema'], matrix: ['Matrix', 'Matrix', 'Matrix'], sms: ['SMS', 'SMS', 'SMS'],
    email: ['Email', 'E-Mail', 'E-mail'], website_form: ['Website form', 'Formular auf der Website', 'Formulaire du site'],
    platform_messenger: ['Platform messenger', 'Plattform-Messenger', 'Messagerie de la plateforme'],
  },
  payment_method: {
    cash: ['Cash', 'Bar', 'Espèces'], crypto: ['Crypto', 'Krypto', 'Crypto'], twint: ['TWINT', 'TWINT', 'TWINT'],
    instant_bank_transfer: ['Instant bank transfer', 'Sofortüberweisung', 'Virement instantané'], card_reader: ['Card', 'Karte', 'Carte'],
    revolut: ['Revolut', 'Revolut', 'Revolut'], paypal_friends: ['PayPal', 'PayPal', 'PayPal'],
  },
  notice_required: {
    none: ['No notice needed', 'Keine Vorlaufzeit', 'Sans préavis'], '30m': ['30 min', '30 Min.', '30 min'], '1h': ['1 hour', '1 Stunde', '1 heure'],
    '2h': ['2 hours', '2 Stunden', '2 heures'], '3h': ['3 hours', '3 Stunden', '3 heures'], '6h': ['6 hours', '6 Stunden', '6 heures'],
    same_day: ['Same day', 'Am selben Tag', 'Le jour même'], '24h': ['24 hours', '24 Stunden', '24 heures'], '48h': ['48 hours', '48 Stunden', '48 heures'],
    '1w': ['1 week', '1 Woche', '1 semaine'], on_request: ['On request', 'Auf Anfrage', 'Sur demande'],
  },
  misc: { on_request: ['On request', 'Auf Anfrage', 'Sur demande'] },
};

const NOT_STATED = 'prefer_not_to_say';
/** paths withheld from every projection signed before v2.5 (their visibility default became private) */
export const PRE_2_5_WITHHELD = ['/identity/public/attributes/bra', '/identity/public/attributes/measurements', '/identity/public/attributes/pubic_hair'] as const;
const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const STATUSES: ServiceStatus[] = ['included', 'extra_fee', 'on_request'];

/* ------------------------------------------------------------------ helpers ------------------------------------------------------------------ */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const list = <T = unknown>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
/** undefined when empty, so a section never exists without content */
const some = <T>(a: T[]): T[] | undefined => (a.length ? a : undefined);
const defined = <T>(v: T | undefined | null): v is T => v !== undefined && v !== null;

/** an object with its undefined keys removed; undefined when nothing is left */
function compact<T extends object>(o: T): T | undefined {
  const out = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  return Object.keys(out).length ? (out as T) : undefined;
}

export const humanize = (v: string) => v.replace(/[_-]+/g, ' ').replace(/^./, c => c.toUpperCase());
const paragraphs = (text: string | undefined): string[] | undefined =>
  text ? some(text.replace(/\r\n?/g, '\n').split(/\n{2,}/).map(p => p.trim()).filter(Boolean)) : undefined;
const langOf = (locale: string) => locale.toLowerCase().split(/[-_]/)[0] ?? 'en';
const column = (locale: string) => ({ en: 0, de: 1, fr: 2 } as Record<string, number>)[langOf(locale)] ?? 0;
/** the label every generated (AI) image carries wherever it is shown (en, de, fr) */
export const AI_GENERATED_LABEL = ['AI-generated', 'KI-generiert', 'Générée par IA'] as const;
const capital = (s: string, locale: string) => (s ? s.charAt(0).toLocaleUpperCase(locale) + s.slice(1) : s);

function versionBefore(version: string | undefined, major: number, minor: number): boolean {
  const m = /^(\d+)\.(\d+)/.exec(version ?? '');
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a < major || (a === major && b < minor);
}

/** delete a visibility pointer (`/a/b`, `*` = every array item) from a tree, dropping objects it empties */
function removePointer(node: unknown, parts: string[]): void {
  if (!node || typeof node !== 'object' || !parts.length) return;
  const [head, ...rest] = parts as [string, ...string[]];
  if (head === '*') {
    if (Array.isArray(node)) node.forEach(x => removePointer(x, rest));
    return;
  }
  const o = node as Obj;
  if (!rest.length) {
    delete o[head];
    return;
  }
  removePointer(o[head], rest);
  if (isObj(o[head]) && !Object.keys(o[head] as Obj).length) delete o[head];
}

function displayName(type: 'language' | 'region', code: string, locale: string): string {
  try {
    const name = new Intl.DisplayNames([locale], { type }).of(type === 'region' ? code.toUpperCase() : code);
    if (name && name !== code) return capital(name, locale);
  } catch { /* unknown code or no Intl data: fall through */ }
  return code.toUpperCase();
}

function money(m: unknown, locale: string): MoneyView | undefined {
  if (!isObj(m)) return undefined;
  const amount = num(m.amount);
  const currency = str(m.currency);
  if (amount === undefined || !currency) return undefined;
  return { amount, currency, text: formatMoney(amount, currency, locale) };
}

export function formatMoney(amount: number, currency: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })
      .format(amount).replace(/[  ]/g, ' ');
  } catch {
    return `${currency} ${amount}`;
  }
}

function weekdayName(day: string, locale: string): string {
  const i = WEEKDAYS.indexOf(day as (typeof WEEKDAYS)[number]);
  if (i < 0) return humanize(day);
  try {
    // 2024-01-01 was a Monday
    return capital(new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + i))).replace(/\.$/, ''), locale);
  } catch {
    return humanize(day);
  }
}

/** "Mon – Thu" for a run of three or more consecutive days, else "Fri, Sat" */
function daysText(days: string[], locale: string): string {
  const idx = days.map(d => WEEKDAYS.indexOf(d as (typeof WEEKDAYS)[number]));
  const run = days.length >= 3 && idx.every((n, i) => n >= 0 && (i === 0 || n === idx[i - 1]! + 1));
  const names = days.map(d => weekdayName(d, locale));
  return run ? `${names[0]} – ${names[names.length - 1]}` : names.join(', ');
}

/* ------------------------------------------------------------------ the view ------------------------------------------------------------------ */

/** the bare projection of an input that may be a served envelope, plus the redaction it carries */
function unwrap(input: ProfileProjection | ServedProjection): { projection: ProfileProjection; withheld: string[]; signedVersion?: string } {
  const raw: unknown = input;
  const env = isObj(raw) && isObj(raw.projection) && ('signature_meta' in raw || 'redaction' in raw) ? (raw as unknown as ServedProjection) : null;
  const projection = (env ? env.projection : input) as ProfileProjection;
  const withheld = new Set<string>(list<string>(env?.redaction?.withheld_paths).filter(p => typeof p === 'string' && p.startsWith('/')));
  if (versionBefore(projection?.schema_version, 2, 5)) for (const p of PRE_2_5_WITHHELD) withheld.add(p);
  return { projection, withheld: [...withheld].sort(), signedVersion: env?.redaction?.signed_schema_version ?? projection?.schema_version };
}

export function toProfileView(input: ProfileProjection | ServedProjection, options: ProfileViewOptions): ProfileView {
  const { locale } = options;
  const { projection: source, withheld, signedVersion } = unwrap(input);
  // never mutate the caller's (signed) document
  const p: ProfileProjection = withheld.length ? (JSON.parse(JSON.stringify(source ?? {})) as ProfileProjection) : (source ?? {});
  for (const pointer of withheld) removePointer(p, pointer.split('/').slice(1));

  const col = column(locale);
  const vocab = (group: VocabularyGroup, value: string): string =>
    options.labels?.[group]?.[value] ?? VOCAB[group][value]?.[col] ?? humanize(value);
  /** a schema enum value → Labelled (absent for "prefer not to say" and non-strings) */
  const term = (group: VocabularyGroup, v: unknown): Labelled | undefined => {
    const value = str(v);
    return value && value !== NOT_STATED ? { value, label: vocab(group, value) } : undefined;
  };
  /** an enum value or an approved custom entry */
  const choice = (group: VocabularyGroup, v: unknown): Labelled | undefined => {
    if (!isObj(v)) return term(group, v);
    const custom = str(v.custom);
    if (!custom || (v.review_status !== undefined && v.review_status !== 'approved')) return undefined;
    return { value: custom, label: custom, custom: true };
  };
  const choices = (group: VocabularyGroup, v: unknown) => some(list(v).map(x => choice(group, x)).filter(defined));
  const terms = (group: VocabularyGroup, v: unknown) => some(list(v).map(x => term(group, x)).filter(defined));
  const place = (code: unknown): PlaceView | undefined => {
    const c = str(code);
    return c ? { code: c.toUpperCase(), name: displayName('region', c, locale) } : undefined;
  };

  // ---- lexicon ----
  const lexServices = new Map(list<NonNullable<ServiceLexicon['services']>[number]>(options.lexicon?.services).map(s => [s.id, s]));
  const serviceLabel = (id: string) => {
    const l = lexServices.get(id)?.labels;
    return l?.[locale] ?? l?.[langOf(locale)] ?? l?.en ?? humanize(id);
  };
  const lexAttr = (attr: 'direction' | 'touch', v: unknown): Labelled | undefined => {
    const value = str(v);
    if (!value) return undefined;
    const l = options.lexicon?.attributes?.[attr]?.[value];
    return { value, label: options.labels?.[attr]?.[value] ?? l?.[locale] ?? l?.[langOf(locale)] ?? VOCAB[attr][value]?.[col] ?? l?.en ?? humanize(value) };
  };

  // ---- copy: the page language, else the language of truth ----
  const copies = list<ProjectionCopyEntry>(p.copy).filter(isObj) as ProjectionCopyEntry[];
  const local = copies.find(c => c.locale === locale) ?? copies.find(c => typeof c.locale === 'string' && langOf(c.locale) === langOf(locale));
  const truth = copies.find(c => c.is_language_of_truth) ?? copies.find(c => c.locale === p.language_of_truth) ?? copies[0];
  const text = (field: 'headline' | 'bio' | 'about_favourites_text' | 'safer_sex_statement' | 'availability_note' | 'cancellation_policy' | 'shared_workspace_note') =>
    str(local?.[field]) ?? str(truth?.[field]);
  const keyed = (field: 'service_notes' | 'media_alt', key: string) =>
    str((isObj(local?.[field]) ? local![field]! : {})[key]) ?? str((isObj(truth?.[field]) ? truth![field]! : {})[key]);

  // ---- identity ----
  const pub = isObj(p.identity?.public) ? p.identity!.public! : {};
  const name = str(pub.working_name);
  const ageMode = str(pub.public_age?.mode);
  const headline = text('headline');
  const bio = paragraphs(text('bio'));
  // the entry the bio comes from (each text falls back on its own), or the headline's when there is no bio
  const field = bio ? 'bio' : 'headline';
  const copyFrom = [local, truth].find(c => str(c?.[field]));
  const identity: ProfileView['identity'] = name
    ? compact({
        name,
        slug: str(pub.slug),
        age: ageMode && ageMode !== 'hidden' ? str(pub.public_age?.displayed_value)?.replace(/\s*-\s*/, '–') : undefined,
        gender: choice('gender', pub.gender),
        pronouns: choices('pronouns', pub.pronouns),
        kinds: choices('profile_kind', pub.profile_kinds),
        nationality: place(pub.nationality),
        occupation: str(pub.occupation),
        headline,
        bio,
        copyLocale: copyFrom?.locale,
      })
    : undefined;

  // ---- attributes ----
  const a = isObj(pub.attributes) ? pub.attributes : {};
  const attr = (key: ProfileAttributeKey, value: string | number | undefined, textOf: (v: string | number) => string | undefined): ProfileAttribute | undefined => {
    if (value === undefined) return undefined;
    const t = textOf(value);
    return t ? { key, text: t, value } : undefined;
  };
  const enumAttr = (key: ProfileAttributeKey, group: VocabularyGroup, v: unknown) => {
    const t = term(group, v);
    return t ? ({ key, text: t.label, value: t.value } satisfies ProfileAttribute) : undefined;
  };
  const m = isObj(a.measurements) ? a.measurements : {};
  const mm = [num(m.bust_cm), num(m.waist_cm), num(m.hips_cm)];
  const bra = isObj(a.bra) ? a.bra : {};
  const cup = str(bra.cup) !== NOT_STATED ? str(bra.cup) : undefined;
  const braSize = [num(bra.band_eu), cup].filter(defined).join('');
  const enhancement = term('enhancement', bra.enhancement)?.label;
  const braText = [braSize, enhancement].filter(Boolean).join(', ');
  const attributes = some([
    attr('height', num(a.height_cm), v => `${v} cm`),
    attr('weight', num(a.weight_kg), v => `${v} kg`),
    mm.every(defined) ? attr('measurements', mm.join('-'), () => `${mm.join(' – ')} cm`) : undefined,
    braText ? attr('bra', braSize || String(bra.enhancement), () => braText) : undefined,
    attr('shoe_size', num(a.shoe_size_eu), v => `EU ${v}`),
    enumAttr('hair_color', 'hair_color', a.hair_color),
    enumAttr('hair_length', 'hair_length', a.hair_length),
    enumAttr('eye_color', 'eye_color', a.eye_color),
    enumAttr('body_type', 'body_type', a.body_type),
    enumAttr('tattoos', 'tattoos', a.tattoos),
    enumAttr('piercings', 'piercings', a.piercings),
    enumAttr('pubic_hair', 'pubic_hair', a.pubic_hair),
    enumAttr('smoker', 'smoker', a.smoker),
  ].filter(defined));

  // ---- languages ----
  const languages = some(list(pub.languages).map(l => {
    const code = isObj(l) ? str(l.language) : undefined;
    return code ? compact({ code, name: displayName('language', code, locale), level: term('proficiency', (l as Obj).proficiency) })! : undefined;
  }).filter(defined));

  // ---- about ----
  const favouriteSource = some(list(local?.favourites)) ?? some(list(p.about?.favourites)) ?? list(truth?.favourites);
  const favourites = some(favouriteSource.map(f => {
    if (!isObj(f)) return undefined;
    const values = list(f.values).map(str).filter(defined);
    const topicId = str(f.topic);
    if (!values.length || !topicId) return undefined;
    const customTopic = topicId === 'custom' ? str(f.custom_topic) : undefined;
    const topic: Labelled = customTopic ? { value: customTopic, label: customTopic, custom: true } : { value: topicId, label: vocab('favourite_topic', topicId) };
    return { topic, values };
  }).filter(defined));
  const about = compact({
    text: paragraphs(text('about_favourites_text')),
    clothingStyles: choices('clothing_style', p.about?.clothing_styles),
    favourites,
  });

  // ---- services (+ the menu's hard limits, shown with the boundaries) ----
  const menu = list(p.services?.menu).filter(isObj);
  const declined: NonNullable<NonNullable<ProfileView['boundaries']>['declinedServices']> = [];
  const offered: ProfileService[] = [];
  for (const item of menu) {
    const custom = isObj(item.service);
    const c = custom ? choice('misc', item.service) : undefined;
    const id = custom ? c?.value : str(item.service);
    if (!id) continue; // an unapproved custom entry, or nothing
    const label = custom ? c!.label : serviceLabel(id);
    const status = str(item.status);
    const direction = lexAttr('direction', item.direction);
    if (status === 'hard_limit') {
      declined.push(compact({ id, label, direction })!);
      continue;
    }
    if (!STATUSES.includes(status as ServiceStatus)) continue; // not_offered and anything unknown
    offered.push(compact({
      id,
      label,
      icon: custom ? undefined : str(lexServices.get(id)?.icon),
      custom: custom ? (true as const) : undefined,
      status: status as ServiceStatus,
      direction,
      touch: lexAttr('touch', item.touch),
      extraPrice: status === 'extra_fee' ? money(item.extra_price, locale) : undefined,
      note: keyed('service_notes', id) ?? str(item.notes),
    })!);
  }
  const services: ProfileView['services'] = offered.length
    ? {
        count: offered.length,
        groups: STATUSES.map(s => ({ status: { value: s, label: vocab('offer_status', s) }, items: offered.filter(o => o.status === s) })).filter(g => g.items.length),
      }
    : undefined;

  // ---- rates ----
  const currency = str(p.rates?.currency);
  const settings: NonNullable<ProfileView['rates']>['settings'] = [];
  for (const row of list(p.rates?.rows).filter(isObj)) {
    const duration = choice('duration', row.duration);
    const setting = term('rate_setting', row.setting);
    const amount = num(row.amount);
    const onRequest = row.on_request === true;
    if (!duration || !setting || (!onRequest && (amount === undefined || !currency))) continue;
    const name = str(row.label);
    const rate: ProfileRateRow = onRequest
      ? { duration, onRequest, price: vocab('misc', 'on_request'), ...(name ? { name } : {}) }
      : { duration, amount, onRequest, price: formatMoney(amount!, currency!, locale), ...(name ? { name } : {}) };
    const group = settings.find(s => s.setting.value === setting.value);
    if (group) group.rows.push(rate); else settings.push({ setting, rows: [rate] });
  }
  const rates: ProfileView['rates'] = settings.length
    ? { currency: currency ?? '', basis: p.rates?.basis === 'venue_standard' ? 'venue_standard' : 'individual', settings }
    : undefined;

  // ---- availability ----
  const schedule = some(list(p.availability?.schedule).map(s => {
    if (!isObj(s)) return undefined;
    const days = list(s.days).map(str).filter(defined);
    const from = str(s.from);
    const to = str(s.to);
    if (!days.length || !from || !to) return undefined;
    return { days: days.map(d => ({ value: d, label: weekdayName(d, locale) })), daysText: daysText(days, locale), from, to };
  }).filter(defined));
  const notice = term('notice_required', p.availability?.notice_required);
  const availabilityNote = str(local?.availability_note) ?? str(p.availability?.note) ?? str(truth?.availability_note);
  const availability = schedule || notice || availabilityNote
    ? compact({ timezone: schedule ? str(p.availability?.timezone) : undefined, schedule, notice, note: availabilityNote })
    : undefined;

  // ---- location ----
  const country = place(p.location?.country);
  const region = str(p.location?.region);
  const city = str(p.location?.city);
  const travels = p.location?.travel?.available === true;
  const travelRegions = travels
    ? some(list(p.location?.travel?.regions).map(r => {
        const c = isObj(r) ? place(r.country) : undefined;
        if (!c) return undefined;
        const reg = str((r as Obj).region);
        return compact({ country: c, region: reg, text: [reg, c.name].filter(Boolean).join(', ') })!;
      }).filter(defined))
    : undefined;
  const location = compact({
    country,
    region,
    city,
    districts: some(list(p.location?.districts).map(str).filter(defined)),
    summary: [city, region, country?.name].filter(Boolean).join(', ') || undefined,
    travel: travels ? (compact({ regions: travelRegions }) ?? {}) : undefined,
  });

  // ---- booking ----
  const channels = some(list(p.booking?.contact_channels).map(ch => {
    const channel = isObj(ch) ? choice('contact_channel', ch.channel) : undefined;
    if (!channel) return undefined;
    const handle = str((ch as Obj).handle);
    const href = !handle || channel.custom ? undefined
      : channel.value === 'email' && /^[^\s@]+@[^\s@]+$/.test(handle) ? `mailto:${handle}`
      : (channel.value === 'phone' || channel.value === 'sms') && /^\+?[\d\s().-]{5,}$/.test(handle) ? `tel:${handle.replace(/[^\d+]/g, '')}`
      : undefined;
    return compact({ channel, handle, href })!;
  }).filter(defined));
  const booking = compact({
    channels,
    paymentMethods: choices('payment_method', p.booking?.payment_methods),
    screening: terms('screening_method', p.booking?.screening_methods),
    clientGenders: terms('client_gender', p.booking?.client_genders),
    deposit: money(p.booking?.deposit, locale),
    cancellationPolicy: str(local?.cancellation_policy) ?? str(p.booking?.cancellation_policy) ?? str(truth?.cancellation_policy),
  });

  // ---- boundaries ----
  const boundaries = compact({
    condomRequired: p.boundaries?.safer_sex_policy?.condom_required === true ? (true as const) : undefined,
    saferSexStatement: str(local?.safer_sex_statement) ?? str(p.boundaries?.safer_sex_policy?.public_statement) ?? str(truth?.safer_sex_statement),
    hardLimits: choices('hard_limit', p.boundaries?.hard_limits),
    declinedServices: some(declined),
  });

  // ---- collaborations ----
  const colleagues = some(list(p.collaborations?.colleague_profile_ids).map(id => {
    const known = typeof id === 'string' ? options.colleagues?.[id] : undefined;
    return known?.name ? compact({ profileId: id as string, name: known.name, href: str(known.href) })! : undefined;
  }).filter(defined));
  const collaborations = compact({
    duoAllowed: p.collaborations?.duo_partners_allowed === true ? (true as const) : undefined,
    colleagues,
    workspaceNote: str(local?.shared_workspace_note) ?? str(p.collaborations?.shared_workspace_note) ?? str(truth?.shared_workspace_note),
  });

  // ---- media ----
  const items = list(p.media).map(item => {
    if (!isObj(item)) return undefined;
    const id = str(item.id);
    const url = str(item.url);
    if (!id || !url) return undefined;
    return compact({
      id,
      kind: item.kind === 'video' ? ('video' as const) : ('photo' as const),
      url: options.mediaUrl ? options.mediaUrl(url) : url,
      width: num(item.width),
      height: num(item.height),
      alt: keyed('media_alt', id) ?? str(item.alt) ?? '',
      cover: item.is_cover === true,
      blurred: item.blurred === true,
      faceVisible: item.face_visible === true,
      verified: item.verified === true,
      darkUrl: str(item.dark_url) ? (options.mediaUrl ? options.mediaUrl(str(item.dark_url)!) : str(item.dark_url)) : undefined,
      aiLabel: item.ai_generated === true ? AI_GENERATED_LABEL[col] : undefined,
    })! as ProfileMedia;
  }).filter(defined);
  const media: ProfileView['media'] = items.length ? compact({ cover: items.find(i => i.cover) ?? items.find(i => i.kind === 'photo'), items })! : undefined;

  const all = { identity, attributes, languages, about, services, rates, availability, location, booking, boundaries, collaborations, media };
  return compact({
    profileId: str(p.profile_id) ?? '',
    schemaVersion: str(p.schema_version) ?? '',
    revision: num(p.revision),
    locale,
    sections: PROFILE_SECTIONS.filter(s => all[s] !== undefined),
    redacted: withheld.length ? { signedSchemaVersion: signedVersion ?? '', withheldPaths: withheld } : undefined,
    ...all,
  })! as ProfileView;
}

/* ------------------------------------------------------------------ report link ------------------------------------------------------------------ */

/**
 * The "Report" link every profile page shows (brief 10): the directory's public report page for this profile, where
 * anyone can tell the platform team that something is wrong, without an account. A club site renders it at the foot
 * of each profile page:
 *
 *   <a href={reportUrl(process.env.GATEWAY_URL!, view.profileId, { site: DIRECTORY_ID, lang: locale })} rel="nofollow">Report</a>
 *
 *   gatewayUrl   the gateway's origin (the club site's GATEWAY_URL: the directory deployment that hosts /report)
 *   profileId    view.profileId
 *   site         the club site's own directory id (GATEWAY_DIRECTORY_ID): the report says where it came from
 *   lang         en | fr | de (anything else: the reader's browser decides)
 *
 * The link carries only these ids, never anything about the visitor. Open it in the same tab or a new one; the page
 * is never indexed.
 */
export function reportUrl(gatewayUrl: string, profileId: string, options: { site?: string; lang?: string } = {}): string {
  const q = new URLSearchParams({ profile: profileId });
  if (options.site) q.set('site', options.site);
  if (options.lang && ['en', 'fr', 'de'].includes(options.lang)) q.set('lang', options.lang);
  return `${gatewayUrl.replace(/\/+$/, '')}/report?${q.toString()}`;
}
