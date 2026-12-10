import { env, isGeminiConfigured } from '../config/env.js';
import { ITEM_CATEGORIES } from '../middleware/validate.js';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

async function callGemini({ contents, systemInstruction, generationConfig = {} }) {
  if (!isGeminiConfigured) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const url = `${GEMINI_API_BASE}/${encodeURIComponent(env.geminiModel)}:generateContent`;

  const payload = {
    contents,
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 900,
      ...generationConfig
    }
  };

  if (systemInstruction) {
    payload.systemInstruction = {
      parts: [{ text: systemInstruction }]
    };
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': env.geminiApiKey
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 240)}`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('')
    .trim();

  if (!text) {
    throw new Error('Gemini API returned an empty response.');
  }
  return text;
}

function extractJsonBlock(text) {
  const cleaned = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

/**
 * Analyzes an uploaded item photo using Gemini multimodal API.
 * Returns editable suggestions only; never finalizes a report without student review.
 */
export async function analyzeItemImageWithAi({ buffer, mimeType, reportType = 'lost', userNotes = '' }) {
  if (!isGeminiConfigured) {
    return {
      configured: false,
      suggestedByAi: false,
      disclaimer:
        'Live AI image recognition requires GEMINI_API_KEY in the server .env file. Please enter item details manually.',
      suggestions: null
    };
  }

  const base64Data = buffer.toString('base64');
  const prompt = [
    `Analyze this photo of a ${reportType} campus belonging for a student lost-and-found form.`,
    `Choose category strictly from: ${ITEM_CATEGORIES.join(', ')}.`,
    userNotes ? `Student note: "${userNotes}"` : '',
    `Return ONLY valid JSON with keys:`,
    `{`,
    `  "itemType": "short item noun e.g. Wireless Headphones",`,
    `  "suggestedTitle": "concise 4-8 word title",`,
    `  "category": "one category from the allowed list",`,
    `  "color": "primary color(s)",`,
    `  "brand": "visible brand or empty string if uncertain",`,
    `  "distinctiveFeatures": ["short observable detail 1", "detail 2"],`,
    `  "suggestedDescription": "2-sentence neutral description of visible details only",`,
    `  "confidenceNote": "brief note on visibility/uncertainty"`,
    `}`,
    `Do not invent unreadable serial numbers or hidden contents.`
  ]
    .filter(Boolean)
    .join('\n');

  const rawText = await callGemini({
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType,
              data: base64Data
            }
          }
        ]
      }
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.2
    }
  });

  const parsed = extractJsonBlock(rawText);
  const safeCategory = ITEM_CATEGORIES.includes(parsed.category) ? parsed.category : 'Other';

  return {
    configured: true,
    suggestedByAi: true,
    disclaimer: 'AI-generated suggestions — please review and edit before submitting your report.',
    suggestions: {
      itemType: String(parsed.itemType || '').slice(0, 60),
      suggestedTitle: String(parsed.suggestedTitle || '').slice(0, 110),
      category: safeCategory,
      color: String(parsed.color || '').slice(0, 50),
      brand: String(parsed.brand || '').slice(0, 60),
      distinctiveFeatures: Array.isArray(parsed.distinctiveFeatures)
        ? parsed.distinctiveFeatures.slice(0, 6).map((x) => String(x).slice(0, 80))
        : [],
      suggestedDescription: String(parsed.suggestedDescription || '').slice(0, 500),
      confidenceNote: String(parsed.confidenceNote || 'Based on visible photo attributes.').slice(0, 200)
    }
  };
}

/**
 * Natural-language campus assistant scoped strictly to what the current user is allowed to access.
 */
export async function chatWithCampusAssistant({ message, user, accessibleContext }) {
  if (!isGeminiConfigured) {
    // Honest rule-based local search fallback when Gemini API key is not configured
    const q = message.toLowerCase();
    const keywords = q
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !['lost', 'found', 'item', 'where', 'how', 'can', 'find', 'the', 'my'].includes(w));

    const matchingReports = (accessibleContext.publicReports || [])
      .filter((r) => {
        const hay = `${r.title} ${r.category} ${r.description} ${r.locationText} ${r.color} ${r.brand}`.toLowerCase();
        return keywords.length === 0 || keywords.some((k) => hay.includes(k));
      })
      .slice(0, 5);

    const howToHint = q.includes('claim')
      ? 'To submit a private claim, open an item detail page and click "Submit Private Claim" with identifying details not shown publicly.'
      : q.includes('report')
      ? 'Use "Report Lost" or "Report Found" in the top navigation to submit an item with location, date, and optional photo.'
      : 'You can browse all reports in Search & Browse or filter by category and campus location.';

    const summaryLines = matchingReports.length
      ? matchingReports.map((r) => `• [${r.type.toUpperCase()}] ${r.title} (${r.locationText}, ${r.incidentDate}) — Status: ${r.status}`).join('\n')
      : 'No matching public reports found for those keywords.';

    return {
      configured: false,
      mode: 'local_search_fallback',
      reply: `${howToHint}\n\nMatching accessible reports:\n${summaryLines}\n\n(Note: Live Gemini conversational AI is disabled until GEMINI_API_KEY is configured on the server.)`,
      referencedReportIds: matchingReports.map((r) => r.id)
    };
  }

  const systemInstruction = [
    'You are CampusGuide AI, the helpful assistant for the CampusFound student lost-and-found platform.',
    'STRICT SECURITY & PRIVACY RULES:',
    '1. Answer ONLY using the accessible context provided below and general platform usage instructions.',
    '2. NEVER invent reports, match scores, or claim statuses not present in the context.',
    '3. NEVER reveal private contact details, verification answers, or internal admin notes.',
    '4. Always describe AI matches and photo tags as suggestions requiring human verification.',
    '5. Keep answers concise, clear, and student-friendly.',
    '',
    'Platform workflow summary:',
    '- Students can Report Lost or Report Found items, upload photos for optional AI attribute suggestions, search reports, receive match alerts, submit Private Claims with hidden ownership details, and track recovery states: reported -> possible_match -> claim_submitted -> verification_pending -> ready_for_return -> recovered.',
    '- Administrators review reports, verify private claims, update recovery statuses, and inspect aggregate analytics.'
  ].join('\n');

  const prompt = [
    `Current user: ${user ? `${user.displayName} (role: ${user.role})` : 'Guest (public read access only)'}`,
    `Accessible Context JSON:\n${JSON.stringify(accessibleContext)}`,
    `\nUser Question: ${message}`
  ].join('\n\n');

  const reply = await callGemini({
    systemInstruction,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.3, maxOutputTokens: 600 }
  });

  return {
    configured: true,
    mode: 'gemini',
    reply,
    referencedReportIds: []
  };
}
