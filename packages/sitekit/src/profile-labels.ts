// The fixed words of the profile page's parts (components/profile: at a glance, about, services, boundaries, the
// gallery and its viewer, the title, the section bar). The directory uses the English defaults; a club site passes
// its own language (a club site, as 6 Angels: lib/club-site/profile-labels.ts). Plain strings with {name}, {n} and {i} slots, filled where
// they are shown, so the whole set can go to client components.
import type { ProfileAttributeKey } from './profile-view.ts';

export interface ProfileLabels {
  age: string;
  gender: string;
  pronouns: string;
  languages: string;
  nationality: string;
  alsoWorksAs: string;
  /** her facts' names (height, hair …), by the profile attribute's key */
  attrs: Record<ProfileAttributeKey, string>;
  /** a language level after the language's name: 'lower' writes "(fluent)", 'as-is' keeps the case (German nouns) */
  levelCase: 'lower' | 'as-is';
  glance: string;
  keyFacts: string;
  availableNow: string;
  /** the about heading, {name} */
  aboutTitle: string;
  style: string;
  readMore: string;
  showLess: string;
  servicesTitle: string;
  servicesIntro: string;
  /** {n} */
  showAllServices: string;
  /** under the title of the full list, {name} */
  servicesDescription: string;
  boundariesTitle: string;
  boundariesIntro: string;
  condomsRequired: string;
  hardLimits: string;
  /** the section bar's short names */
  nav: { about: string; services: string; boundaries: string };
  /** {name} */
  sectionsOf: string;
  /** {i}, {n} */
  openPhoto: string;
  /** {i}, {name} */
  photoOf: string;
  /** {n} */
  showAllPhotos: string;
  /** {name} */
  photosOf: string;
  viewerHelp: string;
  close: string;
  zoomIn: string;
  zoomOut: string;
  previousPhoto: string;
  nextPhoto: string;
  /** {i}, {n} */
  slideOf: string;
  /** {i} */
  showPhoto: string;
  /** a card without photos */
  noPhoto: string;
  /** a card's arrows, {name} */
  previousPhotoOf: string;
  nextPhotoOf: string;
  /** the stage layout's grabber, {name}: raise the sheet to the whole profile, lower it to the photos */
  raise: string;
  lower: string;
}

/** what a card (components/directory/profile-card) says */
export type CardLabels = Pick<ProfileLabels, 'photoOf' | 'noPhoto' | 'previousPhotoOf' | 'nextPhotoOf'>;

/** the directory's words: what the parts said before they took labels */
export const PROFILE_LABELS: ProfileLabels = {
  age: 'Age',
  gender: 'Gender',
  pronouns: 'Pronouns',
  languages: 'Languages',
  nationality: 'Nationality',
  alsoWorksAs: 'Also works as',
  attrs: {
    height: 'Height',
    weight: 'Weight',
    measurements: 'Measurements',
    bra: 'Bra size',
    shoe_size: 'Shoe size',
    hair_color: 'Hair',
    hair_length: 'Hair length',
    eye_color: 'Eyes',
    body_type: 'Body type',
    tattoos: 'Tattoos',
    piercings: 'Piercings',
    pubic_hair: 'Pubic hair',
    smoker: 'Smoker',
  },
  levelCase: 'lower',
  glance: 'At a glance',
  keyFacts: 'Key facts',
  availableNow: 'Available now',
  aboutTitle: 'About {name}',
  style: 'Style',
  readMore: 'Read more',
  showLess: 'Show less',
  servicesTitle: 'Services',
  servicesIntro: "In the worker's own selection. Labels follow the shared service lexicon.",
  showAllServices: 'Show all {n} services',
  servicesDescription: 'What {name} offers, and how.',
  boundariesTitle: 'Boundaries',
  boundariesIntro: 'Set by the worker. Not up for negotiation.',
  condomsRequired: 'Condoms are required',
  hardLimits: 'Hard limits',
  nav: { about: 'About', services: 'Services', boundaries: 'Boundaries' },
  sectionsOf: "Sections of {name}'s profile",
  openPhoto: 'Open photo {i} of {n}',
  photoOf: 'Photo {i} of {name}',
  showAllPhotos: 'Show all {n} photos',
  photosOf: 'Photos of {name}',
  viewerHelp: 'Arrow keys move between photos, Escape closes. On large screens, select a photo to zoom in.',
  close: 'Close',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  previousPhoto: 'Previous photo',
  nextPhoto: 'Next photo',
  slideOf: '{i} of {n}',
  showPhoto: 'Show photo {i}',
  noPhoto: 'No photo published',
  previousPhotoOf: 'Previous photo of {name}',
  nextPhotoOf: 'Next photo of {name}',
  raise: 'Show all about {name}',
  lower: 'Back to the photos',
};

/** a label with its slots filled: fillLabel('Photo {i} of {name}', { i: 2, name: 'Mila' }) */
export function fillLabel(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, key: string) => (key in values ? String(values[key]) : slot));
}
