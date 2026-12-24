// ClubView: a club-record projection (schema european-venue v1, schemas/club/, as served by the gateway or computed
// by club-tools.mjs `project()`) turned into a typed, display-ready view model for the club's own site and the
// directory.
//
// SELF-CONTAINED ON PURPOSE: this file imports nothing. It is copied verbatim into other repos (and later into
// @fckco/kit), so everything it needs (input types, vocabulary labels in en / de / fr, formatting, the opening-hours
// clock) lives here. Keep it that way.
//
//   toClubView(projection, { locale, labels?, mediaUrl?, now? }) → ClubView
//   openStatus(view.hours, now, locale?)                         → OpenStatus ("open now", next opening)
//
// Rules (the same as profile-view.ts):
//   - Every section is optional. Missing, emptied or withheld data yields an ABSENT key, never an empty one, so a
//     renderer writes `view.prices && <Prices …/>`. `view.sections` lists the sections present, in display order.
//   - Vocabulary values come back as `{ value, label }`, labelled in the page language (en / de / fr built in,
//     English otherwise; override through `options.labels`).
//   - Custom entries (`{ custom }`) are shown only when approved; one still carrying another review_status is dropped.
//   - Copy: each text comes from the entry of the page locale, else from the language-of-truth entry. Long texts
//     (about, philosophy, manifesto, house rules, for workers) are parsed as markdown-lite into blocks.
//   - The module only selects and formats. It never widens what is public: fields that are not in the projection
//     cannot appear, private legal fields are not even typed, and keys it does not know are ignored.

/* ------------------------------------------------------------------ input ------------------------------------------------------------------ */

export interface ClubCustomEntry { custom: string; review_status?: string; canonical_mapping?: string }
export type ClubChoice = string | ClubCustomEntry;
export interface ClubMoney { amount: number; currency: string }
export interface ClubSpan { from: string; to: string }
export interface ClubJurisdiction { country: string; region?: string }

export interface ClubCopyEntry {
  locale: string;
  is_language_of_truth?: boolean;
  tagline?: string;
  about?: string;
  philosophy?: string;
  manifesto?: string;
  address_note?: string;
  access_note?: string;
  hours_note?: string;
  exception_labels?: Record<string, string>;
  prices_note?: string;
  price_notes?: Record<string, string>;
  house_rules_text?: string;
  safer_sex_statement?: string;
  for_workers_text?: string;
  application_note?: string;
  registration_notes?: Record<string, string>;
  media_alt?: Record<string, string>;
  provenance?: Record<string, unknown>;
}

export interface ClubMediaItem {
  id: string;
  kind: 'photo' | 'video';
  role: string;
  url: string;
  width?: number;
  height?: number;
  is_cover?: boolean;
  people_visible?: boolean;
  verified?: boolean;
}

/** the projection of a v1 club record for one audience (public or directory) */
export interface ClubProjection {
  projection_version?: string;
  audience?: string;
  schema_version?: string;
  club_id?: string;
  revision?: number;
  language_of_truth?: string;
  identity?: {
    trading_name?: string;
    legal_name?: string;
    slug?: string;
    kinds?: ClubChoice[];
    founded?: number;
    languages?: string[];
    logo_media_id?: string;
    wordmark_media_id?: string;
  };
  copy?: ClubCopyEntry[];
  location?: {
    country?: string;
    region?: string;
    city?: string;
    district?: string;
    postal_code?: string;
    street_address?: string;
    geo?: { lat: number; lon: number; precision?: string };
    access?: {
      parking?: string;
      public_transport?: { mode: string; stop: string; walk_minutes?: number }[];
      discreet_entrance?: boolean;
      step_free?: string;
    };
    service_areas?: { country: string; region?: string; city?: string; radius_km?: number }[];
  };
  hours?: {
    timezone?: string;
    mode?: string;
    weekly?: { days: string[]; from: string; to: string }[];
    exceptions?: { key: string; date: string; date_to?: string; kind: string; spans?: ClubSpan[] }[];
  };
  prices?: {
    currency?: string;
    pricing_model?: string;
    guest_fees?: { key: string; kind: ClubChoice; amount?: ClubMoney; on_request?: boolean; days?: string[]; from?: string }[];
    rate_card?: { paid_to?: string; rows?: { key: string; duration: ClubChoice; setting: string; amount?: number; on_request?: boolean }[] };
    included?: ClubChoice[];
    extras?: { key: string; kind: ClubChoice; amount?: ClubMoney; on_request?: boolean }[];
    payment_methods?: ClubChoice[];
  };
  facilities?: { rooms?: number; items?: ClubChoice[]; accessibility?: string[] };
  house_rules?: {
    minimum_guest_age?: number;
    rules?: ClubChoice[];
    dress_code?: string;
    safer_sex?: { condoms_mandatory?: boolean; condoms_provided?: boolean };
  };
  for_workers?: {
    accepting_applications?: boolean;
    accepts_show_me_requests?: boolean;
    minimum_age?: number;
    fees?: { key: string; model: string; amount?: ClubMoney; percent?: number; per?: string; on_request?: boolean }[];
    terms?: string[];
    safety?: string[];
    amenities?: string[];
    accommodation?: { available?: boolean; price?: ClubMoney };
    registration?: { key: string; requirement: ClubChoice; jurisdiction: ClubJurisdiction; venue_helps?: boolean }[];
    application?: { channel?: ClubChoice; handle?: string; via_gateway?: boolean };
  };
  contact?: {
    channels?: { channel: ClubChoice; handle?: string; purpose?: string }[];
    website?: string;
    socials?: { network: ClubChoice; handle: string; url?: string }[];
    press?: { name?: string; email?: string; phone?: string };
    booking?: { reservation?: string };
  };
  media?: ClubMediaItem[];
  legal?: {
    jurisdiction?: ClubJurisdiction;
    imprint?: {
      legal_name?: string;
      legal_form?: string;
      address?: string;
      email?: string;
      phone?: string;
      register?: string;
      vat_id?: string;
      responsible_for_content?: string;
    };
    verified_by_gateway?: { method?: string; scope?: string[]; verified_at?: string };
  };
  directory?: { directories?: { directory_id: string; sites?: string[] }[] };
}

/** what the gateway serves: the club-signed envelope */
export interface ServedClubProjection { projection: ClubProjection; signature_meta?: unknown }

export interface ClubViewOptions {
  /** the page language: 'en', 'de', 'fr', also 'de-CH' (labels: en / de / fr built in, English otherwise) */
  locale: string;
  /** vocabulary label overrides: `{ facility: { sauna: 'Sauna finnoise' } }` */
  labels?: Partial<Record<ClubVocabularyGroup, Record<string, string>>>;
  /** rewrite a media URL (e.g. to a relative or CDN path) */
  mediaUrl?: (url: string) => string;
  /** when given, `view.hours.status` is computed for this moment */
  now?: Date;
}

/* ------------------------------------------------------------------ output ------------------------------------------------------------------ */

/** a vocabulary value with its label in the page language; `custom` marks the club's own (approved) entry */
export interface Labelled { value: string; label: string; custom?: true }
export interface MoneyView { amount: number; currency: string; text: string }
export interface PlaceView { code: string; name: string }

/** markdown-lite: inline runs with **strong** / *emphasis* */
export interface Inline { text: string; strong?: true; em?: true }
export type TextBlock =
  | { type: 'heading'; text: string; inline: Inline[] }
  | { type: 'paragraph'; text: string; inline: Inline[] }
  | { type: 'list'; items: { text: string; inline: Inline[] }[] };

export interface ClubMedia {
  id: string;
  kind: 'photo' | 'video';
  role: Labelled;
  url: string;
  width?: number;
  height?: number;
  alt: string;
  cover: boolean;
  peopleVisible: boolean;
  verified: boolean;
}

export interface SpanView { from: string; to: string; /** ends after midnight (or at 24:00) */ overnight: boolean; /** "12:00 – 02:00" */ text: string }
export interface Moment { /** YYYY-MM-DD, local to the venue */ date: string; time: string; weekday: Labelled }
export interface OpenStatus {
  state: 'open' | 'closed' | 'appointment';
  open: boolean;
  /** when open: when this opening ends (merged across midnight) */
  until?: Moment;
  /** when closed: the next opening within the coming week */
  next?: Moment;
  /** the exception covering today, if any */
  exception?: { key: string; label: string; kind: Labelled };
  /** "Open now · until 02:00", "Closed · opens Fri 12:00" … */
  text: string;
}

export interface ClubHoursView {
  timezone: string;
  mode: Labelled;
  /** visits outside the hours (or only) by appointment */
  byAppointment: boolean;
  /** the seven days in order, when there are weekly hours */
  days?: { day: Labelled; spans: SpanView[]; closed: boolean }[];
  /** consecutive days with the same spans: "Mon – Thu  12:00 – 02:00" */
  summary?: { daysText: string; spansText: string; closed: boolean }[];
  exceptions?: { key: string; label: string; kind: Labelled; date: string; dateTo?: string; datesText: string; spans?: SpanView[] }[];
  note?: string;
  /** set when options.now was given */
  status?: OpenStatus;
}

