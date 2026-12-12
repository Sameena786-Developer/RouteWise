/**
 * Deterministic natural-language parser for simple planner commands.
 * It only extracts form input. It never calculates routes or changes optimization results.
 */

const VEHICLE_RULES = [
  { pattern: /\bwalk(?:ing)?\b|\bon foot\b|\bpedestrian\b/i, value: 'WALKING' },
  { pattern: /\bbike\b|\bmotorcycle\b|\bmotorbike\b|\bscooter\b|\btwo[-\s]?wheeler\b/i, value: 'MOTORCYCLE' },
  { pattern: /\bvan\b|\btruck\b|\bminivan\b/i, value: 'VAN' },
  { pattern: /\bcar\b|\bdrive\b|\bdriving\b|\bsedan\b|\bsuv\b/i, value: 'CAR' },
];

const PRIORITY_RULES = [
  {
    pattern:
      /\bmin(?:imum)?\s+(?:fuel|petrol|diesel)\b|\bfuel(?:[-\s]?efficient)?\b|\bpetrol\b|\bdiesel\b|\bsave\s+fuel\b/i,
    value: 'MIN_FUEL',
  },
  {
    pattern:
      /\bmin(?:imum)?\s+cost\b|\bcost(?:[-\s]?efficient)?\b|\bcheap(?:est)?\b|\bbudget\b|\bexpense\b/i,
    value: 'MIN_COST',
  },
  { pattern: /\bbalance[d]?\b/i, value: 'BALANCED' },
  {
    pattern:
      /\bshortest\b|\bmin(?:imum)?\s+distance\b|\bless\s+distance\b|\bdistance\b/i,
    value: 'MIN_DISTANCE',
  },
  {
    pattern:
      /\bfastest\b|\bquickest\b|\bmin(?:imum)?\s+time\b|\bless\s+time\b|\bshortest\s+time\b|\btime\b/i,
    value: 'MIN_TIME',
  },
];

const LEADING_NOISE =
  /^(?:please\s+)?(?:(?:add|plan|create|make|optimize|optimise|build|navigate|route|start|begin|go|deliver|drive|show|find|calculate|compute)\b(?:\s+(?:me|us|a|an|the|my|our|route|trip|journey|delivery|car|bike|motorcycle|motorbike|scooter|van|truck|walking|walk|foot))*\s*)/i;

const TRAILING_VEHICLE =
  /\s+(?:by|using|with|via)\s+(?:car|bike|motorcycle|motorbike|scooter|van|truck|walking|walk|foot)\b.*$/i;

const TRAILING_PRIORITY =
  /\s+(?:using|with|for)?\s*(?:the\s+)?(?:(?:min(?:imum)?|max(?:imum)?)\s+(?:travel\s+)?(?:time|distance|fuel(?:\s+consumption|\s+cost)?|cost)|fastest|quickest|shortest|cheapest|balanced|fuel[-\s]?efficient|cost[-\s]?efficient)\b.*$/i;

// A clause that only names an optimization preference is not a stop.
const PREFERENCE_ONLY =
  /^(?:for\s+)?(?:the\s+)?(?:(?:min(?:imum)?|max(?:imum)?)\s+(?:travel\s+)?(?:time|distance|fuel(?:\s+consumption|\s+cost)?|cost)|fastest|quickest|shortest|cheapest|balanced|fuel[-\s]?efficient|cost[-\s]?efficient)\b/i;

const STOP_PREFIX = /^(?:to|then|and\s+then|stop\s+at|stop|deliver\s+to|drop\s+at|go\s+to|visit)\s+/i;

const SPLIT_PATTERN = /\s*(?:,|;|\band\b|\bthen\b)\s*/i;
const CLAUSE_SPLIT = /\s*(?:,|;|[.!?]+|\band\b|\bthen\b)\s*/i;

const REMOVE_LAST = /\b(?:remove|delete|drop|clear)\b.*\blast\b/i;
const OPTIMIZE_NOW =
  /\b(?:optimize|optimise)\b|\b(?:find|calculate|compute|get|show)\b.*\b(?:route|fastest|cheapest|shortest|best|optimal)\b/i;

const NOISE_WORDS = new Set([
  'the', 'my', 'our', 'this', 'a', 'an', 'please', 'now',
  'route', 'trip', 'journey', 'plan', 'delivery',
  'fastest', 'quickest', 'shortest', 'cheapest', 'best', 'optimal', 'balanced',
  'optimize', 'optimise', 'destination', 'destinations', 'stop', 'stops', 'place', 'places',
  'walk', 'walking', 'car', 'bike', 'van', 'drive', 'driving',
]);

