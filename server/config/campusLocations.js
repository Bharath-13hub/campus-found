/**
 * Configurable campus buildings, zones, aliases, and nearby equivalences.
 * Used by Smart Location Matching on both server and client.
 */
export const DEFAULT_CAMPUS_LOCATIONS = [
  {
    id: 'main-library',
    name: 'Main Library (Memorial Hall)',
    zone: 'Academic Core',
    aliases: ['library', 'memorial library', 'main lib', 'study hall', 'reading room', '2nd floor quiet zone'],
    nearby: ['student-union', 'science-center', 'quad']
  },
  {
    id: 'student-union',
    name: 'Student Union & Dining Commons',
    zone: 'Central Campus',
    aliases: ['union', 'sub', 'student center', 'cafeteria', 'dining hall', 'food court', 'campus bookstore'],
    nearby: ['main-library', 'quad', 'recreation-center']
  },
  {
    id: 'science-center',
    name: 'STEM & Science Center',
    zone: 'North Academic',
    aliases: ['science building', 'stem hall', 'chem lab', 'physics wing', 'bio building', 'lecture hall b'],
    nearby: ['main-library', 'engineering-hall']
  },
  {
    id: 'engineering-hall',
    name: 'Engineering & Innovation Hall',
    zone: 'North Academic',
    aliases: ['engineering', 'eng building', 'maker lab', 'cs lab', 'computer lab', 'robotics studio'],
    nearby: ['science-center', 'north-parking']
  },
  {
    id: 'quad',
    name: 'Central Campus Quad',
    zone: 'Central Campus',
    aliases: ['the quad', 'main lawn', 'courtyard', 'fountain plaza', 'campus green'],
    nearby: ['main-library', 'student-union', 'arts-pavilion']
  },
  {
    id: 'recreation-center',
    name: 'Campus Recreation & Gym',
    zone: 'Athletics & Wellness',
    aliases: ['rec center', 'gym', 'fitness center', 'locker room', 'basketball court', 'pool'],
    nearby: ['student-union', 'west-dorms']
  },
  {
    id: 'arts-pavilion',
    name: 'Fine Arts & Humanities Pavilion',
    zone: 'South Academic',
    aliases: ['arts building', 'music hall', 'auditorium', 'theater', 'humanities'],
    nearby: ['quad', 'east-dorms']
  },
  {
    id: 'west-dorms',
    name: 'West Residence Halls (Oak & Cedar)',
    zone: 'Residential West',
    aliases: ['west dorms', 'oak hall', 'cedar hall', 'freshman dorms', 'west lounge'],
    nearby: ['recreation-center', 'shuttle-stop']
  },
  {
    id: 'east-dorms',
    name: 'East Residence Halls (Maple & Pine)',
    zone: 'Residential East',
    aliases: ['east dorms', 'maple hall', 'pine hall', 'upperclassmen housing'],
    nearby: ['arts-pavilion', 'shuttle-stop']
  },
  {
    id: 'shuttle-stop',
    name: 'Campus Transit & Shuttle Hub',
    zone: 'Perimeter Transit',
    aliases: ['bus stop', 'shuttle stop', 'transit hub', 'campus bus', 'north parking', 'parking deck'],
    nearby: ['west-dorms', 'east-dorms', 'engineering-hall']
  }
];

export function normalizeText(str = '') {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Resolves a free-text campus location or locationId to a canonical location object.
 */
export function resolveCampusLocation(inputLocation, locations = DEFAULT_CAMPUS_LOCATIONS) {
  if (!inputLocation) return null;
  const raw = String(inputLocation).trim();
  const norm = normalizeText(raw);

  // 1. Direct ID match
  const byId = locations.find((loc) => loc.id === raw || loc.id === norm);
  if (byId) return { location: byId, matchType: 'exact_id' };

  // 2. Exact name or alias match
  for (const loc of locations) {
    if (normalizeText(loc.name) === norm) {
      return { location: loc, matchType: 'exact_name' };
    }
    if ((loc.aliases || []).some((a) => normalizeText(a) === norm)) {
      return { location: loc, matchType: 'alias' };
    }
  }

  // 3. Substring / token overlap against name and aliases
  let best = null;
  let bestOverlap = 0;
  const tokens = new Set(norm.split(' ').filter((t) => t.length > 2));

  for (const loc of locations) {
    const candidates = [loc.name, ...(loc.aliases || [])];
    for (const cand of candidates) {
      const candNorm = normalizeText(cand);
      if (norm.includes(candNorm) || candNorm.includes(norm)) {
        return { location: loc, matchType: 'partial_alias' };
      }
      const candTokens = candNorm.split(' ').filter((t) => t.length > 2);
      const overlap = candTokens.filter((t) => tokens.has(t)).length;
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        best = loc;
      }
    }
  }

  if (best && bestOverlap > 0) {
    return { location: best, matchType: 'token_overlap' };
  }

  return null;
}

/**
 * Compares two campus locations (or IDs + free-text labels) and returns a 0..1 score + explanation.
 */
export function compareCampusLocations(locA, locB, locations = DEFAULT_CAMPUS_LOCATIONS) {
  const resA = resolveCampusLocation(locA, locations);
  const resB = resolveCampusLocation(locB, locations);

  if (resA && resB) {
    if (resA.location.id === resB.location.id) {
      return {
        score: 1.0,
        relation: 'same_building',
        label: `Same/equivalent location (${resA.location.name})`
      };
    }
    if ((resA.location.nearby || []).includes(resB.location.id)) {
      return {
        score: 0.72,
        relation: 'nearby_building',
        label: `Nearby campus buildings (${resA.location.name} & ${resB.location.name})`
      };
    }
    if (resA.location.zone === resB.location.zone) {
      return {
        score: 0.55,
        relation: 'same_zone',
        label: `Same campus zone (${resA.location.zone})`
      };
    }
    return {
      score: 0.2,
      relation: 'different_zone',
      label: `Different campus areas (${resA.location.zone} vs ${resB.location.zone})`
    };
  }

  // Fallback string similarity for unrecognized custom spots
  const normA = normalizeText(locA);
  const normB = normalizeText(locB);
  if (!normA || !normB) {
    return { score: 0.25, relation: 'unknown', label: 'Location details incomplete' };
  }
  if (normA === normB || normA.includes(normB) || normB.includes(normA)) {
    return { score: 0.9, relation: 'text_match', label: `Matching location text ("${locA}")` };
  }

  const tokensA = new Set(normA.split(' ').filter((w) => w.length > 2));
  const tokensB = new Set(normB.split(' ').filter((w) => w.length > 2));
  const shared = [...tokensA].filter((t) => tokensB.has(t));
  if (shared.length > 0) {
    return {
      score: 0.55,
      relation: 'partial_text',
      label: `Shared location terms (${shared.join(', ')})`
    };
  }

  return {
    score: 0.15,
    relation: 'distant',
    label: 'Locations do not appear nearby'
  };
}
