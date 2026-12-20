/**
 * Pebble Natural-Language Event Parser
 * ─────────────────────────────────────
 * Pure function module. No UI, storage, navigation, or alarm creation.
 * No external dependencies.
 *
 * Entry point:
 *   parseText(rawText, referenceDate) → EventObject[]
 *
 * EventObject shape:
 * {
 *   name:                  string,          // extracted event name
 *   date:                  string | null,   // ISO date string "YYYY-MM-DD", or null
 *   time:                  string | null,   // 24-h "HH:MM", or null (actual event/deadline time)
 *   ambiguous:             boolean,         // true if date/time interpretation is uncertain
 *   missingInfo:           string[],        // list of fields that could not be determined
 *   category:              'presence' | 'deadline' | null, // classified event intent
 *   reminderOffsetMinutes: number | null,   // 30 (presence), 15 (deadline), or null
 *   reminderTime:          string | null,   // 24-h "HH:MM" advance reminder time, or null
 * }
 */

// ─── Utilities ────────────────────────────────────────────────────────────────

/**
 * Format a Date object to an ISO date string "YYYY-MM-DD".
 * @param {Date} d
 * @returns {string}
 */
function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Format hours and minutes to a 24-hour "HH:MM" string.
 * @param {number} h
 * @param {number} min
 * @returns {string}
 */
function toHHMM(h, min) {
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/**
 * Subtract minutes from a 24-hour "HH:MM" time string.
 * Handles crossing midnight cleanly (e.g. "00:15" - 30 min -> "23:45").
 * Never modifies the original date.
 *
 * @param {string} timeStr - "HH:MM"
 * @param {number} minutesToSubtract
 * @returns {string | null} - "HH:MM"
 */
export function subtractMinutesFromTime(timeStr, minutesToSubtract) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const parts = timeStr.split(':');
  if (parts.length !== 2) return null;

  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(m)) return null;

  const totalMinutes = h * 60 + m - minutesToSubtract;
  // Non-negative modulo for 24 hours (1440 minutes)
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;

  const newH = Math.floor(wrapped / 60);
  const newM = wrapped % 60;
  return toHHMM(newH, newM);
}

// ─── Classification Engine ────────────────────────────────────────────────────

/**
 * Classify an event into 'presence', 'deadline', or null.
 *
 * Rules:
 * - 'presence': 30 min advance. User needs to go somewhere, travel, attend, or be physically present.
 * - 'deadline': 15 min advance. User needs to complete, submit, pay, send, upload, or finish an action.
 * - null: Event's nature cannot be confidently classified.
 *
 * Context-aware: Prioritises the user's primary action.
 * (e.g., "meeting with professor at college" -> presence, while "submit meeting notes" -> deadline).
 *
 * @param {string} fullClause - original clause before token removal
 * @param {string} eventName  - cleaned event name
 * @returns {'presence' | 'deadline' | null}
 */
export function classifyEvent(fullClause, eventName) {
  const text = `${fullClause || ''} ${eventName || ''}`.toLowerCase();
  const name = (eventName || '').trim().toLowerCase();

  // 1. DEADLINE / COMPLETION ACTIONS
  // Prioritised when the primary action verb or intent is a submission/payment/completion
  // "submission" used only as a time-reference for something else ("after
  // submission I'll have snacks" is about the snacks, not a task) should
  // never trigger the deadline patterns below.
  const submissionIsJustATimeMarker = /\b(?:after|before)\s+(?:my\s+|the\s+|a\s+)?submissions?\b/i.test(text);

  const isDeadlineAction =
    // Name starts with or is centered on a deadline action verb:
    (/^(?:submit|submitting|submissions?)\b/i.test(name) ? !submissionIsJustATimeMarker :
      /^(?:hand\s+in|turn\s+in|upload|uploading|file|filing|pay|paying|payment|send|sending|email|emailing|finish|finishing|complete|completing)\b/i.test(name)) ||
    // Clause contains explicit submission/turn-in/upload actions (plural included —
    // "I have some submissions to make" should count just as much as "submit the form"):
    (/\b(?:submit|submitting|submissions?|hand\s+in|turn\s+in|upload|uploading)\b/i.test(text) &&
      !submissionIsJustATimeMarker) ||
    // Financial payment deadlines:
    /\b(?:pay|paying|payment)\s+(?:[\w]+\s+){0,2}?(?:bill|bills|rent|fee|fees|tax|taxes|fine|dues|invoice)\b/i.test(text) ||
    // Document sending/submission:
    /\b(?:send|sending|email|emailing)\s+(?:[\w]+\s+){0,2}?(?:documents?|files?|report|forms?|application|assignment|notes?|invoice|slides)\b/i.test(text) ||
    // Completion of tasks/applications:
    /\b(?:complete|completing|finish|finishing)\s+(?:[\w]+\s+){0,2}?(?:application|form|assignment|report|paper|project|slides|homework)\b/i.test(text) ||
    // Explicit deadline terminology:
    /\b(?:due|deadline)\b/i.test(text) ||
    // Remote/online meetings — nothing to travel to, just join from where you
    // already are, so they get the same short (15 min) buffer as a deadline
    // rather than the "leave the house" 30-minute one:
    /\b(?:online|virtual|video|zoom|teams|google\s+meet)\s+(?:meet(?:ing)?|call|session)\b/i.test(text) ||
    /\b(?:video\s*call|conference\s*call|phone\s*call)\b/i.test(text);

  if (isDeadlineAction) {
    return 'deadline';
  }

  // 2. PRESENCE / TRAVEL / PHYSICAL ATTENDANCE
  // User needs to go somewhere, travel, attend, or be physically present.
  const isPresence =
    // Movement / travel / physical attendance verbs:
    /\b(?:go(?:ing)?\s+to|reach(?:ing)?|head(?:ing)?\s+to|leave\s+for|leaving\s+for|travel(?:l?ing)?\s+to|commute\s+to|drive\s+to|walk\s+to|attend(?:ing)?|catch(?:ing)?\s+(?:a\s+)?(?:flight|train|bus)|flight\s+to|train\s+to|bus\s+to)\b/i.test(text) ||
    // Medical / healthcare / scheduled appointments:
    /\b(?:dentist|doctor|orthodontist|therapist|physio(?:therapist)?|pediatrician|clinic|hospital|appointments?|checkups?)\b/i.test(text) ||
    // Physical venues of study / work / exercise / transit:
    /\b(?:college|university|campus|school|office|workplace|gym|pool|studio|airport|station|salon|barber|lab|library)\b/i.test(text) ||
    // Scheduled in-person classes, coaching, practice, sports/skill sessions, exams:
    /\b(?:class|classes|lesson|lessons|training|practice|coaching|rehearsal|tutoring|sessions?|swimming|yoga|pilates|dance|exams?)\b/i.test(text) ||
    // Physical attendance gatherings & events:
    /\b(?:interview|conference|seminar|lecture|workshop|ceremony|wedding|concert|party|presentation|shift|flight)\b/i.test(text) ||
    // Meetings (person-to-person attendance):
    /\bmeeting\b/i.test(text) ||
    // Dining / social gatherings with someone or at a venue:
    /\b(?:lunch|dinner|breakfast|brunch|coffee|drinks)\s+(?:with|at)\b/i.test(text);

  if (isPresence) {
    return 'presence';
  }

  // 3. Unclear / cannot be confidently classified -> null (never invent missing category)
  return null;
}

