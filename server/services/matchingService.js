import { env } from '../config/env.js';
import { compareCampusLocations, normalizeText } from '../config/campusLocations.js';
import { dataStore } from './dataStore.js';
import { sendUserNotification } from './notificationService.js';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'near', 'from', 'that', 'this', 'have', 'lost', 'found',
  'item', 'inside', 'around', 'campus', 'student', 'please', 'color', 'brand'
]);

function tokenize(text = '') {
  return new Set(
    normalizeText(text)
      .split(' ')
      .filter((t) => t.length >= 2 && !STOP_WORDS.has(t))
  );
}

function scoreTextAndAttributes(reportA, reportB) {
  const tokensA = tokenize(
    `${reportA.title} ${reportA.description} ${reportA.color} ${reportA.brand} ${reportA.distinctiveFeatures}`
  );
  const tokensB = tokenize(
    `${reportB.title} ${reportB.description} ${reportB.color} ${reportB.brand} ${reportB.distinctiveFeatures}`
  );

  if (tokensA.size === 0 || tokensB.size === 0) {
    return { points: 5, shared: [] };
  }

  const shared = [...tokensA].filter((t) => tokensB.has(t));
  const unionSize = new Set([...tokensA, ...tokensB]).size;
  const jaccard = unionSize > 0 ? shared.length / unionSize : 0;

  let points = Math.round(Math.min(27, jaccard * 65 + shared.length * 2.2));

  // Bonus for explicit color or brand agreement
  if (
    reportA.brand &&
    reportB.brand &&
    normalizeText(reportA.brand) === normalizeText(reportB.brand)
  ) {
    points = Math.min(35, points + 5);
  }
  if (
    reportA.color &&
    reportB.color &&
    (normalizeText(reportA.color).includes(normalizeText(reportB.color)) ||
      normalizeText(reportB.color).includes(normalizeText(reportA.color)))
  ) {
    points = Math.min(35, points + 4);
  }

  return { points: Math.min(35, points), shared: shared.slice(0, 6) };
}

/**
 * Smart Date Matching: compares lost vs found dates against configurable window.
 */
export function evaluateDateWindow(lostDateStr, foundDateStr, windowDays = env.matchDateWindowDays) {
  const lostMs = Date.parse(lostDateStr);
  const foundMs = Date.parse(foundDateStr);
  if (Number.isNaN(lostMs) || Number.isNaN(foundMs)) {
    return { points: 4, diffDays: null, withinWindow: true, label: 'Date could not be compared accurately' };
  }

  const signedDays = Math.round((foundMs - lostMs) / 86400000); // positive = found after lost
  const absDays = Math.abs(signedDays);

  if (signedDays < -2) {
    return {
      points: 1,
      diffDays: absDays,
      withinWindow: false,
      label: `Found date is ${absDays} days BEFORE reported lost date (unlikely timeline)`
    };
  }

  if (absDays > windowDays) {
    return {
      points: 1,
      diffDays: absDays,
      withinWindow: false,
      label: `Dates are ${absDays} days apart (outside ${windowDays}-day match window)`
    };
  }

  let points = 6;
  if (absDays <= 1) points = 15;
  else if (absDays <= 3) points = 12;
  else if (absDays <= 7) points = 9;

  return {
    points,
    diffDays: absDays,
    withinWindow: true,
    label:
      absDays === 0
        ? 'Same day report (strong date alignment)'
        : `${absDays} day${absDays === 1 ? '' : 's'} apart (within ${windowDays}-day window)`
  };
}