function detectVehicle(text) {
  const match = VEHICLE_RULES.find((rule) => rule.pattern.test(text));
  return match?.value ?? null;
}

function detectPriority(text) {
  const match = PRIORITY_RULES.find((rule) => rule.pattern.test(text));
  return match?.value ?? null;
}

function detectIntent(text) {
  if (REMOVE_LAST.test(text)) {
    return 'REMOVE_LAST';
  }
  if (OPTIMIZE_NOW.test(text)) {
    return 'OPTIMIZE';
  }
  return null;
}

function cleanText(text) {
  return text
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/g, '')
    .trim();
}

function isNoiseStop(text) {
  const words = text
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) {
    return true;
  }
  return words.every((word) => NOISE_WORDS.has(word));
}

function splitAtFirstTo(text) {
  const match = /\s+to\s+/i.exec(text);
  if (!match) {
    return null;
  }
  return {
    before: text.slice(0, match.index).trim(),
    after: text.slice(match.index + match[0].length).trim(),
  };
}

function splitStops(text) {
  if (!text) {
    return [];
  }
  const parts = text
    .split(SPLIT_PATTERN)
    .map((part) => cleanText(part).replace(STOP_PREFIX, '').trim())
    .filter((part) => part && !isNoiseStop(part));

  const seen = new Set();
  const unique = [];
  for (const part of parts) {
    const key = part.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(part);
    }
  }
  return unique;
}

/**
 * Reads one clause, such as "Start from Davangere", "Add Harihar" or
 * "Find the fastest route". A sentence boundary is a clause boundary.
 */
function parseClause(clause) {
  let text = clause
    .replace(LEADING_NOISE, '')
    .replace(STOP_PREFIX, '')
    .trim();
  if (!text || isNoiseStop(text)) {
    return null;
  }

  // Remove a preference phrase, but keep any place that follows it.
  const preference = PREFERENCE_ONLY.exec(text);
  if (preference) {
    text = text
      .slice(preference[0].length)
      .replace(/^\s*(?:route|path|way|to)\b\s*/i, '')
      .trim();
    if (!text || isNoiseStop(text)) {
      return null;
    }
  }

  const fromMatch = /\bfrom\s+(.+)$/i.exec(text);
  if (fromMatch) {
    const rest = fromMatch[1].trim();
    const split = splitAtFirstTo(rest);
    if (split) {
      return { origin: split.before || null, stops: [split.after] };
    }
    return { origin: rest || null, stops: [] };
  }

  const split = splitAtFirstTo(text);
  if (split) {
    if (isNoiseStop(split.before)) {
      return { origin: null, stops: [split.after] };
    }
    return { origin: split.before || null, stops: [split.after] };
  }

  return { origin: null, stops: [text] };
}

/**
 * Parses a spoken or typed planner command into form field candidates.
 *
 * @returns {{
 *   intent: 'OPTIMIZE'|'REMOVE_LAST'|null,
 *   vehicleType: string|null,
 *   priority: string|null,
 *   originText: string|null,
 *   destinationTexts: string[],
 *   raw: string
 * }}
 */
export function parsePlannerCommand(input) {
  const raw = cleanText(String(input ?? ''));
  if (!raw) {
    return {
      intent: null,
      vehicleType: null,
      priority: null,
      originText: null,
      destinationTexts: [],
      raw,
    };
  }

  const vehicleType = detectVehicle(raw);
  const priority = detectPriority(raw);
  const intent = detectIntent(raw);

  if (intent === 'REMOVE_LAST') {
    return {
      intent,
      vehicleType,
      priority,
      originText: null,
      destinationTexts: [],
      raw,
    };
  }

  const working = raw
    .replace(TRAILING_VEHICLE, '')
    .replace(TRAILING_PRIORITY, '')
    .replace(/[.!?]+/g, ',')
    .trim();

  let originText = null;
  const stopTexts = [];

  // A command can span several sentences. Each clause sets one field.
  for (const clause of working.split(CLAUSE_SPLIT)) {
    const result = parseClause(clause);
    if (!result) {
      continue;
    }
    if (!originText && result.origin) {
      originText = result.origin;
    }
    stopTexts.push(...result.stops);
  }

  const seen = new Set();
  const destinationTexts = [];
  for (const stopText of stopTexts) {
    const cleaned = cleanText(stopText).replace(STOP_PREFIX, '').trim();
    const key = cleaned.toLowerCase();
    if (!cleaned || isNoiseStop(cleaned) || key === originText?.toLowerCase() || seen.has(key)) {
      continue;
    }
    seen.add(key);
    destinationTexts.push(cleaned);
  }

  return {
    intent,
    vehicleType,
    priority,
    originText: originText || null,
    destinationTexts,
    raw,
  };
}