// ─── Non-Actionable Routine Detection ──────────────────────────────────────────

/**
 * Mundane personal-care/routine phrases that should never be turned into a
 * reminder, even when they carry a time (e.g. "I'll take a bath at 8 a.m.").
 * Only consulted when classifyEvent() could not confidently assign
 * presence/deadline, so a real task like "submit bath renovation invoice"
 * is never affected — its deadline classification takes priority.
 */
const ROUTINE_NON_ACTIONABLE_PATTERNS = [
  /\bbath(?:e|ing)?\b/i,
  /\bshower(?:ing)?\b/i,
  /\bbrush(?:ing)?\s+(?:my\s+|his\s+|her\s+|their\s+|our\s+)?teeth\b/i,
  /\bfloss(?:ing)?\b/i,
  /\bshav(?:e|ing)\b/i,
  /\bnap(?:ping)?\b/i,
  /\bsleep(?:ing)?\b/i,
  /\brelax(?:ing)?\b/i,
  /\bmeditat(?:e|ing|ion)\b/i,
  /\bstretch(?:ing)?\b/i,
  /\bskincare\b/i,
  /\bmoisturi[sz](?:e|ing)\b/i,
  /\bscroll(?:ing)?\s+(?:through\s+)?(?:my\s+)?phone\b/i,
  /\bwatch(?:ing)?\s+(?:tv|television|netflix|a\s+movie|a\s+show)\b/i,
  /\bsnacks?\b/i,
  // Vague transitional filler, not a schedulable task on its own. Gated by
  // the same short-name check as everything above, so this never swallows a
  // longer clause that happens to mention "back" in passing.
  /\b(?:come|go|get|be)\s+back\b/i,
];

function isNonActionableRoutine(text) {
  const t = (text || '').toLowerCase();
  return ROUTINE_NON_ACTIONABLE_PATTERNS.some(re => re.test(t));
}

/**
 * Strip standalone speech filler words ("um", "uh", "erm"…) that speech
 * recognition often leaves in the transcript. Run once on the whole raw
 * text before clause splitting.
 */
