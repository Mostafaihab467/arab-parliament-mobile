import type { ImageSourcePropType } from 'react-native';

/** Bundled photos aligned with meeting.venue rows (ScheduleRepository catalog). */
const grandHall = require('../assets/halls/grand-hall.jpg');
const committeeHall = require('../assets/halls/committee-hall.jpg');
const bureauHall = require('../assets/halls/bureau-hall.jpg');

const VENUE_KEYS: { match: (label: string) => boolean; image: ImageSourcePropType }[] = [
  { match: (l) => l.includes('الكبرى') || l.includes('grand'), image: grandHall },
  { match: (l) => l.includes('اللجان') || l.includes('committee'), image: committeeHall },
  { match: (l) => l.includes('المكتب') || l.includes('bureau'), image: bureauHall },
];

function normalizeVenueLabel(venueLabel?: string | null) {
  return (venueLabel ?? '').trim().toLowerCase();
}

/** One tag for the card and the live hall. Both sides must pass the live session id. */
export function hallFlightTag(sessionId: string) {
  return `hall-${sessionId}`;
}

/** Picks the hall hero image for a sitting or meeting card. */
export function hallImageSource(
  bodyCode?: string | null,
  sittingKind?: string | null,
  venueLabel?: string | null,
): ImageSourcePropType {
  const venue = normalizeVenueLabel(venueLabel);
  const hit = VENUE_KEYS.find((row) => row.match(venue));
  if (hit) return hit.image;

  const code = (bodyCode ?? '').toLowerCase();
  if (sittingKind === 'hearing') return committeeHall;
  if (code.includes('bureau')) return bureauHall;
  if (code.includes('plenary') || code === 'ap') return grandHall;
  if (code.includes('committee') || code.startsWith('c') || code.includes('comm')) return committeeHall;
  return grandHall;
}