export const CLUB_SECTIONS = ['identity', 'about', 'hours', 'location', 'prices', 'facilities', 'houseRules', 'forWorkers', 'contact', 'media', 'legal'] as const;
export type ClubSectionId = (typeof CLUB_SECTIONS)[number];

export interface PriceItemView { key: string; label: Labelled; amount?: number; onRequest: boolean; /** "CHF 80" or "On request" */ price: string; note?: string }

export interface ClubView {
  clubId: string;
  schemaVersion: string;
  revision?: number;
  audience?: string;
  locale: string;
  sections: ClubSectionId[];

  identity?: {
    name: string;
    legalName?: string;
    slug?: string;
    kinds?: Labelled[];
    founded?: number;
    languages?: { code: string; name: string }[];
    logo?: ClubMedia;
    wordmark?: ClubMedia;
    /** present (true) when the gateway verified the operating entity / permits */
    verified?: true;
    directories?: { directoryId: string; sites: string[] }[];
  };
  about?: {
    tagline?: string;
    about?: TextBlock[];
    philosophy?: TextBlock[];
    manifesto?: TextBlock[];
    /** locale of the copy entry the texts came from */
    copyLocale?: string;
  };
  hours?: ClubHoursView;
  location?: {
    country?: PlaceView;
    region?: string;
    city?: string;
    district?: string;
    postalCode?: string;
    streetAddress?: string;
    /** address lines to print: street, postcode + city, country (or district + city when the street is withheld) */
    lines: string[];
    /** "Placeholder District, Placeholder City" */
    summary: string;
    /** true when the street address is part of this projection */
    exact: boolean;
    addressNote?: string;
    geo?: { lat: number; lon: number; precision?: Labelled; mapUrl: string };
    access?: {
      parking?: Labelled;
      transit?: { mode: Labelled; stop: string; walkMinutes?: number; text: string }[];
      discreetEntrance?: true;
      stepFree?: Labelled;
      note?: string;
    };
    serviceAreas?: { text: string; country: PlaceView; region?: string; city?: string; radiusKm?: number }[];
  };
  prices?: {
    currency?: string;
    pricingModel?: Labelled;
    /** true when each worker sets their own service prices (no venue card): say so, do not invent a range */
    setByEachWorker: boolean;
    guestFees?: (PriceItemView & { days?: string; from?: string })[];
    rateCard?: { paidTo?: Labelled; settings: { setting: Labelled; rows: PriceItemView[] }[] };
    included?: Labelled[];
    extras?: PriceItemView[];
    paymentMethods?: Labelled[];
    note?: string;
  };
  facilities?: { rooms?: number; items?: Labelled[]; accessibility?: Labelled[] };
  houseRules?: {
    minimumGuestAge?: number;
    rules?: Labelled[];
    dressCode?: Labelled;
    condomsMandatory?: true;
    condomsProvided?: true;
    saferSexStatement?: string;
    text?: TextBlock[];
  };
  forWorkers?: {
    acceptingApplications?: boolean;
    acceptsShowMeRequests?: boolean;
    minimumAge?: number;
    fees?: { key: string; model: Labelled; amount?: MoneyView; percent?: number; per?: Labelled; onRequest: boolean; /** "CHF 150 per day", "20 % per booking" */ text: string }[];
    terms?: Labelled[];
    safety?: Labelled[];
    amenities?: Labelled[];
    accommodation?: { available: boolean; price?: MoneyView };
    registration?: { key: string; requirement: Labelled; jurisdiction: { country: PlaceView; region?: string; text: string }; venueHelps: boolean; note?: string }[];
    application?: { channel?: Labelled; handle?: string; href?: string; viaGateway: boolean; note?: string };
    text?: TextBlock[];
  };
  contact?: {
    channels?: { channel: Labelled; handle?: string; href?: string; purpose: Labelled }[];
    website?: string;
    socials?: { network: Labelled; handle: string; url?: string }[];
    press?: { name?: string; email?: string; phone?: string; href?: string };
    reservation?: Labelled;
  };
  media?: { cover?: ClubMedia; items: ClubMedia[] };
  legal?: {
    jurisdiction?: { country: PlaceView; region?: string; text: string };
    imprint?: { name: string; legalForm?: string; address?: string; email?: string; phone?: string; register?: string; vatId?: string; responsible?: string };
    verified?: { method?: Labelled; scope?: Labelled[]; verifiedAt?: string };
  };
}

/* ------------------------------------------------------------------ vocabulary ------------------------------------------------------------------ */

export type ClubVocabularyGroup =
  | 'venue_kind' | 'address_form' | 'geo_precision' | 'parking' | 'transit_mode' | 'step_free' | 'hours_mode' | 'exception_kind' | 'duration'
  | 'rate_setting' | 'pricing_model' | 'paid_to' | 'guest_fee_kind' | 'included_item' | 'extra_kind' | 'payment_method' | 'facility'
  | 'accessibility_feature' | 'house_rule' | 'dress_code' | 'worker_fee_model' | 'fee_period' | 'worker_term' | 'safety_provision' | 'worker_amenity'
  | 'requirement_kind' | 'contact_purpose' | 'contact_channel' | 'social_network' | 'reservation_policy' | 'media_kind' | 'media_role' | 'licence_kind'
  | 'verification_method' | 'verification_scope' | 'account_status' | 'approval_state' | 'member_role' | 'visibility_level' | 'misc';