function stripFillerWords(text) {
  return text
    .replace(/\b(?:um+|uh+|erm+|hm+|mm+)\b/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Spoken number words for times ("my class is at eight", "nine thirty").
 * Speech recognition sometimes spells these out instead of using digits,
 * which the time patterns below otherwise can't read at all. Only converted
 * right after a time preposition (or "is"/"was") to avoid rewriting unrelated
 * numbers elsewhere in the sentence.
 */
const HOUR_WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};
const MINUTE_WORDS = { oh: 0, zero: 0, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50 };
const MINUTE_COMPOUNDS = {
  'twenty five': 25, 'twenty-five': 25,
  'thirty five': 35, 'thirty-five': 35,
  'forty five': 45, 'forty-five': 45,
  'fifty five': 55, 'fifty-five': 55,
};

function normalizeSpokenNumbers(text) {
  const prepAlt = [...TIME_PREPOSITIONS, 'is', 'was'].join('|');
  const hourAlt = Object.keys(HOUR_WORDS).join('|');
  const minuteCompoundAlt = Object.keys(MINUTE_COMPOUNDS).join('|').replace(/-/g, '[- ]');
  const minuteAlt = Object.keys(MINUTE_WORDS).join('|');

  let result = text;

  // "at nine forty-five" -> "at 9 45"
  result = result.replace(
    new RegExp(`\\b(${prepAlt})\\s+(${hourAlt})\\s+(${minuteCompoundAlt})\\b`, 'gi'),
    (m, prep, hourWord, minWord) => {
      const key = minWord.toLowerCase().replace(/[- ]/, ' ');
      const minutes = MINUTE_COMPOUNDS[key] ?? MINUTE_COMPOUNDS[key.replace(' ', '-')];
      return `${prep} ${HOUR_WORDS[hourWord.toLowerCase()]} ${String(minutes).padStart(2, '0')}`;
    }
  );

  // "at nine thirty" -> "at 9 30"
  result = result.replace(
    new RegExp(`\\b(${prepAlt})\\s+(${hourAlt})\\s+(${minuteAlt})\\b`, 'gi'),
    (m, prep, hourWord, minWord) => `${prep} ${HOUR_WORDS[hourWord.toLowerCase()]} ${String(MINUTE_WORDS[minWord.toLowerCase()]).padStart(2, '0')}`
  );

  // bare "at eight" / "is eight" -> "at 8"
  result = result.replace(
    new RegExp(`\\b(${prepAlt})\\s+(${hourAlt})\\b`, 'gi'),
    (m, prep, hourWord) => `${prep} ${HOUR_WORDS[hourWord.toLowerCase()]}`
  );

  return result;
}

// ─── Date Resolution ──────────────────────────────────────────────────────────

/**
 * Relative date keywords → offset from referenceDate (in days).
 * Keys are lowercase.
 */
const RELATIVE_DATE_OFFSETS = {
  'today':              0,
  'tonight':            0,
  'this evening':       0,
  'this morning':       0,
  'this afternoon':     0,
  'tomorrow':           1,
  'tomorrow morning':   1,
  'tomorrow afternoon': 1,
  'tomorrow evening':   1,
  'tomorrow night':     1,
  'tomorow':            1,
  'tommorow':           1,
  'tommorrow':          1,
  'tmrw':               1,
  'tmr':                1,
  'tmw':                1,
  'day after tomorrow': 2,
  'day after tmrw':     2,
  'overmorrow':         2,
};

/**
 * Day-of-week names → resolve to the *next* occurrence of that weekday
 * relative to referenceDate.
 */
const WEEKDAY_NAMES = [
  'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday',
];

const WEEKDAY_SHORT = [
  'sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat',
];

/**
 * Resolve a relative date expression (string) against a reference Date.
 * Returns an ISO date string or null if unrecognised.
 * @param {string} expr   – lower-cased, trimmed date phrase
 * @param {Date}   ref    – reference date (treat as "today")
 * @returns {{ date: string, ambiguous: boolean } | null}
 */
function resolveRelativeDate(expr, ref) {
  const e = expr.trim().toLowerCase();

  // 1. Check exact relative keywords
  for (const [keyword, offset] of Object.entries(RELATIVE_DATE_OFFSETS)) {
    if (e === keyword) {
      const d = new Date(ref);
      d.setDate(d.getDate() + offset);
      return { date: toISODate(d), ambiguous: false };
    }
  }

  // 2. "next <weekday>" or bare <weekday>
  const nextMatch = e.match(/^(?:next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|wed|thu|fri|sat)$/);
  if (nextMatch) {
    const dayName = nextMatch[1];
    const targetWd = WEEKDAY_NAMES.indexOf(dayName) !== -1
      ? WEEKDAY_NAMES.indexOf(dayName)
      : WEEKDAY_SHORT.indexOf(dayName);
    if (targetWd !== -1) {
      const d = new Date(ref);
      const currentWd = d.getDay();
      let diff = targetWd - currentWd;
      if (diff <= 0) diff += 7; // always forward
      d.setDate(d.getDate() + diff);
      return { date: toISODate(d), ambiguous: e.startsWith('next') ? false : true };
      // bare weekday is slightly ambiguous — could mean this week or next
    }
  }

  // 3. Explicit month/day patterns: "May 10", "10 May", "Nov 22"
  const MONTHS = [
    'january','february','march','april','may','june',
    'july','august','september','october','november','december',
    'jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec',
  ];
  const MONTH_MAP = {
    january:1,february:2,march:3,april:4,may:5,june:6,
    july:7,august:8,september:9,october:10,november:11,december:12,
    jan:1,feb:2,mar:3,apr:4,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12,
  };

  const mdMatch = e.match(/^(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)$/);
  const dmMatch = e.match(/^(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\s+(\d{1,2})$/);

  const dateMatch = mdMatch || dmMatch;
  if (dateMatch) {
    let monthStr, dayNum;
    if (mdMatch) { dayNum = parseInt(mdMatch[1], 10); monthStr = mdMatch[2]; }
    else          { monthStr = dmMatch[1]; dayNum = parseInt(dmMatch[2], 10); }
    const month = MONTH_MAP[monthStr];
    if (month && dayNum >= 1 && dayNum <= 31) {
      let year = ref.getFullYear();
      const candidate = new Date(year, month - 1, dayNum);
      // If the date has already passed this year, assume next year
      if (candidate < ref && toISODate(candidate) !== toISODate(ref)) {
        year += 1;
      }
      return { date: `${year}-${String(month).padStart(2,'0')}-${String(dayNum).padStart(2,'0')}`, ambiguous: false };
    }
  }

  return null;
}

/**
 * Default date for an event that never got one explicitly or by inheritance.
 * Assumes "today" unless a known event time has already passed today, in
 * which case it rolls to "tomorrow" — e.g. saying "gym at 6" at 8pm clearly
 * means tomorrow's 6, not one that already happened.
 * @param {string|null} time - resolved "HH:MM", or null if also unknown
 * @param {Date} now - actual current moment (not start-of-day)
 * @returns {string} ISO date
 */
function resolveDefaultDate(time, now) {
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!time) return toISODate(todayStart);

  const [h, m] = time.split(':').map(Number);
  const eventMinutes = h * 60 + m;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  if (eventMinutes <= nowMinutes) {
    const tomorrow = new Date(todayStart);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return toISODate(tomorrow);
  }
  return toISODate(todayStart);
}

// ─── Time Resolution ──────────────────────────────────────────────────────────

/**
 * Try to parse a raw time token into 24-h HH:MM.
 * Handles: "9", "9am", "9 am", "9:00", "9:30 pm", "16:00", "noon", "midnight"
 * @param {string} token
 * @returns {{ time: string, ambiguous: boolean } | null}
 */
function parseTimeToken(token) {
  const t = token.trim().toLowerCase();

  if (t === 'noon' || t === 'midday') return { time: '12:00', ambiguous: false, explicit: true };
  if (t === 'midnight')               return { time: '00:00', ambiguous: false, explicit: true };

  // Pattern: optional h(h), optional :mm or " mm" (speech-to-text often drops
  // the colon, e.g. "9 30" for "9:30"), optional am/pm (with optional periods)
  const m = t.match(/^(\d{1,2})(?:[:\s](\d{2}))?\s*(am|pm|a\.m\.?|p\.m\.?)?$/);
  if (!m) return null;

  let h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  const meridiem = m[3] ? m[3].replace(/\./g, '') : null;

  if (h > 23 || min > 59) return null;

  let ambiguous = false;

  if (meridiem === 'am') {
    if (h === 12) h = 0; // 12 AM → 00:xx
  } else if (meridiem === 'pm') {
    if (h !== 12) h += 12; // 1 PM → 13, but 12 PM → 12
    if (h > 23) return null;
  } else {
    // No meridiem: apply heuristics
    if (h >= 1 && h <= 6) {
      // Ambiguous: could be AM or PM. Lean PM for typical scheduling.
      ambiguous = true;
    }
    // h 7–11 → assume AM; h 12 → noon; h 13–23 → 24-h format; h 0 → midnight
  }

  // explicit = the speaker actually said am/pm (or used 24h/noon/midnight) —
  // as opposed to a bare hour we merely guessed at. Only a guess should ever
  // be revised later by day-sequence logic; something the user stated
  // outright is never second-guessed.
  return { time: toHHMM(h, min), ambiguous, explicit: Boolean(meridiem) || h >= 13 };
}

// ─── Sentence Splitting ───────────────────────────────────────────────────────

/**
 * Split raw text into candidate event clauses.
 * Splits on: commas, semicolons, "and", sentence-ending periods, "also", "then".
 * Returns non-empty trimmed strings.
 * @param {string} text
 * @returns {string[]}
 */
function splitClauses(text) {
  // Normalise newlines → space and dot-separated meridiem (e.g. "5 p.m.", "5 a.m" → "5 pm", "5 am")
  // before sentence splitting so periods in "a.m." / "p.m." do not split clauses.
  const normalised = text
    .replace(/\r?\n/g, ' ')
    .replace(/(^|[\s\d])([ap])\.m\.?(?=\s|$|[,;.)!?])/gi, '$1$2m');

  // Split on clause delimiters; keep content
  const parts = normalised
    .split(/,|;|\.(?:\s|$)|\band\b|\balso\b|\bthen\b/i)
    .map(s => s.trim())
    .filter(Boolean);

  return parts;
}