export function computePairMatch(lostReport, foundReport, campusLocations) {
  // 1. Category (0 - 25)
  const sameCategory = lostReport.category === foundReport.category;
  const catPoints = sameCategory ? 25 : 6;

  // 2. Description & Attributes (0 - 35)
  const textEval = scoreTextAndAttributes(lostReport, foundReport);

  // 3. Smart Location (0 - 25)
  const locA = lostReport.locationId || lostReport.locationText;
  const locB = foundReport.locationId || foundReport.locationText;
  const locEval = compareCampusLocations(locA, locB, campusLocations);
  const locPoints = Math.round(locEval.score * 25);

  // 4. Smart Date Window (0 - 15)
  const dateEval = evaluateDateWindow(lostReport.incidentDate, foundReport.incidentDate);

  const totalScore = Math.max(0, Math.min(100, catPoints + textEval.points + locPoints + dateEval.points));

  let confidenceLabel = 'Low';
  if (totalScore >= 75) confidenceLabel = 'High';
  else if (totalScore >= 55) confidenceLabel = 'Medium';

  const factors = [
    {
      name: 'Category & Type',
      points: catPoints,
      max: 25,
      detail: sameCategory
        ? `Both categorized under ${lostReport.category}`
        : `Different categories (${lostReport.category} vs ${foundReport.category})`
    },
    {
      name: 'Description & Attributes',
      points: textEval.points,
      max: 35,
      detail: textEval.shared.length
        ? `Shared keywords/attributes: ${textEval.shared.join(', ')}`
        : 'Limited keyword overlap'
    },
    {
      name: 'Smart Location',
      points: locPoints,
      max: 25,
      detail: locEval.label
    },
    {
      name: 'Smart Date Window',
      points: dateEval.points,
      max: 15,
      detail: dateEval.label
    }
  ];

  const explanation = [
    sameCategory ? `Matching category (${lostReport.category})` : 'Cross-category check',
    locEval.label,
    dateEval.label,
    textEval.shared.length ? `shared terms: ${textEval.shared.join(', ')}` : null
  ]
    .filter(Boolean)
    .join(' • ');

  return {
    lostReportId: lostReport.id,
    foundReportId: foundReport.id,
    participantIds: Array.from(new Set([lostReport.ownerId, foundReport.ownerId])),
    score: totalScore,
    confidenceLabel,
    explanation,
    factors,
    dateWithinWindow: dateEval.withinWindow,
    disclaimer: 'AI Match Suggestion — requires human verification before approving a claim.'
  };
}

/**
 * Runs Smart AI Matching for a newly created or updated report against opposite-type active reports.
 * Never automatically marks an item as recovered.
 */
export async function runMatchingForReport(targetReport) {
  if (!targetReport || ['recovered', 'archived'].includes(targetReport.status)) {
    return [];
  }

  const allReports = await dataStore.listReports({ includeArchived: false });
  const campusLocations = await dataStore.listCampusLocations();

  const oppositeType = targetReport.type === 'lost' ? 'found' : 'lost';
  const candidates = allReports.filter(
    (r) => r.type === oppositeType && !['recovered', 'archived'].includes(r.status)
  );

  const createdOrUpdated = [];

  for (const candidate of candidates) {
    const lostReport = targetReport.type === 'lost' ? targetReport : candidate;
    const foundReport = targetReport.type === 'found' ? targetReport : candidate;

    const scored = computePairMatch(lostReport, foundReport, campusLocations);
    if (scored.score < env.matchMinConfidenceScore) continue;

    const saved = await dataStore.upsertMatchSuggestion({
      ...scored,
      status: 'suggested'
    });
    createdOrUpdated.push(saved);

    // Move report status from 'reported' to 'possible_match' (never auto-recover)
    if (lostReport.status === 'reported') {
      await dataStore.updateReport(lostReport.id, { status: 'possible_match' });
    }
    if (foundReport.status === 'reported') {
      await dataStore.updateReport(foundReport.id, { status: 'possible_match' });
    }

    // Notify both owners if distinct
    await sendUserNotification({
      userId: lostReport.ownerId,
      type: 'match_alert',
      title: `${scored.confidenceLabel}-Confidence Match Suggestion (${scored.score}%)`,
      message: `Found report "${foundReport.title}" may match your lost item "${lostReport.title}". Review the comparison and submit a private claim if it is yours.`,
      relatedReportId: foundReport.id
    });

    if (foundReport.ownerId !== lostReport.ownerId) {
      await sendUserNotification({
        userId: foundReport.ownerId,
        type: 'match_alert',
        title: `Possible Owner Match (${scored.score}%)`,
        message: `A lost-item report ("${lostReport.title}") may match the item you found ("${foundReport.title}").`,
        relatedReportId: lostReport.id
      });
    }
  }

  return createdOrUpdated.sort((a, b) => b.score - a.score);
}