// [en, de, fr]. FR / DE drafted: TODO(native speaker) review. Every enum of the schema's $defs has a row here
// (except language and weekday, named through Intl); club-view.test.ts checks it.
type Row = readonly [string, string, string];
export const CLUB_VOCAB: Record<ClubVocabularyGroup, Record<string, Row>> = {
  venue_kind: {
    club: ['Club', 'Club', 'Club'], sauna_club: ['Sauna club', 'Saunaclub', 'Sauna-club'], studio: ['Studio', 'Studio', 'Studio'], salon: ['Salon', 'Salon', 'Salon'],
    laufhaus: ['Laufhaus', 'Laufhaus', 'Laufhaus'], apartment_house: ['Apartment house', 'Modellwohnungen', 'Appartements'],
    massage_studio: ['Massage studio', 'Massagestudio', 'Salon de massage'], bdsm_studio: ['BDSM studio', 'BDSM-Studio', 'Studio BDSM'],
    bar_club: ['Bar club', 'Kontaktbar', 'Bar à hôtesses'], outcall_house: ['Outcall house', 'Haus- und Hotelbesuche', 'Service de déplacement'],
    worker_cooperative: ['Worker cooperative', 'Kollektiv der Arbeitenden', 'Coopérative de travailleuses'],
  },
  address_form: { formal: ['Formal', 'Sie', 'Vouvoiement'], informal: ['Informal', 'Du', 'Tutoiement'] },
  geo_precision: { exact: ['Exact', 'Genau', 'Exacte'], rounded_100m: ['Within 100 m', 'Auf 100 m genau', 'À 100 m près'], rounded_1km: ['Within 1 km', 'Auf 1 km genau', 'À 1 km près'] },
  parking: { none: ['No parking', 'Keine Parkplätze', 'Pas de parking'], on_site: ['Parking on site', 'Parkplätze vor Ort', 'Parking sur place'], nearby_public: ['Public car park nearby', 'Parkhaus in der Nähe', 'Parking public à proximité'], street: ['Street parking', 'Parken an der Strasse', 'Stationnement dans la rue'] },
  transit_mode: { train: ['Train', 'Bahn', 'Train'], tram: ['Tram', 'Tram', 'Tram'], metro: ['Metro', 'U-Bahn', 'Métro'], bus: ['Bus', 'Bus', 'Bus'], ferry: ['Ferry', 'Schiff', 'Bateau'] },
  step_free: { yes: ['Step-free access', 'Stufenloser Zugang', 'Accès de plain-pied'], partial: ['Partly step-free', 'Teilweise stufenlos', 'Partiellement de plain-pied'], no: ['Not step-free', 'Nicht stufenlos', 'Pas de plain-pied'] },
  hours_mode: { regular: ['Regular hours', 'Feste Öffnungszeiten', 'Horaires fixes'], regular_and_appointment: ['Regular hours, and by appointment', 'Feste Zeiten und nach Vereinbarung', 'Horaires fixes et sur rendez-vous'], appointment_only: ['By appointment only', 'Nur nach Vereinbarung', 'Uniquement sur rendez-vous'] },
  exception_kind: { closed: ['Closed', 'Geschlossen', 'Fermé'], special_hours: ['Special hours', 'Besondere Öffnungszeiten', 'Horaires spéciaux'], event: ['Event', 'Event', 'Événement'] },
  duration: {
    '15m': ['15 min', '15 Min.', '15 min'], '30m': ['30 min', '30 Min.', '30 min'], '45m': ['45 min', '45 Min.', '45 min'], '1h': ['1 hour', '1 Stunde', '1 heure'],
    '90m': ['90 min', '90 Min.', '90 min'], '2h': ['2 hours', '2 Stunden', '2 heures'], '3h': ['3 hours', '3 Stunden', '3 heures'],
    half_day: ['Half day', 'Halber Tag', 'Demi-journée'], full_day: ['Full day', 'Ganzer Tag', 'Journée'], overnight: ['Overnight', 'Über Nacht', 'Nuit'],
    weekend: ['Weekend', 'Wochenende', 'Week-end'], dinner_date: ['Dinner date', 'Dinner-Date', 'Dîner'], custom: ['Other', 'Sonstiges', 'Autre'],
  },
  rate_setting: { incall: ['In the house', 'Im Haus', 'Sur place'], outcall: ['Outcall', 'Haus- und Hotelbesuch', 'Déplacement'], virtual: ['Virtual', 'Virtuell', 'Virtuel'], event: ['Event', 'Event', 'Événement'], travel: ['Travel', 'Reise', 'Voyage'] },
  pricing_model: {
    venue_rate_card: ['House prices', 'Hauspreise', 'Tarifs de la maison'], set_by_each_worker: ['Each worker sets their own prices', 'Jede Person bestimmt ihre Preise selbst', 'Chaque personne fixe ses propres tarifs'],
    mixed: ['House prices; some workers set their own', 'Hauspreise; manche bestimmen ihre Preise selbst', 'Tarifs de la maison ; certaines personnes fixent les leurs'],
  },
  paid_to: { worker: ['Paid directly to the worker', 'Direkt an die Person bezahlt', 'Payé directement à la personne'], venue: ['Paid to the house', 'An das Haus bezahlt', 'Payé à la maison'] },
  guest_fee_kind: {
    entry: ['Entry', 'Eintritt', 'Entrée'], day_pass: ['Day pass', 'Tageseintritt', 'Pass journée'], evening_pass: ['Evening entry', 'Abendeintritt', 'Entrée du soir'],
    night_pass: ['Night entry', 'Nachteintritt', 'Entrée de nuit'], couple_entry: ['Couples', 'Paare', 'Couples'], reduced_entry: ['Reduced entry', 'Ermässigter Eintritt', 'Entrée réduite'],
    membership: ['Membership', 'Mitgliedschaft', 'Abonnement'],
  },
  included_item: {
    towel: ['Towel', 'Handtuch', 'Serviette'], bathrobe: ['Bathrobe', 'Bademantel', 'Peignoir'], slippers: ['Slippers', 'Badeschuhe', 'Sandales'], locker: ['Locker', 'Schliessfach', 'Casier'],
    sauna: ['Sauna', 'Sauna', 'Sauna'], pool: ['Pool', 'Pool', 'Piscine'], buffet: ['Buffet', 'Buffet', 'Buffet'], soft_drinks: ['Soft drinks', 'Softdrinks', 'Boissons sans alcool'],
    hot_drinks: ['Coffee and tea', 'Kaffee und Tee', 'Café et thé'], condoms: ['Condoms', 'Kondome', 'Préservatifs'], shower_products: ['Shower products', 'Duschprodukte', 'Produits de douche'],
    parking: ['Parking', 'Parkplatz', 'Parking'], wifi: ['Wi-Fi', 'WLAN', 'Wi-Fi'],
  },
  extra_kind: {
    suite_upgrade: ['Suite', 'Suite', 'Suite'], themed_room: ['Themed room', 'Themenzimmer', 'Chambre à thème'], jacuzzi_room: ['Room with jacuzzi', 'Zimmer mit Whirlpool', 'Chambre avec jacuzzi'],
    bdsm_room: ['BDSM room', 'BDSM-Zimmer', 'Salle BDSM'], extra_time: ['Extra time', 'Verlängerung', 'Temps supplémentaire'], drinks: ['Drinks', 'Getränke', 'Boissons'],
    champagne: ['Champagne', 'Champagner', 'Champagne'], overnight_room: ['Room overnight', 'Zimmer über Nacht', 'Chambre pour la nuit'],
  },
  payment_method: {
    cash: ['Cash', 'Bar', 'Espèces'], crypto: ['Crypto', 'Krypto', 'Crypto'], twint: ['TWINT', 'TWINT', 'TWINT'],
    instant_bank_transfer: ['Instant bank transfer', 'Sofortüberweisung', 'Virement instantané'], card_reader: ['Card', 'Karte', 'Carte'],
    revolut: ['Revolut', 'Revolut', 'Revolut'], paypal_friends: ['PayPal', 'PayPal', 'PayPal'],
  },
  facility: {
    private_rooms: ['Private rooms', 'Separees', 'Chambres privées'], themed_rooms: ['Themed rooms', 'Themenzimmer', 'Chambres à thème'], bdsm_room: ['BDSM room', 'BDSM-Zimmer', 'Salle BDSM'],
    couples_room: ['Couples room', 'Paarzimmer', 'Chambre pour couples'], jacuzzi: ['Jacuzzi', 'Whirlpool', 'Jacuzzi'], sauna: ['Sauna', 'Sauna', 'Sauna'],
    steam_bath: ['Steam bath', 'Dampfbad', 'Hammam'], pool: ['Pool', 'Pool', 'Piscine'], showers: ['Showers', 'Duschen', 'Douches'], lockers: ['Lockers', 'Schliessfächer', 'Casiers'],
    bar: ['Bar', 'Bar', 'Bar'], lounge: ['Lounge', 'Lounge', 'Salon'], restaurant: ['Restaurant', 'Restaurant', 'Restaurant'], buffet: ['Buffet', 'Buffet', 'Buffet'],
    cinema: ['Cinema', 'Kino', 'Cinéma'], smoking_area: ['Smoking area', 'Raucherbereich', 'Espace fumeurs'], garden: ['Garden', 'Garten', 'Jardin'], terrace: ['Terrace', 'Terrasse', 'Terrasse'],
    air_conditioning: ['Air conditioning', 'Klimaanlage', 'Climatisation'], wifi: ['Wi-Fi', 'WLAN', 'Wi-Fi'], parking: ['Parking', 'Parkplätze', 'Parking'], cloakroom: ['Cloakroom', 'Garderobe', 'Vestiaire'],
  },
  accessibility_feature: {
    lift: ['Lift', 'Lift', 'Ascenseur'], accessible_toilet: ['Accessible toilet', 'Rollstuhlgerechtes WC', 'Toilettes accessibles'],
    accessible_shower: ['Accessible shower', 'Rollstuhlgerechte Dusche', 'Douche accessible'], accessible_room: ['Accessible room', 'Rollstuhlgerechtes Zimmer', 'Chambre accessible'],
    service_animals_welcome: ['Service animals welcome', 'Assistenzhunde willkommen', 'Chiens d’assistance bienvenus'], quiet_room: ['Quiet room', 'Ruheraum', 'Salle calme'],
  },
  house_rule: {
    id_check_at_entry: ['ID check at the door', 'Ausweiskontrolle am Eingang', 'Contrôle d’identité à l’entrée'], consent_always: ['Consent, every time', 'Einvernehmlichkeit, immer', 'Consentement, toujours'],
    no_means_no: ['No means no', 'Nein heisst Nein', 'Non, c’est non'], no_phones_in_rooms: ['No phones in the rooms', 'Keine Handys in den Zimmern', 'Pas de téléphone dans les chambres'],
    phones_in_lockers: ['Phones stay in the locker', 'Handys bleiben im Schliessfach', 'Les téléphones restent au casier'],
    no_photos_or_recording: ['No photos or recording', 'Keine Fotos oder Aufnahmen', 'Ni photos ni enregistrements'], shower_before: ['Shower first', 'Vorher duschen', 'Douche avant'],
    no_intoxicated_guests: ['No intoxicated guests', 'Keine betrunkenen oder berauschten Gäste', 'Pas de clients ivres ou sous influence'], no_drugs: ['No drugs', 'Keine Drogen', 'Pas de drogues'],
    no_weapons: ['No weapons', 'Keine Waffen', 'Pas d’armes'], no_outside_drinks: ['No outside drinks', 'Keine mitgebrachten Getränke', 'Pas de boissons apportées'],
    no_smoking_indoors: ['No smoking indoors', 'Rauchen nur draussen', 'Interdit de fumer à l’intérieur'],
    discretion_about_other_guests: ['Discretion about other guests', 'Diskretion gegenüber anderen Gästen', 'Discrétion envers les autres clients'],
    respectful_language: ['Respectful language', 'Respektvoller Umgangston', 'Langage respectueux'],
  },
  dress_code: { none: ['No dress code', 'Kein Dresscode', 'Pas de code vestimentaire'], towel_or_robe: ['Towel or bathrobe', 'Handtuch oder Bademantel', 'Serviette ou peignoir'], smart_casual: ['Smart casual', 'Gepflegt leger', 'Tenue décontractée soignée'], elegant: ['Elegant', 'Elegant', 'Élégante'], fetish_wear: ['Fetish wear', 'Fetisch-Kleidung', 'Tenue fétiche'] },
  worker_fee_model: { room_rent: ['Room rent', 'Zimmermiete', 'Location de chambre'], entry_fee: ['Entry fee', 'Eintritt', 'Droit d’entrée'], revenue_share: ['Share of takings', 'Umsatzbeteiligung', 'Part du chiffre'], flat_fee: ['Flat fee', 'Pauschale', 'Forfait'], no_fee: ['No fee', 'Keine Gebühr', 'Aucun frais'] },
  fee_period: { hour: ['per hour', 'pro Stunde', 'par heure'], shift: ['per shift', 'pro Schicht', 'par service'], day: ['per day', 'pro Tag', 'par jour'], week: ['per week', 'pro Woche', 'par semaine'], month: ['per month', 'pro Monat', 'par mois'], booking: ['per booking', 'pro Buchung', 'par rendez-vous'] },
  worker_term: {
    workers_may_refuse_any_client: ['You may refuse any client', 'Du darfst jeden Gast ablehnen', 'Tu peux refuser tout client'],
    workers_set_own_hours: ['You set your own hours', 'Du bestimmst deine Zeiten', 'Tu fixes tes horaires'], workers_set_own_services: ['You choose your services', 'Du bestimmst deine Leistungen', 'Tu choisis tes prestations'],
    workers_set_own_prices: ['You set your own prices', 'Du bestimmst deine Preise', 'Tu fixes tes tarifs'], payment_direct_to_worker: ['Guests pay you directly', 'Gäste bezahlen dich direkt', 'Les clients te paient directement'],
    no_drink_quota: ['No drink quota', 'Keine Getränkequote', 'Pas de quota de boissons'], no_minimum_shifts: ['No minimum shifts', 'Keine Mindestschichten', 'Pas de minimum de services'],
    no_exclusivity: ['No exclusivity', 'Keine Exklusivität', 'Pas d’exclusivité'], no_fines: ['No fines', 'Keine Strafgebühren', 'Pas d’amendes'], written_agreement: ['Written agreement', 'Schriftliche Vereinbarung', 'Accord écrit'],
  },
  safety_provision: {
    security_staff: ['Security staff', 'Sicherheitspersonal', 'Personnel de sécurité'], staff_on_site_always: ['Staff always on site', 'Immer Personal vor Ort', 'Personnel toujours sur place'],
    panic_buttons: ['Panic buttons', 'Notrufknöpfe', 'Boutons d’alarme'], lockable_rooms: ['Lockable rooms', 'Abschliessbare Zimmer', 'Chambres verrouillables'],
    guest_id_check: ['Guests are ID-checked', 'Ausweiskontrolle der Gäste', 'Contrôle d’identité des clients'], camera_at_entrance_only: ['Camera at the entrance only', 'Kamera nur am Eingang', 'Caméra à l’entrée uniquement'],
    shared_bad_guest_list: ['Shared list of banned guests', 'Gemeinsame Liste gesperrter Gäste', 'Liste partagée de clients exclus'],
    free_condoms_and_lube: ['Free condoms and lube', 'Kostenlose Kondome und Gleitmittel', 'Préservatifs et lubrifiant gratuits'],
    health_service_partner: ['Partner health service', 'Partner-Gesundheitsdienst', 'Service de santé partenaire'], counselling_partner: ['Partner counselling service', 'Partner-Beratungsstelle', 'Service de conseil partenaire'],
    first_aid_trained_staff: ['First-aid trained staff', 'Personal mit Erste-Hilfe-Ausbildung', 'Personnel formé aux premiers secours'],
  },
  worker_amenity: {
    worker_lounge: ['Lounge for workers', 'Aufenthaltsraum', 'Salle de repos'], kitchen: ['Kitchen', 'Küche', 'Cuisine'], meals: ['Meals', 'Mahlzeiten', 'Repas'],
    private_lockers: ['Private lockers', 'Eigene Schliessfächer', 'Casiers personnels'], laundry: ['Laundry', 'Wäscheservice', 'Blanchisserie'], overnight_stay: ['Overnight stay possible', 'Übernachtung möglich', 'Nuitée possible'],
    accommodation: ['Accommodation', 'Unterkunft', 'Logement'], wifi: ['Wi-Fi', 'WLAN', 'Wi-Fi'], makeup_room: ['Make-up room', 'Schminkraum', 'Loge de maquillage'], parking: ['Parking', 'Parkplatz', 'Parking'],
  },
  requirement_kind: {
    sex_work_registration: ['Registration as a sex worker', 'Anmeldung als Sexarbeiter:in', 'Enregistrement comme travailleur·se du sexe'],
    health_counselling_certificate: ['Health counselling certificate', 'Bescheinigung über die Gesundheitsberatung', 'Attestation de conseil de santé'],
    health_check: ['Health check', 'Gesundheitsuntersuchung', 'Contrôle de santé'], work_permit: ['Work permit', 'Arbeitsbewilligung', 'Permis de travail'],
    tax_registration: ['Tax registration', 'Steuerliche Anmeldung', 'Inscription fiscale'], self_employment_registration: ['Registration as self-employed', 'Anmeldung als selbständig', 'Inscription comme indépendant·e'],
    identity_document_check: ['ID check', 'Ausweiskontrolle', 'Contrôle d’identité'], insurance: ['Insurance', 'Versicherung', 'Assurance'],
  },
  contact_purpose: { general: ['General', 'Allgemein', 'Général'], guests: ['Guests', 'Gäste', 'Clients'], bookings: ['Bookings', 'Reservationen', 'Réservations'], workers: ['Workers', 'Für Arbeitende', 'Travailleuses'], press: ['Press', 'Presse', 'Presse'] },
  contact_channel: {
    phone: ['Phone', 'Telefon', 'Téléphone'], whatsapp: ['WhatsApp', 'WhatsApp', 'WhatsApp'], telegram: ['Telegram', 'Telegram', 'Telegram'], signal: ['Signal', 'Signal', 'Signal'],
    threema: ['Threema', 'Threema', 'Threema'], matrix: ['Matrix', 'Matrix', 'Matrix'], sms: ['SMS', 'SMS', 'SMS'], email: ['Email', 'E-Mail', 'E-mail'],
    website_form: ['Website form', 'Formular auf der Website', 'Formulaire du site'], platform_messenger: ['Platform messenger', 'Plattform-Messenger', 'Messagerie de la plateforme'],
  },
  social_network: {
    instagram: ['Instagram', 'Instagram', 'Instagram'], x: ['X', 'X', 'X'], bluesky: ['Bluesky', 'Bluesky', 'Bluesky'], mastodon: ['Mastodon', 'Mastodon', 'Mastodon'],
    facebook: ['Facebook', 'Facebook', 'Facebook'], tiktok: ['TikTok', 'TikTok', 'TikTok'], youtube: ['YouTube', 'YouTube', 'YouTube'],
    telegram_channel: ['Telegram channel', 'Telegram-Kanal', 'Chaîne Telegram'], reddit: ['Reddit', 'Reddit', 'Reddit'],
  },
  reservation_policy: { walk_in: ['Walk in, no booking needed', 'Ohne Reservation', 'Sans réservation'], recommended: ['Booking recommended', 'Reservation empfohlen', 'Réservation conseillée'], required: ['Booking required', 'Nur mit Reservation', 'Sur réservation uniquement'] },
  media_kind: { photo: ['Photo', 'Foto', 'Photo'], video: ['Video', 'Video', 'Vidéo'] },
  media_role: {
    logo: ['Logo', 'Logo', 'Logo'], wordmark: ['Wordmark', 'Schriftzug', 'Logotype'], exterior: ['Outside', 'Aussenansicht', 'Extérieur'], entrance: ['Entrance', 'Eingang', 'Entrée'],
    interior: ['Inside', 'Innenansicht', 'Intérieur'], room: ['Room', 'Zimmer', 'Chambre'], facility: ['Facilities', 'Ausstattung', 'Équipements'], detail: ['Detail', 'Detail', 'Détail'],
  },
  licence_kind: {
    operating_permit: ['Operating permit', 'Betriebserlaubnis', 'Autorisation d’exploitation'], cantonal_permit: ['Cantonal permit', 'Kantonale Bewilligung', 'Autorisation cantonale'],
    municipal_permit: ['Municipal permit', 'Kommunale Bewilligung', 'Autorisation communale'], liquor_licence: ['Liquor licence', 'Wirtepatent', 'Patente d’alcool'],
    trade_registration: ['Trade registration', 'Gewerbeanmeldung', 'Inscription commerciale'], building_use_permit: ['Building use permit', 'Nutzungsbewilligung', 'Autorisation d’affectation'],
  },
  verification_method: {
    licence_document_check: ['Permit document checked', 'Bewilligung geprüft', 'Autorisation vérifiée'], public_register_lookup: ['Checked in the public register', 'Im öffentlichen Register geprüft', 'Vérifié au registre public'],
    authority_confirmation: ['Confirmed by the authority', 'Von der Behörde bestätigt', 'Confirmé par l’autorité'], site_visit: ['Visited on site', 'Vor Ort besucht', 'Visité sur place'],
  },
  verification_scope: { operating_entity: ['Operator', 'Betreiberin', 'Exploitant'], licence: ['Permit', 'Bewilligung', 'Autorisation'], address: ['Address', 'Adresse', 'Adresse'], responsible_person: ['Responsible person', 'Verantwortliche Person', 'Personne responsable'] },
  account_status: { draft: ['Draft', 'Entwurf', 'Brouillon'], active: ['Active', 'Aktiv', 'Actif'], paused: ['Paused', 'Pausiert', 'En pause'], closed: ['Closed', 'Geschlossen', 'Fermé'] },
  approval_state: { pending: ['Waiting for approval', 'Wartet auf Freigabe', 'En attente de validation'], approved: ['Approved', 'Freigegeben', 'Validé'], rejected: ['Rejected', 'Abgelehnt', 'Refusé'], suspended: ['Suspended', 'Gesperrt', 'Suspendu'] },
  member_role: { owner: ['Owner', 'Inhaber:in', 'Propriétaire'], manager: ['Manager', 'Geschäftsführung', 'Direction'], editor: ['Editor', 'Redaktion', 'Rédaction'], front_desk: ['Front desk', 'Empfang', 'Accueil'], viewer: ['Viewer', 'Nur lesen', 'Lecture seule'] },
  visibility_level: { public: ['Everyone', 'Alle', 'Tout le monde'], directory_only: ['Directories only', 'Nur Verzeichnisse', 'Annuaires uniquement'], private: ['Only us', 'Nur wir', 'Nous seulement'] },
  misc: {
    on_request: ['On request', 'Auf Anfrage', 'Sur demande'],
    open_until: ['Open now · until {time}', 'Jetzt geöffnet · bis {time}', 'Ouvert · jusqu’à {time}'],
    open_until_day: ['Open now · until {day} {time}', 'Jetzt geöffnet · bis {day} {time}', 'Ouvert · jusqu’à {day} {time}'],
    opens_today: ['Closed · opens at {time}', 'Geschlossen · öffnet um {time}', 'Fermé · ouvre à {time}'],
    opens_day: ['Closed · opens {day} {time}', 'Geschlossen · öffnet {day} {time}', 'Fermé · ouvre {day} {time}'],
    closed: ['Closed', 'Geschlossen', 'Fermé'],
    closed_today: ['Closed today: {label}', 'Heute geschlossen: {label}', 'Fermé aujourd’hui : {label}'],
    by_appointment: ['By appointment', 'Nach Vereinbarung', 'Sur rendez-vous'],
    closed_day: ['Closed', 'Geschlossen', 'Fermé'],
    share: ['{percent} %', '{percent} %', '{percent} %'],
    walk: ['{minutes} min walk', '{minutes} Min. zu Fuss', '{minutes} min à pied'],
    radius: ['within {km} km', 'im Umkreis von {km} km', 'dans un rayon de {km} km'],
  },
};

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
type Weekday = (typeof WEEKDAYS)[number];