/**
 * Phrases that typically start a brand-new statement about a plan
 * ("I have...", "I'm gonna...", "my maths class is...") rather than
 * continuing the current one. Used to split a long run-on clause that has
 * no comma/period/"and"/"then" between two distinct statements at all —
 * common when someone types or pastes a whole day's plan in one breath.
 */
const RESTART_MARKER_PATTERN = /\b(?:i\s+have|i\s+need|i\s+got|i\s+am|i'm|i'll|i\s+will|we\s+have|we\s+need|my\s+\w+(?:\s+\w+){0,2}\s+is)\b/gi;

/**
 * Split a single clause into multiple statements wherever a restart marker
 * appears — but only once the text *since the last split* already looks like
 * a complete statement (has a time, or a recognisable activity/routine
 * keyword). This is what tells apart two genuinely different back-to-back
 * statements ("...wake up at 7am [NEW] my maths class is at eight") from a
 * stutter/restart of the *same* statement ("I have to leave for my
 * gardening [not yet complete, don't split] I have to [garbled] I have to
 * leave for my gardening classes at 7" — stays one clause, same as before,
 * so the existing name-shortening can still clean it up).
 */
function splitIntoStatements(text) {
  const markers = [...text.matchAll(RESTART_MARKER_PATTERN)];
  if (markers.length <= 1) return [text];

  const looksComplete = (segment) =>
    classifyEvent(segment, segment) !== null ||
    isNonActionableRoutine(segment) ||
    /\bwake\b/i.test(segment) ||
    new RegExp(`\\b(?:${TIME_PREPOSITIONS.join('|')})\\s+\\d|\\d\\s*(?:am|pm)\\b|\\b(?:[1-9]|1[0-2])\\s+[0-5]\\d\\b`, 'i').test(segment);

  const cutPoints = [0];
  let lastCut = 0;
  for (const marker of markers) {
    const pos = marker.index;
    if (pos - lastCut <= 3) continue; // right next to the last cut — not a real gap
    if (looksComplete(text.slice(lastCut, pos))) {
      cutPoints.push(pos);
      lastCut = pos;
    }
    // else: this marker is just a restart within the same still-incomplete
    // statement — keep accumulating instead of splitting here.
  }
  if (cutPoints.length <= 1) return [text];

  const parts = [];
  for (let i = 0; i < cutPoints.length; i += 1) {
    const start = cutPoints[i];
    const end = i + 1 < cutPoints.length ? cutPoints[i + 1] : text.length;
    const part = text.slice(start, end).trim();
    if (part) parts.push(part);
  }
  return parts;
}

// ─── Keyword Lists ────────────────────────────────────────────────────────────

/**
 * Words that introduce time, used to find the time token within a clause.
 * Pattern: <preposition> <time>
 * Note: "for" is intentionally excluded — "leave for college" should not be split.
 */
const TIME_PREPOSITIONS = ['at', 'by', 'before', 'around', 'after', 'from', 'until', 'till'];

/**
 * Words/phrases that introduce a date context.
 * Only stripped when they appear dangling (adjacent to whitespace boundaries),
 * not when mid-phrase (e.g. "leave for college").
 */
const DATE_PREPOSITIONS = ['on', 'this', 'next'];

/**
 * Stop words to strip from the beginning/end of extracted names.
 */
const LEADING_STOP_WORDS = [
  'i have', 'i need to', 'i need', 'i got', 'i am', "i'm", "i'll", 'i will',
  'we have', 'we need to', 'we need',
  'there is', 'there\'s',
  'need to', 'have to', 'going to', "gonna",
  'got a', 'got an',
  'set an ', 'set a ', 'set ',
  'a ', 'an ', 'the ', 'to ',
  'my ', 'our ',
  'please', 'reminder',
  'hey ', 'okay ', 'ok ', 'so ', 'well ', 'right ',
];

/**
 * Nouns for activities/venues the app already recognises (reused from
 * classifyEvent's own keyword sets). Used to anchor a short, clean name when
 * the raw extracted name is long and noisy — e.g. real speech with stutters,
 * restarts, or recognition glitches ("I have to leave for my gardening I
 * have to [garbled] I have to leave for my gardening classes" → "Gardening
 * classes").
 */
const NAME_ANCHOR_KEYWORDS = [
  'dentist', 'doctor', 'orthodontist', 'therapist', 'physiotherapist', 'pediatrician',
  'clinic', 'hospital', 'appointment', 'appointments', 'checkup', 'checkups',
  'college', 'university', 'campus', 'school', 'office', 'workplace', 'gym', 'pool',
  'studio', 'airport', 'station', 'salon', 'barber', 'lab', 'library',
  'class', 'classes', 'lesson', 'lessons', 'training', 'practice', 'coaching',
  'rehearsal', 'tutoring', 'session', 'sessions', 'swimming', 'yoga', 'pilates',
  'dance', 'exam', 'exams', 'interview', 'conference', 'seminar', 'lecture',
  'workshop', 'ceremony', 'wedding', 'concert', 'party', 'presentation', 'shift',
  'flight', 'meeting', 'lunch', 'dinner', 'breakfast', 'brunch', 'coffee', 'drinks',
  'assignment', 'submission', 'submissions', 'invoice', 'report', 'form', 'application', 'project', 'slides',
  'homework', 'bill', 'bills', 'rent', 'fee', 'fees', 'tax', 'taxes', 'fine', 'dues',
];

/**
 * Words that stop the "grab a preceding modifier" walk below — pronouns,
 * articles, and other glue words that would make a shortened name read oddly
 * ("the classes" instead of "gardening classes").
 */
const NAME_SKIP_WORDS = new Set([
  'i', 'to', 'a', 'an', 'the', 'my', 'our', 'your', 'his', 'her', 'their',
  'have', 'has', 'had', 'need', 'needs', 'got', 'am', 'is', 'are', 'for',
  'that', 'this', 'so', 'and', 'then', 'also', 'please', 'some',

]);

const NAME_SHORTEN_WORD_THRESHOLD = 6;

/**
 * When a name is long (garbled speech, repeated restarts), extract a short,
 * clean phrase anchored on the last recognisable activity/venue noun instead
 * of showing the whole run-on sentence. Short, already-clean names are left
 * untouched. Only affects the *displayed* name — classification already ran
 * on the full original text before this is applied.
 */
function extractConciseName(name) {
  if (!name) return name;
  const words = name.trim().split(/\s+/);
  if (words.length <= NAME_SHORTEN_WORD_THRESHOLD) return name;

  let anchorIdx = -1;
  for (let i = 0; i < words.length; i += 1) {
    const bare = words[i].toLowerCase().replace(/[^a-z]/g, '');
    if (NAME_ANCHOR_KEYWORDS.includes(bare)) {
      anchorIdx = i; // keep the LAST match — closest to how the user ended up restating it
    }
  }
  if (anchorIdx === -1) return name; // no recognisable anchor — leave the full text alone

  const picked = [words[anchorIdx]];
  for (let i = anchorIdx - 1; i >= 0 && anchorIdx - i <= 2; i -= 1) {
    const bare = words[i].toLowerCase().replace(/[^a-z]/g, '');
    if (!bare || NAME_SKIP_WORDS.has(bare)) break;
    picked.unshift(words[i]);
  }

  const shortened = picked.join(' ');
  return shortened.charAt(0).toUpperCase() + shortened.slice(1);
}

// ─── Clause Parsing ───────────────────────────────────────────────────────────

/**
 * Extract date and time information from a single clause string.
 *
 * Strategy:
 *  1. Scan for time preposition + time token.
 *  2. Scan for relative date keywords or explicit month/day.
 *  3. Whatever text remains after removing date/time fragments becomes the name.
 *
 * @param {string} clause
 * @param {Date}   referenceDate
 * @returns {EventObject}
 */