/* ------------------------------------------------------------------ helpers ------------------------------------------------------------------ */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const list = <T = unknown>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const some = <T>(a: T[]): T[] | undefined => (a.length ? a : undefined);
const defined = <T>(v: T | undefined | null): v is T => v !== undefined && v !== null;
function compact<T extends object>(o: T): T | undefined {
  const out = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  return Object.keys(out).length ? (out as T) : undefined;
}
export const humanize = (v: string) => v.replace(/[_-]+/g, ' ').replace(/^./, c => c.toUpperCase());
const langOf = (locale: string) => locale.toLowerCase().split(/[-_]/)[0] ?? 'en';
const column = (locale: string) => ({ en: 0, de: 1, fr: 2 } as Record<string, number>)[langOf(locale)] ?? 0;
const capital = (s: string, locale: string) => (s ? s.charAt(0).toLocaleUpperCase(locale) + s.slice(1) : s);
const fill = (template: string, vars: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));

/** a label from the built-in vocabulary (or an override), English when the locale has no column */
export function clubLabel(group: ClubVocabularyGroup, value: string, locale: string, overrides?: ClubViewOptions['labels']): string {
  return overrides?.[group]?.[value] ?? CLUB_VOCAB[group][value]?.[column(locale)] ?? humanize(value);
}