function parseClause(clause, referenceDate) {
  let working = clause.trim();
  let resolvedTime   = null;
  let resolvedDate   = null;
  let ambiguousTime  = false;
  let ambiguousDate  = false;
  // True once the speaker actually said am/pm (or 24h/noon/midnight, or a
  // "morning"/"evening" context word) — as opposed to a bare hour we merely
  // guessed at. Only a guess gets revised later by day-sequence logic.
  let explicitTime   = false;

  // ── 1. Extract explicit time ─────────────────────────────────────────────

  // Pattern A: preposition + time
  // e.g. "at 9 AM", "by 12:30", "before 3pm", "by 5 p.m.", "at 5 a.m", "around noon"
  const timePrepPattern = new RegExp(
    `\\b(${TIME_PREPOSITIONS.join('|')})\\s+(\\d{1,2}(?:[:\\s]\\d{2})?(?:\\s*(?:am|pm|a\\.m\\.?|p\\.m\\.?))?)(?=\\s|$|[,;.)!?])`,
    'i'
  );
  const timePrepSpecial = new RegExp(
    `\\b(${TIME_PREPOSITIONS.join('|')})\\s+(noon|midday|midnight)\\b`,
    'i'
  );

  let timeMatch = working.match(timePrepSpecial) || working.match(timePrepPattern);
  if (timeMatch) {
    const parsed = parseTimeToken(timeMatch[2]);
    if (parsed) {
      resolvedTime  = parsed.time;
      ambiguousTime = parsed.ambiguous;
      explicitTime  = parsed.explicit;
      working = working.replace(timeMatch[0], ' ').trim();
    }
  }

  // Pattern B: bare time with explicit meridiem (no preposition)
  // e.g. "meeting 10am", "gym 6pm", "submit 5 p.m."
  if (!resolvedTime) {
    const bareTimePattern = /\b(\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.?|p\.m\.?))(?=\s|$|[,;.)!?])/i;
    const bareMatch = working.match(bareTimePattern);
    if (bareMatch) {
      const parsed = parseTimeToken(bareMatch[1]);
      if (parsed) {
        resolvedTime  = parsed.time;
        ambiguousTime = parsed.ambiguous;
        explicitTime  = parsed.explicit;
        working = working.replace(bareMatch[0], ' ').trim();
      }
    }
  }

  // Pattern C: bare "H:MM" or "HH:MM" with a colon but no preposition/meridiem
  // — "16:00", "09:30", but also a single-digit hour like "2:30" ("set an
  // alarm for 2:30", where "for" isn't a recognised time preposition). Routed
  // through the same heuristic as everywhere else, so 1-6 still comes back
  // ambiguous and 13-23 is read as 24-hour, rather than assuming every bare
  // colon time is unambiguous 24-hour notation.
  if (!resolvedTime) {
    const colonPattern = /\b([01]?\d|2[0-3]):([0-5]\d)\b/;
    const colonMatch = working.match(colonPattern);
    if (colonMatch) {
      // A leading zero/one digit ("09:30", "16:00") reads as a deliberate,
      // precise statement — trust it outright. A bare single digit ("2:30",
      // from "for 2:30" where "for" isn't a recognised preposition) gets the
      // same ambiguous-hour treatment as any other unqualified time.
      const hasLeadingDigit = colonMatch[1].length === 2;
      const parsed = parseTimeToken(`${colonMatch[1]}:${colonMatch[2]}`);
      if (parsed) {
        resolvedTime  = parsed.time;
        ambiguousTime = parsed.ambiguous;
        explicitTime  = parsed.explicit || hasLeadingDigit;
        working = working.replace(colonMatch[0], ' ').trim();
      }
    }
  }

  // Pattern D: last-resort bare "H MM" with no preposition/colon/meridiem at
  // all — a common speech-to-text rendering of a spoken time ("nine thirty")
  // when the connecting word (e.g. "at") got dropped or garbled. Only tried
  // once everything else has failed, and only the last such pair in the
  // clause counts (speech restarts tend to converge near the end).
  if (!resolvedTime) {
    const bareSpacedPattern = /\b([1-9]|1[0-2])\s+([0-5]\d)\b/g;
    let lastMatch = null;
    let m;
    while ((m = bareSpacedPattern.exec(working)) !== null) {
      lastMatch = m;
    }
    if (lastMatch) {
      const parsed = parseTimeToken(`${lastMatch[1]} ${lastMatch[2]}`);
      if (parsed) {
        resolvedTime  = parsed.time;
        ambiguousTime = parsed.ambiguous;
        explicitTime  = parsed.explicit;
        working = working.replace(lastMatch[0], ' ').trim();
      }
    }
  }

  // ── 2. Extract date ──────────────────────────────────────────────────────

  // Try multi-word relative phrases first (longest → shortest to avoid partial matches)
  const relativeKeys = Object.keys(RELATIVE_DATE_OFFSETS)
    .sort((a, b) => b.length - a.length);

  for (const keyword of relativeKeys) {
    const kRe = new RegExp(`(?:\\bfor\\s+)?\\b${keyword}\\b`, 'i');
    if (kRe.test(working)) {
      const resolved = resolveRelativeDate(keyword, referenceDate);
      if (resolved) {
        resolvedDate  = resolved.date;
        ambiguousDate = resolved.ambiguous;
        working = working.replace(kRe, ' ').trim();
        break;
      }
    }
  }

  // If no relative date, try weekday name
  if (!resolvedDate) {
    const wdPattern = /(?:\bfor\s+)?\b(?:next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|wed|thu|fri|sat)\b/i;
    const wdMatch = working.match(wdPattern);
    if (wdMatch) {
      const rawExpr = wdMatch[0].replace(/^for\s+/i, '').trim();
      const resolved = resolveRelativeDate(rawExpr, referenceDate);
      if (resolved) {
        resolvedDate  = resolved.date;
        ambiguousDate = resolved.ambiguous;
        working = working.replace(wdMatch[0], ' ').trim();
      }
    }
  }

  // If still no date, try explicit month/day
  if (!resolvedDate) {
    const MONTH_NAMES = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec';
    const explicitDatePattern = new RegExp(
      `(?:\\bfor\\s+)?\\b(?:(\\d{1,2})\\s+(?:${MONTH_NAMES})|((?:${MONTH_NAMES})\\s+\\d{1,2}))\\b`,
      'i'
    );
    const edMatch = working.match(explicitDatePattern);
    if (edMatch) {
      const rawExpr = edMatch[0].replace(/^for\s+/i, '').toLowerCase().trim();
      const resolved = resolveRelativeDate(rawExpr, referenceDate);
      if (resolved) {
        resolvedDate  = resolved.date;
        ambiguousDate = resolved.ambiguous;
        working = working.replace(edMatch[0], ' ').trim();
      }
    }
  }

  // ── 2b. Use "morning"/"evening"/"night" context to resolve an ambiguous
  //        bare hour instead of asking — "wake up at 5:30" said alongside
  //        "tomorrow morning" obviously means 5:30 AM, not "could be PM".
  if (ambiguousTime && resolvedTime) {
    const [h] = resolvedTime.split(':').map(Number);
    if (h >= 1 && h <= 11) {
      if (/\bmorning\b/i.test(clause)) {
        ambiguousTime = false; // stored hour is already the AM reading
        explicitTime  = true;  // a deliberate signal, not a guess — never revised later
      } else if (/\b(?:evening|night|tonight)\b/i.test(clause)) {
        resolvedTime = toHHMM(h + 12, parseInt(resolvedTime.split(':')[1], 10));
        ambiguousTime = false;
        explicitTime  = true;
      } else if (/\bafternoon\b/i.test(clause) && h <= 6) {
        resolvedTime = toHHMM(h + 12, parseInt(resolvedTime.split(':')[1], 10));
        ambiguousTime = false;
        explicitTime  = true;
      }
    }
  }

  // ── 3. Clean up the remaining text to form the event name ───────────────

  // Remove date/time prepositions left dangling at the very start/end only
  // (e.g. trailing "at" after its time was already removed) — NOT mid-phrase,
  // where they're part of the meaning ("meeting with professor at college").
  // Also drop a dangling auxiliary verb left at the very end after its time
  // was removed ("my class is" once "at eight" is gone).
  const allPreps = [...TIME_PREPOSITIONS, ...DATE_PREPOSITIONS];
  const prepLeadPattern = new RegExp(`^\\b(?:${allPreps.join('|')})\\b\\s*`, 'i');
  const prepTrailPattern = new RegExp(`\\s*\\b(?:${allPreps.join('|')}|is|was|are|am|for)\\b$`, 'i');
  let prevLength;
  do {
    prevLength = working.length;
    working = working.replace(prepLeadPattern, '').replace(prepTrailPattern, '').trim();
  } while (working.length !== prevLength);

  // Remove common leading filler phrases (order matters: longer first).
  // Repeat until nothing more strips — one pass can expose a new leading
  // stop word (e.g. stripping "I'm" from "I'm gonna..." exposes "gonna").
  const sortedStops = [...LEADING_STOP_WORDS].sort((a, b) => b.length - a.length);
  let prevStopLength;
  do {
    prevStopLength = working.length;
    for (const stop of sortedStops) {
      const stopRe = new RegExp(`^${stop.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
      working = working.replace(stopRe, '').trim();
    }
  } while (working.length !== prevStopLength);

  // Strip leading punctuation artifacts (colons, dashes, etc.)
  working = working.replace(/^[:\-–—\/\\|]+\s*/, '').trim();

  // Collapse multiple spaces
  let name = working.replace(/\s{2,}/g, ' ').trim();

  // Capitalise first letter
  if (name) {
    name = name.charAt(0).toUpperCase() + name.slice(1);
  }

  // A clause that's nothing but a bare 1-2 digit number ("5") isn't a real
  // event — it's almost always a stray time that got cut off into its own
  // clause by a misplaced pause/period, e.g. "submission at. 5." Treat it as
  // an (ambiguous AM/PM) time fragment to merge into a neighbour, instead of
  // silently dropping it as meaningless.
  if (!resolvedTime && !resolvedDate && /^\d{1,2}$/.test(name)) {
    const bareHour = parseInt(name, 10);
    if (bareHour <= 23) {
      resolvedTime = toHHMM(bareHour, 0);
      ambiguousTime = bareHour >= 1 && bareHour <= 12;
      name = '';
    }
  }

  // ── 4. Build missingInfo list ────────────────────────────────────────────

  const missingInfo = [];
  if (!resolvedDate) missingInfo.push('date');
  if (!resolvedTime) missingInfo.push('time');

  const ambiguous = ambiguousTime || ambiguousDate;

  // ── 5. Intelligent Reminder Timing ───────────────────────────────────────
  const eventName = name || clause.trim();
  let category = classifyEvent(clause, eventName);

  // Waking up — or a plain "set an alarm for X" — isn't a presence or
  // deadline event. There's no such thing as a buffer "before" waking up or
  // before a bare alarm; the reminder is that exact time.
  if (!category && /\b(?:wake(?:\s+(?:up|me up))?|set\s+(?:an?\s+)?alarm|alarm\s+for)\b/i.test(`${clause} ${eventName}`)) {
    category = 'wake';
  }

  let reminderOffsetMinutes = null;
  if (category === 'presence') {
    reminderOffsetMinutes = 30;
  } else if (category === 'deadline') {
    reminderOffsetMinutes = 15;
  } else if (category === 'wake') {
    reminderOffsetMinutes = 0;
  }

  // Only calculate reminderTime when both category and event time are confidently known
  // and the event time is not ambiguous. If information is missing or ambiguous, keep null.
  let reminderTime = null;
  if (category && resolvedTime && !ambiguousTime) {
    reminderTime = subtractMinutesFromTime(resolvedTime, reminderOffsetMinutes);
  }

  // A clause that resolved a date and/or time but left no real activity name
  // behind (e.g. a clause that is just "tomorrow" or "at 5pm" on its own,
  // which happens often when speech recognition inserts a pause/comma before
  // or after the date/time) isn't a standalone event — it's a fragment that
  // belongs to a neighbouring clause. parseText() merges these instead of
  // listing them as their own nameless event.
  const isBareFragment = !name && Boolean(resolvedDate || resolvedTime);

  // Shorten the displayed name only — classification above already used the
  // full text, so a garbled/long name never affects presence/deadline detection.
  const displayName = isBareFragment ? eventName : extractConciseName(eventName);

  return {
    name:                  displayName,
    date:                  resolvedDate,
    time:                  resolvedTime,
    ambiguous,
    missingInfo,
    category,
    reminderOffsetMinutes,
    reminderTime,
    _isBareFragment:       isBareFragment,
    _timeExplicit:         explicitTime,
  };
}

// ─── Main Export ──────────────────────────────────────────────────────────────

/**
 * Parse a free-text plan into an array of structured event objects.
 *
 * @param {string} rawText        – The user's typed/spoken plan.
 * @param {Date}   [referenceDate] – The "today" anchor. Defaults to new Date().
 * @param {object} [options]       – Optional parser settings (`skipRoutineReminders`).
 * @returns {Array<{
 *   name:                  string,
 *   date:                  string | null,
 *   time:                  string | null,
 *   ambiguous:             boolean,
 *   missingInfo:           string[],
 *   category:              'presence' | 'deadline' | 'wake' | null,
 *   reminderOffsetMinutes: number | null,
 *   reminderTime:          string | null,
 * }>}
 */
export function parseText(rawText, referenceDate = new Date(), options = {}) {
  if (!rawText || typeof rawText !== 'string') return [];
  const { skipRoutineReminders = true } = options;

  const ref = referenceDate instanceof Date && !isNaN(referenceDate)
    ? referenceDate
    : new Date();

  // Normalise reference to start of day for date arithmetic
  const refDay = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());

  // Further split any clause that's really two+ statements run together with
  // no comma/period/"and"/"then" at all between them (common when a whole
  // day's plan is typed or pasted in one breath) — each top-level clause
  // keeps its own group id so the merge step below only ever reunites pieces
  // that came from the same original clause, never unrelated ones.
  const clauses = splitClauses(normalizeSpokenNumbers(stripFillerWords(rawText)))
    .flatMap((clause, groupId) => splitIntoStatements(clause).map((piece) => ({ piece, groupId })));

  // Track "last seen date" so it carries forward in a list like:
  // "tomorrow: dentist at 11, gym at 6"
  let inheritedDate = null;

  // A bare fragment ("tomorrow", "at 5pm") seen before any real event was
  // kept — held here until the next real event comes along to absorb it.
  let pendingFragment = null; // { date, time, ambiguous } | null

  const kept = []; // { event, clause, groupId } tuples for real (named) events only

  for (const { piece: clause, groupId } of clauses) {
    const event = parseClause(clause, refDay);
    const isBareFragment = event._isBareFragment;
    delete event._isBareFragment;

    if (isBareFragment) {
      if (kept.length > 0) {
        // Merge backward into the most recently kept real event
        // (e.g. "I have guitar classes, tomorrow" or "..., at 5pm").
        const prev = kept[kept.length - 1].event;
        if (!prev.date && event.date) {
          prev.date = event.date;
          prev.ambiguous = prev.ambiguous || event.ambiguous;
          prev.missingInfo = prev.missingInfo.filter(f => f !== 'date');
          inheritedDate = prev.date;
        }
        if (!prev.time && event.time) {
          prev.time = event.time;
          prev.ambiguous = prev.ambiguous || event.ambiguous;
          prev._timeExplicit = event._timeExplicit;
          prev.missingInfo = prev.missingInfo.filter(f => f !== 'time');
          if (prev.category && prev.time && !prev.ambiguous) {
            prev.reminderTime = subtractMinutesFromTime(prev.time, prev.reminderOffsetMinutes);
          }
        }
      } else {
        // No real event yet — stash it for the next one that comes along
        // (e.g. "tomorrow: dentist at 11, gym at 6").
        pendingFragment = {
          date: event.date || pendingFragment?.date || null,
          time: event.time || pendingFragment?.time || null,
          ambiguous: event.ambiguous || pendingFragment?.ambiguous || false,
          explicit: event.time ? event._timeExplicit : (pendingFragment?.explicit || false),
        };
      }
      continue; // never list a bare fragment as its own event
    }

    // Drop clauses that produced no usable name (e.g. empty punctuation fragments)
    if (!event.name || event.name.length <= 1) continue;

    // Consume any fragment seen before this event ("tomorrow, guitar classes")
    if (pendingFragment) {
      if (!event.date && pendingFragment.date) {
        event.date = pendingFragment.date;
        event.missingInfo = event.missingInfo.filter(f => f !== 'date');
      }
      if (!event.time && pendingFragment.time) {
        event.time = pendingFragment.time;
        event.ambiguous = event.ambiguous || pendingFragment.ambiguous;
        event._timeExplicit = pendingFragment.explicit;
        event.missingInfo = event.missingInfo.filter(f => f !== 'time');
        if (event.category && event.time && !event.ambiguous) {
          event.reminderTime = subtractMinutesFromTime(event.time, event.reminderOffsetMinutes);
        }
      }
      pendingFragment = null;
    }

    // Carry forward date from previous clause if this one has none
    if (!event.date && inheritedDate) {
      event.date = inheritedDate;
      event.missingInfo = event.missingInfo.filter(f => f !== 'date');
    }
    if (event.date) {
      inheritedDate = event.date;
    }

    kept.push({ event, clause, groupId });
  }

  // Statements split from the same original run-on clause (splitIntoStatements
  // above) can turn out to describe the *same* activity restated or corrected
  // mid-sentence, rather than two different ones — e.g. a stutter where
  // "leave for my gardening" is said once, then corrected to "leave for my
  // gardening classes at 7". Reunite any such pair: same group, same
  // non-null category, and a shared real content word — keeping whichever
  // has more resolved info and folding in anything the other one had.
  const significantWords = (name) =>
    new Set(name.toLowerCase().split(/\s+/).filter((w) => w.length >= 4 && !NAME_SKIP_WORDS.has(w)));

  const removedIndices = new Set();
  const groups = new Map();
  kept.forEach((entry, idx) => {
    if (!groups.has(entry.groupId)) groups.set(entry.groupId, []);
    groups.get(entry.groupId).push(idx);
  });

  for (const indices of groups.values()) {
    for (let a = 0; a < indices.length; a += 1) {
      if (removedIndices.has(indices[a])) continue;
      for (let b = a + 1; b < indices.length; b += 1) {
        if (removedIndices.has(indices[b])) continue;
        const eventA = kept[indices[a]].event;
        const eventB = kept[indices[b]].event;
        if (eventA.category === null || eventA.category !== eventB.category) continue;

        const wordsA = significantWords(eventA.name);
        const wordsB = significantWords(eventB.name);
        const sharesContent = [...wordsB].some((w) => wordsA.has(w));
        if (!sharesContent) continue;

        const bIsMoreComplete = Boolean(eventB.time) && !eventA.time;
        const winner = bIsMoreComplete ? eventB : eventA;
        const loser = bIsMoreComplete ? eventA : eventB;

        if (!winner.time && loser.time) {
          winner.time = loser.time;
          winner.ambiguous = winner.ambiguous || loser.ambiguous;
        }
        if (!winner.date && loser.date) winner.date = loser.date;
        winner.missingInfo = winner.missingInfo.filter(
          (f) => !((f === 'time' && winner.time) || (f === 'date' && winner.date))
        );

        kept[indices[a]].event = winner;
        removedIndices.add(indices[b]);
      }
    }
  }

  const deduped = kept.filter((_, idx) => !removedIndices.has(idx));

  // Drop mundane routine chatter ("I'll take a bath at 8am") that was never
  // meant to become a reminder — only when it couldn't be classified as a
  // real presence/deadline event AND the name is short enough that the
  // routine activity is clearly the whole point of the clause. A long,
  // compound clause ("take a bath, I also have submissions to make...")
  // that merely mentions a routine word in passing must never be discarded
  // wholesale — that would silently delete whatever real task rode along
  // with it, which is far worse than occasionally showing an unwanted "bath"
  // card for review.
  //
  // Then fill in a sensible default date for any event that never got one —
  // a real conversation rarely repeats "tomorrow" before every sentence, so
  // a dateless event defaults to today (or tomorrow, if its time already
  // passed today) rather than always stopping to ask. dateInferred lets the
  // UI show this was assumed, not stated, without blocking on it.
  const results = deduped
    .filter(({ event, clause }) => {
      if (!skipRoutineReminders || event.category !== null) return true;
      const wordCount = event.name.trim().split(/\s+/).length;
      if (wordCount > NAME_SHORTEN_WORD_THRESHOLD) return true; // too long to be "just" routine chatter
      return !isNonActionableRoutine(`${clause} ${event.name}`);
    })
    .map(({ event }) => {
      if (!event.date) {
        event.date = resolveDefaultDate(event.time, ref);
        event.missingInfo = event.missingInfo.filter(f => f !== 'date');
        event.dateInferred = true;
      }
      return event;
    });

  // Resolve same-day times that were only guessed (never ones the speaker
  // stated outright) using the fact that someone narrating their day lists
  // things in the order they happen: "wake up 5:30am, exam 8am, submission
  // at 5, meeting at 8:30" obviously means the day keeps moving forward, so
  // a guessed hour that would otherwise land at or before the previous
  // event almost certainly means the next time that hour occurs — 12 hours
  // later — not a jump backwards into the morning.
  const runningMinutesByDate = new Map();
  for (const event of results) {
    if (event.time) {
      const [h, m] = event.time.split(':').map(Number);
      let minutes = h * 60 + m;
      const running = runningMinutesByDate.get(event.date);

      if (!event._timeExplicit && running != null && minutes <= running && minutes + 720 < 1440) {
        minutes += 720;
        event.time = toHHMM(Math.floor(minutes / 60), minutes % 60);
        event.ambiguous = false;
        if (event.category && event.reminderOffsetMinutes != null) {
          event.reminderTime = subtractMinutesFromTime(event.time, event.reminderOffsetMinutes);
        }
      }

      runningMinutesByDate.set(event.date, minutes);
    }
    delete event._timeExplicit;
  }

  return results;
}