function displayName(type: 'language' | 'region', code: string, locale: string): string {
  try {
    const name = new Intl.DisplayNames([locale], { type }).of(type === 'region' ? code.toUpperCase() : code);
    if (name && name !== code) return capital(name, locale);
  } catch { /* unknown code or no Intl data */ }
  return code.toUpperCase();
}

export function formatMoney(amount: number, currency: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })
      .format(amount).replace(/[\u00a0\u202f]/g, ' ');
  } catch {
    return `${currency} ${amount}`;
  }
}

function weekdayName(day: string, locale: string, width: 'short' | 'long' = 'short'): string {
  const i = WEEKDAYS.indexOf(day as Weekday);
  if (i < 0) return humanize(day);
  try {
    // 2024-01-01 was a Monday
    return capital(new Intl.DateTimeFormat(locale, { weekday: width, timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + i))).replace(/\.$/, ''), locale);
  } catch {
    return humanize(day);
  }
}

function dateText(iso: string, locale: string): string {
  const t = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(t)) return iso;
  try {
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(t));
  } catch {
    return iso;
  }
}

/* ---- markdown-lite ---- */

function inline(text: string): Inline[] {
  const out: Inline[] = [];
  for (const part of text.split(/(\*\*[^*\s](?:[^*\n]*[^*\s])?\*\*|\*[^*\s](?:[^*\n]*[^*\s])?\*)/g)) {
    if (!part) continue;
    if (/^\*\*[^*\s](?:[^*]*[^*\s])?\*\*$/.test(part)) out.push({ text: part.slice(2, -2), strong: true });
    else if (/^\*[^*\s](?:[^*]*[^*\s])?\*$/.test(part)) out.push({ text: part.slice(1, -1), em: true });
    else out.push({ text: part });
  }
  return out;
}
const plain = (runs: Inline[]) => runs.map(r => r.text).join('');

/** markdown-lite → blocks: paragraphs (blank-line separated), "## " headings, "- " lists, **strong**, *emphasis*.
 * A heading or a list needs no blank line around it; a line under a list item goes on with that item. */
export function markdownLite(text: string | undefined): TextBlock[] | undefined {
  if (!text) return undefined;
  const blocks: TextBlock[] = [];
  for (const chunk of text.replace(/\r\n?/g, '\n').split(/\n(?:[^\S\n]*\n)+/)) {
    let prose: string[] = [];
    let items: string[] = [];
    const flush = () => {
      if (prose.length) {
        const runs = inline(prose.join(' '));
        blocks.push({ type: 'paragraph', text: plain(runs), inline: runs });
      }
      if (items.length) {
        blocks.push({ type: 'list', items: items.map(item => {
          const runs = inline(item);
          return { text: plain(runs), inline: runs };
        }) });
      }
      prose = [];
      items = [];
    };
    for (const line of chunk.split('\n').map(l => l.trim()).filter(Boolean)) {
      if (/^#{1,3}\s+\S/.test(line)) {
        flush();
        const runs = inline(line.replace(/^#{1,3}\s+/, ''));
        blocks.push({ type: 'heading', text: plain(runs), inline: runs });
      } else if (/^[-*]\s+\S/.test(line)) {
        if (prose.length) flush();
        items.push(line.replace(/^[-*]\s+/, ''));
      } else if (items.length) {
        items.push(`${items.pop()} ${line}`);
      } else {
        prose.push(line);
      }
    }
    flush();
  }
  return some(blocks);
}

/* ---- opening hours ---- */

const toMinutes = (t: string) => (t === '24:00' ? 1440 : Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)));
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** [start, end) in minutes from the start of the span's day; end > 1440 past midnight */
function spanRange(s: ClubSpan): [number, number] {
  const from = toMinutes(s.from);
  let to = toMinutes(s.to);
  if (to <= from) to += 1440;
  return [from, to];
}
const DAY = 86400000;
const isoOf = (dn: number) => new Date(dn * DAY).toISOString().slice(0, 10);
/** 1970-01-01 was a Thursday */
const weekdayOf = (dn: number): Weekday => WEEKDAYS[(((dn + 3) % 7) + 7) % 7]!;

/** the wall-clock date and minute of `now` in an IANA time zone */
function wallClock(now: Date, timeZone: string): { day: number; minute: number } {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  } catch {
    parts = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  }
  const get = (t: string) => Number(parts.find(p => p.type === t)?.value ?? 0);
  return { day: Math.floor(Date.UTC(get('year'), get('month') - 1, get('day')) / DAY), minute: (get('hour') % 24) * 60 + get('minute') };
}

/**
 * Is the venue open at `now`, and when does it close or open next? Pure: pass the moment you render for.
 * A span belongs to the day it starts on; an exception replaces the spans of the days it covers, and a past-midnight
 * span of the day before still runs into it. Openings that touch (Sun 20:00–24:00, Mon 00:00–04:00) are merged.
 * Times are wall-clock times in the venue's time zone.
 */
export function openStatus(hours: ClubHoursView, now: Date, locale = 'en', overrides?: ClubViewOptions['labels']): OpenStatus {
  const L = (key: string, vars: Record<string, string | number> = {}) => fill(clubLabel('misc', key, locale, overrides), vars);
  const appointment = hours.byAppointment;
  if (hours.mode.value === 'appointment_only') return { state: 'appointment', open: false, text: L('by_appointment') };

  const { day: today, minute } = wallClock(now, hours.timezone);
  const nowAt = today * 1440 + minute;
  const weekly = new Map((hours.days ?? []).map(d => [d.day.value, d.spans]));
  const exceptionOn = (dn: number) => {
    const iso = isoOf(dn);
    return hours.exceptions?.find(e => e.date <= iso && iso <= (e.dateTo ?? e.date));
  };
  const intervals: [number, number][] = [];
  for (let dn = today - 1; dn <= today + 8; dn++) {
    const ex = exceptionOn(dn);
    const spans = ex ? (ex.kind.value === 'closed' ? [] : ex.spans ?? []) : weekly.get(weekdayOf(dn)) ?? [];
    for (const s of spans) {
      const [a, b] = spanRange(s);
      intervals.push([dn * 1440 + a, dn * 1440 + b]);
    }
  }
  intervals.sort((x, y) => x[0] - y[0]);
  const merged: [number, number][] = [];
  for (const iv of intervals) {
    const last = merged[merged.length - 1];
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
    else merged.push([iv[0], iv[1]]);
  }
  const moment = (at: number, end: boolean): Moment => {
    // an end exactly at midnight reads "24:00" on the day it belongs to
    const dn = Math.floor((end ? at - 1 : at) / 1440);
    const m = at - dn * 1440;
    const wd = weekdayOf(dn);
    return { date: isoOf(dn), time: hhmm(m), weekday: { value: wd, label: weekdayName(wd, locale) } };
  };
  const ex = exceptionOn(today);
  const exception = ex ? { key: ex.key, label: ex.label, kind: ex.kind } : undefined;

  const current = merged.find(([a, b]) => a <= nowAt && nowAt < b);
  if (current) {
    const until = moment(current[1], true);
    const sameDay = until.date === isoOf(today) || (current[1] - nowAt < 1440 && until.date === isoOf(today + 1) && current[1] % 1440 <= 12 * 60);
    return compact({
      state: 'open' as const, open: true, until, exception,
      text: sameDay ? L('open_until', { time: until.time }) : L('open_until_day', { day: until.weekday.label, time: until.time }),
    })! as OpenStatus;
  }
  const nextIv = merged.find(([a]) => a > nowAt);
  const next = nextIv ? moment(nextIv[0], false) : undefined;
  let text: string;
  if (ex && ex.kind.value === 'closed' && (!next || next.date !== isoOf(today))) text = L('closed_today', { label: ex.label });
  else if (next) text = next.date === isoOf(today) ? L('opens_today', { time: next.time }) : L('opens_day', { day: next.weekday.label, time: next.time });
  else text = appointment ? L('by_appointment') : L('closed');
  return compact({ state: next || !appointment ? ('closed' as const) : ('appointment' as const), open: false, next, exception, text })! as OpenStatus;
}

/* ------------------------------------------------------------------ the view ------------------------------------------------------------------ */

function unwrap(input: ClubProjection | ServedClubProjection): ClubProjection {
  const raw: unknown = input;
  if (isObj(raw) && isObj(raw.projection) && 'signature_meta' in raw) return raw.projection as ClubProjection;
  return (input ?? {}) as ClubProjection;
}

export function toClubView(input: ClubProjection | ServedClubProjection, options: ClubViewOptions): ClubView {
  const { locale } = options;
  const p = unwrap(input);

  const vocab = (group: ClubVocabularyGroup, value: string) => clubLabel(group, value, locale, options.labels);
  const term = (group: ClubVocabularyGroup, v: unknown): Labelled | undefined => {
    const value = str(v);
    return value ? { value, label: vocab(group, value) } : undefined;
  };
  const choice = (group: ClubVocabularyGroup, v: unknown): Labelled | undefined => {
    if (!isObj(v)) return term(group, v);
    const custom = str(v.custom);
    if (!custom || (v.review_status !== undefined && v.review_status !== 'approved')) return undefined;
    return { value: custom, label: custom, custom: true };
  };
  const choices = (group: ClubVocabularyGroup, v: unknown) => some(list(v).map(x => choice(group, x)).filter(defined));
  const terms = (group: ClubVocabularyGroup, v: unknown) => some(list(v).map(x => term(group, x)).filter(defined));
  const place = (code: unknown): PlaceView | undefined => {
    const c = str(code);
    return c ? { code: c.toUpperCase(), name: displayName('region', c, locale) } : undefined;
  };
  const money = (m: unknown): MoneyView | undefined => {
    if (!isObj(m)) return undefined;
    const amount = num(m.amount);
    const currency = str(m.currency);
    return amount !== undefined && currency ? { amount, currency, text: formatMoney(amount, currency, locale) } : undefined;
  };
  const jurisdiction = (j: unknown) => {
    const country = isObj(j) ? place(j.country) : undefined;
    if (!country) return undefined;
    const region = str((j as Obj).region);
    return compact({ country, region, text: [region, country.name].filter(Boolean).join(', ') })!;
  };

  // ---- copy: the page language, else the language of truth ----
  const copies = list<ClubCopyEntry>(p.copy).filter(isObj) as ClubCopyEntry[];
  const local = copies.find(c => c.locale === locale) ?? copies.find(c => typeof c.locale === 'string' && langOf(c.locale) === langOf(locale));
  const truth = copies.find(c => c.is_language_of_truth) ?? copies.find(c => typeof c.locale === 'string' && langOf(c.locale) === p.language_of_truth) ?? copies[0];
  type TextField = 'tagline' | 'about' | 'philosophy' | 'manifesto' | 'address_note' | 'access_note' | 'hours_note' | 'prices_note' | 'house_rules_text'
    | 'safer_sex_statement' | 'for_workers_text' | 'application_note';
  const text = (field: TextField) => str(local?.[field]) ?? str(truth?.[field]);
  const keyed = (field: 'exception_labels' | 'price_notes' | 'registration_notes' | 'media_alt', key: string) =>
    str((isObj(local?.[field]) ? local![field]! : {})[key]) ?? str((isObj(truth?.[field]) ? truth![field]! : {})[key]);

  // ---- media (first: identity refers to it) ----
  const allMedia = list(p.media).map(item => {
    if (!isObj(item)) return undefined;
    const id = str(item.id);
    const url = str(item.url);
    const role = term('media_role', item.role);
    if (!id || !url || !role) return undefined;
    return compact({
      id,
      kind: item.kind === 'video' ? ('video' as const) : ('photo' as const),
      role,
      url: options.mediaUrl ? options.mediaUrl(url) : url,
      width: num(item.width),
      height: num(item.height),
      alt: keyed('media_alt', id) ?? '',
      cover: item.is_cover === true,
      peopleVisible: item.people_visible === true,
      verified: item.verified === true,
    })! as ClubMedia;
  }).filter(defined);
  const byId = new Map(allMedia.map(m => [m.id, m]));
  const gallery = allMedia.filter(m => m.role.value !== 'logo' && m.role.value !== 'wordmark');
  const media: ClubView['media'] = gallery.length ? compact({ cover: gallery.find(m => m.cover) ?? gallery.find(m => m.kind === 'photo'), items: gallery })! : undefined;

  // ---- identity ----
  const id = isObj(p.identity) ? p.identity : {};
  const name = str(id.trading_name);
  const verification = isObj(p.legal?.verified_by_gateway) ? p.legal!.verified_by_gateway! : undefined;
  const brand = (ref: unknown, role: string) => {
    const m = typeof ref === 'string' ? byId.get(ref) : undefined;
    return m && m.role.value === role ? m : undefined;
  };
  const directories = some(list(p.directory?.directories).map(d => {
    const directoryId = isObj(d) ? str(d.directory_id) : undefined;
    return directoryId ? { directoryId, sites: list((d as Obj).sites).map(str).filter(defined) } : undefined;
  }).filter(defined));
  const identity: ClubView['identity'] = name
    ? compact({
        name,
        legalName: str(id.legal_name) !== name ? str(id.legal_name) : undefined,
        slug: str(id.slug),
        kinds: choices('venue_kind', id.kinds),
        founded: num(id.founded),
        languages: some(list(id.languages).map(str).filter(defined).map(code => ({ code, name: displayName('language', code, locale) }))),
        logo: brand(id.logo_media_id, 'logo'),
        wordmark: brand(id.wordmark_media_id, 'wordmark'),
        verified: verification?.verified_at ? (true as const) : undefined,
        directories,
      })
    : undefined;

  // ---- about ----
  const tagline = text('tagline');
  const aboutBlocks = markdownLite(text('about'));
  const philosophy = markdownLite(text('philosophy'));
  const manifesto = markdownLite(text('manifesto'));
  // the language of the text a reader mostly sees here: "about", or the first of the others there is
  const shownField = (['about', 'philosophy', 'manifesto', 'tagline'] as const).find(f => text(f));
  const fromLocal = !!shownField && !!str(local?.[shownField]);
  const about: ClubView['about'] = tagline || aboutBlocks || philosophy || manifesto
    ? compact({ tagline, about: aboutBlocks, philosophy, manifesto, copyLocale: fromLocal ? local?.locale : truth?.locale })
    : undefined;

  // ---- hours ----
  let hours: ClubHoursView | undefined;
  const h = p.hours;
  const timezone = str(h?.timezone);
  const mode = term('hours_mode', h?.mode);
  if (h && timezone && mode) {
    const spanView = (s: unknown): SpanView | undefined => {
      if (!isObj(s)) return undefined;
      const from = str(s.from), to = str(s.to);
      if (!from || !to || from === to) return undefined;
      return { from, to, overnight: toMinutes(to) <= toMinutes(from) || to === '24:00', text: `${from} – ${to}` };
    };
    const perDay = new Map<Weekday, SpanView[]>(WEEKDAYS.map(d => [d, []]));
    for (const w of list(h.weekly).filter(isObj)) {
      const span = spanView(w);
      if (!span) continue;
      for (const d of list(w.days)) if (perDay.has(d as Weekday)) perDay.get(d as Weekday)!.push(span);
    }
    for (const spans of perDay.values()) spans.sort((a, b) => toMinutes(a.from) - toMinutes(b.from));
    const anyWeekly = [...perDay.values()].some(s => s.length);
    const days = anyWeekly ? WEEKDAYS.map(d => ({ day: { value: d, label: weekdayName(d, locale) }, spans: perDay.get(d)!, closed: !perDay.get(d)!.length })) : undefined;
    const summary: NonNullable<ClubHoursView['summary']> = [];
    if (days) {
      let i = 0;
      while (i < 7) {
        const key = days[i]!.spans.map(s => s.text).join(', ');
        let j = i;
        while (j + 1 < 7 && days[j + 1]!.spans.map(s => s.text).join(', ') === key) j++;
        const a = days[i]!.day.label, b = days[j]!.day.label;
        summary.push({ daysText: i === j ? a : j === i + 1 ? `${a}, ${b}` : `${a} – ${b}`, spansText: key || vocab('misc', 'closed_day'), closed: !key });
        i = j + 1;
      }
    }
    const exceptions = some(list(h.exceptions).map(e => {
      if (!isObj(e)) return undefined;
      const key = str(e.key), date = str(e.date), kind = term('exception_kind', e.kind);
      if (!key || !date || !kind) return undefined;
      const dateTo = str(e.date_to);
      const spans = kind.value === 'closed' ? undefined : some(list(e.spans).map(spanView).filter(defined));
      const datesText = dateTo && dateTo !== date ? `${dateText(date, locale)} – ${dateText(dateTo, locale)}` : dateText(date, locale);
      return compact({ key, label: keyed('exception_labels', key) ?? kind.label, kind, date, dateTo, datesText, spans })!;
    }).filter(defined));
    hours = compact({
      timezone,
      mode,
      byAppointment: mode.value !== 'regular',
      days,
      summary: some(summary),
      exceptions,
      note: text('hours_note'),
    })! as ClubHoursView;
    const known = !!days || !!exceptions || mode.value === 'appointment_only';
    if (!known && !hours.note) hours = undefined; // regular hours with nothing to show
    // a note alone says neither open nor closed
    else if (options.now && known) hours.status = openStatus(hours, options.now, locale, options.labels);
  }

  // ---- location ----
  const loc = isObj(p.location) ? p.location : {};
  const country = place(loc.country);
  const region = str(loc.region);
  const city = str(loc.city);
  const district = str(loc.district);
  const postalCode = str(loc.postal_code);
  const streetAddress = str(loc.street_address);
  const geo = isObj(loc.geo) && num(loc.geo.lat) !== undefined && num(loc.geo.lon) !== undefined
    ? compact({
        lat: loc.geo.lat,
        lon: loc.geo.lon,
        precision: term('geo_precision', loc.geo.precision),
        mapUrl: `https://www.openstreetmap.org/?mlat=${loc.geo.lat}&mlon=${loc.geo.lon}#map=${loc.geo.precision === 'exact' ? 18 : loc.geo.precision === 'rounded_1km' ? 14 : 16}/${loc.geo.lat}/${loc.geo.lon}`,
      })!
    : undefined;
  const acc = isObj(loc.access) ? loc.access : {};
  const access = compact({
    parking: term('parking', acc.parking),
    transit: some(list(acc.public_transport).map(t => {
      const modeT = isObj(t) ? term('transit_mode', t.mode) : undefined;
      const stop = isObj(t) ? str(t.stop) : undefined;
      if (!modeT || !stop) return undefined;
      const walkMinutes = num((t as Obj).walk_minutes);
      return compact({ mode: modeT, stop, walkMinutes, text: [`${modeT.label} ${stop}`, walkMinutes !== undefined ? fill(vocab('misc', 'walk'), { minutes: walkMinutes }) : undefined].filter(Boolean).join(', ') })!;
    }).filter(defined)),
    discreetEntrance: acc.discreet_entrance === true ? (true as const) : undefined,
    stepFree: term('step_free', acc.step_free),
    note: text('access_note'),
  });
  const serviceAreas = some(list(loc.service_areas).map(a => {
    const c = isObj(a) ? place(a.country) : undefined;
    if (!c) return undefined;
    const r = str((a as Obj).region), ct = str((a as Obj).city), radiusKm = num((a as Obj).radius_km);
    const where = [ct, r, c.name].filter(Boolean).join(', ');
    return compact({ text: radiusKm ? `${where} (${fill(vocab('misc', 'radius'), { km: radiusKm })})` : where, country: c, region: r, city: ct, radiusKm })!;
  }).filter(defined));
  const cityLine = [postalCode, city].filter(Boolean).join(' ');
  const lines = streetAddress
    ? [streetAddress, cityLine, country?.name].filter((x): x is string => !!x)
    : [district, cityLine || city, country?.name].filter((x): x is string => !!x);
  const location: ClubView['location'] = country || city
    ? compact({
        country, region, city, district, postalCode, streetAddress,
        lines,
        summary: [district, city].filter(Boolean).join(', ') || country?.name || '',
        exact: !!streetAddress,
        addressNote: text('address_note'),
        geo, access, serviceAreas,
      })! as ClubView['location']
    : undefined;

  // ---- prices ----
  const pr = isObj(p.prices) ? p.prices : undefined;
  const currency = str(pr?.currency);
  const onRequest = vocab('misc', 'on_request');
  const priceItem = (group: ClubVocabularyGroup, x: unknown, field: 'kind'): PriceItemView | undefined => {
    if (!isObj(x)) return undefined;
    const key = str(x.key);
    const label = choice(group, x[field]);
    if (!key || !label) return undefined;
    const m = money(x.amount);
    const req = x.on_request === true;
    if (!m && !req) return undefined;
    return compact({ key, label, amount: req ? undefined : m?.amount, onRequest: req, price: req ? onRequest : m!.text, note: keyed('price_notes', key) })! as PriceItemView;
  };
  const guestFees = some(list(pr?.guest_fees).map(f => {
    const item = priceItem('guest_fee_kind', f, 'kind');
    if (!item) return undefined;
    const days = list((f as Obj).days).map(str).filter(defined);
    return compact({ ...item, days: days.length && days.length < 7 ? days.map(d => weekdayName(d, locale)).join(', ') : undefined, from: str((f as Obj).from) })!;
  }).filter(defined));
  const settings: { setting: Labelled; rows: PriceItemView[] }[] = [];
  for (const row of list(pr?.rate_card?.rows).filter(isObj)) {
    const key = str(row.key), duration = choice('duration', row.duration), setting = term('rate_setting', row.setting), amount = num(row.amount);
    const req = row.on_request === true;
    if (!key || !duration || !setting || (!req && (amount === undefined || !currency))) continue;
    const item = compact({ key, label: duration, amount: req ? undefined : amount, onRequest: req, price: req ? onRequest : formatMoney(amount!, currency!, locale), note: keyed('price_notes', key) })! as PriceItemView;
    const group = settings.find(s => s.setting.value === setting.value);
    if (group) group.rows.push(item); else settings.push({ setting, rows: [item] });
  }
  const rateCard = settings.length ? compact({ paidTo: term('paid_to', pr?.rate_card?.paid_to), settings })! : undefined;
  const pricingModel = term('pricing_model', pr?.pricing_model);
  const extras = some(list(pr?.extras).map(x => priceItem('extra_kind', x, 'kind')).filter(defined));
  const included = choices('included_item', pr?.included);
  const paymentMethods = choices('payment_method', pr?.payment_methods);
  const pricesNote = text('prices_note');
  const prices: ClubView['prices'] = pr && (guestFees || rateCard || extras || included || paymentMethods || pricingModel || pricesNote)
    ? compact({
        currency, pricingModel,
        setByEachWorker: pricingModel?.value === 'set_by_each_worker',
        guestFees, rateCard, included, extras, paymentMethods, note: pricesNote,
      })! as ClubView['prices']
    : undefined;

  // ---- facilities ----
  const facilities = compact({
    rooms: num(p.facilities?.rooms),
    items: choices('facility', p.facilities?.items),
    accessibility: terms('accessibility_feature', p.facilities?.accessibility),
  });

  // ---- house rules ----
  const hr = isObj(p.house_rules) ? p.house_rules : {};
  const minGuest = num(hr.minimum_guest_age);
  const ss = isObj(hr.safer_sex) ? hr.safer_sex : {};
  const houseRulesContent = compact({
    rules: choices('house_rule', hr.rules),
    dressCode: term('dress_code', hr.dress_code),
    condomsMandatory: ss.condoms_mandatory === true ? (true as const) : undefined,
    condomsProvided: ss.condoms_provided === true ? (true as const) : undefined,
    saferSexStatement: text('safer_sex_statement'),
    text: markdownLite(text('house_rules_text')),
  });
  // the age alone (always 18+) is not a section; it is shown with the rules when there are any
  const houseRules: ClubView['houseRules'] = houseRulesContent ? { minimumGuestAge: minGuest !== undefined && minGuest >= 18 ? minGuest : undefined, ...houseRulesContent } : undefined;

  // ---- for workers ----
  const fw = isObj(p.for_workers) ? p.for_workers : undefined;
  const fees = some(list(fw?.fees).map(f => {
    if (!isObj(f)) return undefined;
    const key = str(f.key), model = term('worker_fee_model', f.model);
    if (!key || !model) return undefined;
    const amount = money(f.amount), percent = num(f.percent), per = term('fee_period', f.per), req = f.on_request === true;
    const value = model.value === 'revenue_share' ? (percent !== undefined ? fill(vocab('misc', 'share'), { percent }) : undefined)
      : model.value === 'no_fee' ? model.label : req ? onRequest : amount?.text;
    if (!value) return undefined;
    return compact({ key, model, amount, percent, per, onRequest: req, text: model.value === 'no_fee' ? value : [value, per?.label].filter(Boolean).join(' ') })!;
  }).filter(defined));
  const accommodation = isObj(fw?.accommodation) && typeof fw!.accommodation!.available === 'boolean'
    ? compact({ available: fw!.accommodation!.available!, price: fw!.accommodation!.available ? money(fw!.accommodation!.price) : undefined })!
    : undefined;
  const registration = some(list(fw?.registration).map(r => {
    if (!isObj(r)) return undefined;
    const key = str(r.key), requirement = choice('requirement_kind', r.requirement), j = jurisdiction(r.jurisdiction);
    return key && requirement && j ? compact({ key, requirement, jurisdiction: j, venueHelps: r.venue_helps === true, note: keyed('registration_notes', key) })! : undefined;
  }).filter(defined));
  const app = isObj(fw?.application) ? fw!.application! : undefined;
  const appChannel = choice('contact_channel', app?.channel);
  const appHandle = appChannel ? str(app?.handle) : undefined;
  const applicationNote = text('application_note');
  const application = app || applicationNote
    ? compact({ channel: appChannel, handle: appHandle, href: hrefFor(appChannel, appHandle), viaGateway: app?.via_gateway === true, note: applicationNote })!
    : undefined;
  const minAge = num(fw?.minimum_age);
  const forWorkersContent = fw ? compact({
    acceptingApplications: typeof fw.accepting_applications === 'boolean' ? fw.accepting_applications : undefined,
    acceptsShowMeRequests: typeof fw.accepts_show_me_requests === 'boolean' ? fw.accepts_show_me_requests : undefined,
    fees,
    terms: terms('worker_term', fw.terms),
    safety: terms('safety_provision', fw.safety),
    amenities: terms('worker_amenity', fw.amenities),
    accommodation,
    registration,
    application: application && (application.channel || application.viaGateway || application.note) ? application : undefined,
    text: markdownLite(text('for_workers_text')),
  }) : undefined;
  const forWorkers: ClubView['forWorkers'] = forWorkersContent ? { minimumAge: minAge !== undefined && minAge >= 18 ? minAge : undefined, ...forWorkersContent } : undefined;

  // ---- contact ----
  const ct = isObj(p.contact) ? p.contact : {};
  const channels = some(list(ct.channels).map(c => {
    const channel = isObj(c) ? choice('contact_channel', c.channel) : undefined;
    if (!channel) return undefined;
    const handle = str((c as Obj).handle);
    return compact({ channel, handle, href: hrefFor(channel, handle), purpose: term('contact_purpose', (c as Obj).purpose) ?? term('contact_purpose', 'general')! })!;
  }).filter(defined));
  const press = isObj(ct.press) ? compact({ name: str(ct.press.name), email: str(ct.press.email), phone: str(ct.press.phone), href: str(ct.press.email) ? `mailto:${str(ct.press.email)}` : undefined }) : undefined;
  const contact = compact({
    channels,
    website: str(ct.website)?.startsWith('https://') ? str(ct.website) : undefined,
    socials: some(list(ct.socials).map(s => {
      const network = isObj(s) ? choice('social_network', s.network) : undefined;
      const handle = isObj(s) ? str(s.handle) : undefined;
      const url = isObj(s) ? str(s.url) : undefined;
      return network && handle ? compact({ network, handle, url: url?.startsWith('https://') ? url : undefined })! : undefined;
    }).filter(defined)),
    press: press && (press.email || press.phone) ? press : undefined,
    reservation: term('reservation_policy', ct.booking?.reservation),
  });

  // ---- legal ----
  const imp = isObj(p.legal?.imprint) ? p.legal!.imprint! : undefined;
  const impName = str(imp?.legal_name);
  const legal = compact({
    jurisdiction: jurisdiction(p.legal?.jurisdiction),
    imprint: impName ? compact({
      name: impName, legalForm: str(imp!.legal_form), address: str(imp!.address), email: str(imp!.email), phone: str(imp!.phone),
      register: str(imp!.register), vatId: str(imp!.vat_id), responsible: str(imp!.responsible_for_content),
    }) : undefined,
    verified: verification ? compact({ method: term('verification_method', verification.method), scope: terms('verification_scope', verification.scope), verifiedAt: str(verification.verified_at) }) : undefined,
  });

  const all = { identity, about, hours, location, prices, facilities, houseRules, forWorkers, contact, media, legal };
  return compact({
    clubId: str(p.club_id) ?? '',
    schemaVersion: str(p.schema_version) ?? '',
    revision: num(p.revision),
    audience: str(p.audience),
    locale,
    sections: CLUB_SECTIONS.filter(s => all[s] !== undefined),
    ...all,
  })! as ClubView;
}

/** mailto: / tel: when the channel and handle allow one */
function hrefFor(channel: Labelled | undefined, handle: string | undefined): string | undefined {
  if (!channel || !handle || channel.custom) return undefined;
  if (channel.value === 'email' && /^[^\s@]+@[^\s@]+$/.test(handle)) return `mailto:${handle}`;
  if ((channel.value === 'phone' || channel.value === 'sms') && /^\+?[\d\s().-]{5,}$/.test(handle)) return `tel:${handle.replace(/[^\d+]/g, '')}`;
  return undefined;
}
