import { CounterItem, Customer, ScreenLanguageCode } from '../types/hando';
import { filterProfanity } from './profanityFilter';

function normalizeDigits(input: string): string {
  // Normalize Devanagari (०-९) and Tamil (௦-௯) digits to ASCII 0-9
  return input
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.charCodeAt(0) - 0x0966))
    .replace(/[\u0BE6-\u0BEF]/g, (ch) => String(ch.charCodeAt(0) - 0x0BE6));
}

/**
 * Phonetic normalization tailored for Indian names & Hinglish/Tanglish spellings
 */
export function phoneticNormalize(input: string): string {
  return normalizeDigits(input)
    .toLowerCase()
    .replace(/[#\-_.,'’"“”?!।]/g, ' ')
    .replace(/ph/g, 'f')
    .replace(/bh/g, 'b')
    .replace(/dh/g, 'd')
    .replace(/th/g, 't')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/sh/g, 's')
    .replace(/ch/g, 'c')
    .replace(/zh/g, 'l')
    .replace(/ksh|x/g, 'ks')
    .replace(/ee|i+/g, 'i')
    .replace(/oo|u+/g, 'u')
    .replace(/aa+/g, 'a')
    .replace(/w/g, 'v')
    .replace(/(.)\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[b.length];
}

export function tokenFuzzyScore(queryToken: string, targetText: string): number {
  const qNorm = phoneticNormalize(queryToken);
  const tNorm = phoneticNormalize(targetText);
  if (!qNorm || !tNorm) return 0;
  if (tNorm.includes(qNorm)) return 1;

  const words = tNorm.split(' ');
  let best = 0;
  for (const w of words) {
    if (!w) continue;
    if (w.startsWith(qNorm) || qNorm.startsWith(w)) {
      best = Math.max(best, 0.88);
      continue;
    }
    const dist = levenshtein(qNorm, w);
    const maxLen = Math.max(qNorm.length, w.length);
    const sim = 1 - dist / maxLen;
    if (sim >= 0.6) {
      best = Math.max(best, sim);
    }
  }
  return best;
}

const STOP_WORDS = new Set([
  'ka', 'ki', 'ke', 'ko', 'kya', 'hai', 'hain', 'ready', 'status', 'check',
  'hua', 'ho', 'gaya', 'oda', 'aana', 'irukka', 'irukku', 'is', 'the', 'item',
  'my', 'for', 'where', 'when', 'update', 'batao', 'sollu', 'en', 'pa',
  'bhai', 'sir', 'ji', 'madam', 'please', 'find', 'show', 'give', 'tag', 'number',
  'का', 'की', 'के', 'को', 'क्या', 'है', 'हैं', 'बताओ', 'हुआ',
  'என்', 'என்ன', 'இருக்கு', 'இருக்கா', 'சொல்லு',
]);

function tokenizeUnicode(input: string): string[] {
  return normalizeDigits(input)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

export function matchCustomerFuzzy(customer: Customer, query: string): number {
  const q = normalizeDigits(query).trim();
  if (!q) return 1;

  const digitsQuery = q.replace(/\D/g, '');
  const phoneDigits = customer.phone.replace(/\D/g, '');
  if (digitsQuery.length >= 2 && phoneDigits.includes(digitsQuery)) {
    return 10 + digitsQuery.length;
  }

  const tokens = tokenizeUnicode(q);
  if (!tokens.length) return 0;

  let score = 0;
  for (const tok of tokens) {
    const nameScore = tokenFuzzyScore(tok, customer.name);
    const areaScore = tokenFuzzyScore(tok, customer.area) * 0.6;
    const best = Math.max(nameScore, areaScore);
    if (best > 0.58) score += best;
  }
  return score;
}

export function findBestItemMatch(items: CounterItem[], query: string): CounterItem | null {
  const q = normalizeDigits(query).trim();
  if (!q) return items[0] ?? null;

  // Direct tag match e.g. #H-042, 042, 42
  const tagMatch = q.match(/(?:#?h[-\s]*)?0*(\d{2,3})\b/i);
  if (tagMatch) {
    const num = tagMatch[1].padStart(3, '0');
    const byTag = items.find((it) => it.tagNumber === num);
    if (byTag) return byTag;
  }

  // Phone digits match (last 2-4 digits or full)
  const digits = q.replace(/\D/g, '');
  if (digits.length >= 3) {
    const byPhone = items.find(
      (it) =>
        it.customerPhone.replace(/\D/g, '').endsWith(digits) ||
        it.customerPhone.replace(/\D/g, '').includes(digits)
    );
    if (byPhone) return byPhone;
  }

  const tokens = tokenizeUnicode(q);
  let bestItem: CounterItem | null = null;
  let bestScore = 0;

  for (const item of items) {
    let score = 0;
    for (const tok of tokens) {
      const custScore = tokenFuzzyScore(tok, item.customerName) * 1.4;
      const prodScore = tokenFuzzyScore(tok, item.product) * 1.3;
      const reasonScore = tokenFuzzyScore(tok, item.reason) * 0.7;
      const bestTok = Math.max(custScore, prodScore, reasonScore);
      if (bestTok > 0.6) score += bestTok;
    }
    if (item.status !== 'delivered') score += 0.15;

    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  return bestScore > 0.55 ? bestItem : null;
}

const KNOWN_PRODUCTS: Array<{ match: string; canonical?: string }> = [
  // English / Hinglish / Tanglish multi-word first
  { match: 'mixer grinder' },
  { match: 'mixer jar coupler' },
  { match: 'mixer jar' },
  { match: 'wet grinder' },
  { match: 'food processor' },
  { match: 'pressure cooker' },
  { match: 'prestige cooker' },
  { match: 'rice cooker' },
  { match: 'ceiling fan' },
  { match: 'table fan' },
  { match: 'pedestal fan' },
  { match: 'exhaust fan' },
  { match: 'wall fan' },
  { match: 'inverter battery' },
  { match: 'electric iron' },
  { match: 'steam iron' },
  { match: 'iron box' },
  { match: 'water purifier' },
  { match: 'water heater coil' },
  { match: 'water heater' },
  { match: 'induction stove' },
  { match: 'gas stove' },
  { match: 'voltage stabilizer' },
  { match: 'washing machine' },
  { match: 'microwave oven' },
  { match: 'hair dryer' },
  { match: 'electric kettle' },
  { match: 'led bulb' },
  { match: 'led tv' },
  { match: 'smart tv' },
  { match: 'redmi phone' },
  { match: 'samsung phone' },
  { match: 'iphone' },
  { match: 'air cooler' },
  { match: 'mixer' },
  { match: 'mixie' },
  { match: 'grinder' },
  { match: 'phone' },
  { match: 'mobile' },
  { match: 'smartphone' },
  { match: 'laptop' },
  { match: 'tablet' },
  { match: 'fan' },
  { match: 'iron' },
  { match: 'inverter' },
  { match: 'battery' },
  { match: 'cooker' },
  { match: 'purifier' },
  { match: 'induction' },
  { match: 'stove' },
  { match: 'stabilizer' },
  { match: 'television' },
  { match: 'fridge' },
  { match: 'refrigerator' },
  { match: 'tv' },
  { match: 'kettle' },
  { match: 'toaster' },
  { match: 'juicer' },
  { match: 'blender' },
  { match: 'microwave' },
  { match: 'oven' },
  { match: 'geyser' },
  { match: 'heater' },
  { match: 'torch' },
  { match: 'speaker' },
  { match: 'charger' },
  { match: 'adapter' },
  { match: 'motor' },
  { match: 'pump' },
  { match: 'watch' },
  { match: 'clock' },
  { match: 'drill' },
  { match: 'cooler' },
  { match: 'ac' },
  // Hindi (Devanagari)
  { match: 'मिक्सर ग्राइंडर', canonical: 'Mixer grinder' },
  { match: 'मिक्सी', canonical: 'Mixer grinder' },
  { match: 'मिक्सर', canonical: 'Mixer grinder' },
  { match: 'ग्राइंडर', canonical: 'Grinder' },
  { match: 'सीलिंग फैन', canonical: 'Ceiling fan' },
  { match: 'टेबल फैन', canonical: 'Table fan' },
  { match: 'पंखा', canonical: 'Fan' },
  { match: 'फैन', canonical: 'Fan' },
  { match: 'प्रेस', canonical: 'Iron box' },
  { match: 'आयरन बॉक्स', canonical: 'Iron box' },
  { match: 'आयरन', canonical: 'Iron box' },
  { match: 'प्रेशर कुकर', canonical: 'Pressure cooker' },
  { match: 'कूकर', canonical: 'Cooker' },
  { match: 'कुकर', canonical: 'Cooker' },
  { match: 'इन्वर्टर बैटरी', canonical: 'Inverter battery' },
  { match: 'इन्वर्टर', canonical: 'Inverter' },
  { match: 'बैटरी', canonical: 'Battery' },
  { match: 'वॉशिंग मशीन', canonical: 'Washing machine' },
  { match: 'वाशिंग मशीन', canonical: 'Washing machine' },
  { match: 'इंडक्शन चूल्हा', canonical: 'Induction stove' },
  { match: 'इंडक्शन', canonical: 'Induction stove' },
  { match: 'स्टेबलाइजर', canonical: 'Voltage stabilizer' },
  { match: 'मोबाइल', canonical: 'Mobile phone' },
  { match: 'फोन', canonical: 'Phone' },
  { match: 'टीवी', canonical: 'LED TV' },
  { match: 'फ्रिज', canonical: 'Fridge' },
  { match: 'गीजर', canonical: 'Geyser' },
  { match: 'हीटर', canonical: 'Water heater' },
  { match: 'कूलर', canonical: 'Air cooler' },
  { match: 'चार्जर', canonical: 'Charger' },
  // Tamil
  { match: 'மிக்ஸர் கிரைண்டர்', canonical: 'Mixer grinder' },
  { match: 'மிக்ஸி', canonical: 'Mixer grinder' },
  { match: 'கிரைண்டர்', canonical: 'Grinder' },
  { match: 'சீலிங் ஃபேன்', canonical: 'Ceiling fan' },
  { match: 'டேபிள் ஃபேன்', canonical: 'Table fan' },
  { match: 'மின்விசிறி', canonical: 'Fan' },
  { match: 'ஃபேன்', canonical: 'Fan' },
  { match: 'அயர்ன் பாக்ஸ்', canonical: 'Iron box' },
  { match: 'அயர்ன்', canonical: 'Iron box' },
  { match: 'பிரஷர் குக்கர்', canonical: 'Pressure cooker' },
  { match: 'குக்கர்', canonical: 'Cooker' },
  { match: 'இன்வெர்ட்டர் பேட்டரி', canonical: 'Inverter battery' },
  { match: 'இன்வெர்ட்டர்', canonical: 'Inverter' },
  { match: 'பேட்டரி', canonical: 'Battery' },
  { match: 'வாஷிங் மெஷின்', canonical: 'Washing machine' },
  { match: 'இண்டக்ஷன் ஸ்டவ்', canonical: 'Induction stove' },
  { match: 'ஸ்டெபிலைசர்', canonical: 'Voltage stabilizer' },
  { match: 'மொபைல்', canonical: 'Mobile phone' },
  { match: 'போன்', canonical: 'Phone' },
  { match: 'டிவி', canonical: 'LED TV' },
  { match: 'பிரிட்ஜ்', canonical: 'Fridge' },
  { match: 'கீசர்', canonical: 'Geyser' },
  { match: 'ஹீட்டர்', canonical: 'Water heater' },
  { match: 'சார்ஜர்', canonical: 'Charger' },
];

const BRAND_PREFIXES = new Set([
  'redmi', 'samsung', 'lg', 'sony', 'philips', 'bajaj', 'prestige', 'havells',
  'crompton', 'usha', 'orient', 'luminous', 'exide', 'amaron', 'voltas',
  'whirlpool', 'oneplus', 'mi', 'vivo', 'oppo', 'realme', 'iphone', 'apple',
  'bosch', 'ifb', 'kent', 'aquaguard', 'v-guard', 'vguard', 'microtek',
  'pigeon', 'butterfly', 'preethi', 'panasonic', 'godrej', 'haier', 'syska',
]);

function titleCase(str: string): string {
  return str
    .trim()
    .split(/\s+/)
    .map((w) => {
      if (!w.length) return '';
      // Keep non-Latin script intact
      if (/[^\u0000-\u007F]/.test(w)) return w;
      return w[0].toUpperCase() + w.slice(1);
    })
    .join(' ');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface ParsedVoiceEntry {
  customerName: string;
  product: string;
  reason: string;
  updateBy: string;
  dueToday: boolean;
  hasWho: boolean;
  hasProduct: boolean;
  hasProblem: boolean;
  hasTime: boolean;
}

export function parseReceiveUtterance(transcript: string): ParsedVoiceEntry {
  const raw = filterProfanity(normalizeDigits(transcript)).cleaned.trim();
  if (!raw) {
    return {
      customerName: '',
      product: '',
      reason: '',
      updateBy: '',
      dueToday: false,
      hasWho: false,
      hasProduct: false,
      hasProblem: false,
      hasTime: false,
    };
  }

  let working = raw.replace(/\b(?:done|save entry|sahi hai|bas ho gaya|ho gaya)\b[.!?]*$/i, '').trim() || raw;
  const lower = working.toLowerCase();

  // Check explicit labeled key-value utterances first e.g. "Customer Ramesh, Product fan, Problem slow"
  const explicitCustomer = working.match(
    /(?:customer(?:\s+name)?|name|ग्राहक|नाम|வாடிக்கையாளர்|பெயர்)\s*(?::|is|=|-)?\s*([^,;\n]+?)(?=\s*(?:,|;|\b(?:product|item|appliance|problem|issue|reason|update|due|time)\b|सामान|समस्या|நேரம்|$))/i
  );
  const explicitProduct = working.match(
    /(?:product|item|appliance|सामान|பொருள்)\s*(?::|is|=|-)?\s*([^,;\n]+?)(?=\s*(?:,|;|\b(?:customer|problem|issue|reason|update|due|time)\b|समस्या|பிரச்சனை|$))/i
  );
  const explicitReason = working.match(
    /(?:problem|issue|reason|fault|defect|समस्या|பிரச்சனை|காரணம்)\s*(?::|is|=|-)?\s*([^,;\n]+?)(?=\s*(?:,|;|\b(?:customer|product|item|update|due|time)\b|समय|நேரம்|$))/i
  );

  // 1. Detect and strip update time
  let updateBy = '';
  let dueToday = false;
  let timePhraseToStrip = '';

  const fullTimeRx =
    /(?:update\s*(?:by|dena|at|karna|time)?|due|deliver\s*by|return\s*by|अपडेट|समय|நேரம்)?\s*(?:\b(?:aaj|today|innikku|inikku|tonight|kal|tomorrow|naalai|nalai)\b|आज|कल|இன்று|நாளை)?\s*(?:\b(?:shaam|sham|evening|subah|morning|dopahar|afternoon|rat|raat|night|kaalai|kalai|maalai|malai|iravu)\b|शाम|सुबह|दोपहर|रात|மாலை|காலை|இரவு)?\s*(\d{1,2})(?::(\d{2}))?\s*(?:baje|mani|pm|am|बजे|மணி)?(?:\s*(?:update|dena|tak|ku|ko|by))?/iu;
  const timeMatch = lower.match(fullTimeRx);
  const hasTomorrow = /\b(?:kal|tomorrow|naalai|nalai)\b|कल|நாளை/u.test(lower);
  const hasToday =
    /\b(?:aaj|today|innikku|inikku|tonight|shaam|sham|evening|subah|morning|maalai|kaalai)\b|आज|शाम|सुबह|இன்று|மாலை|காலை/u.test(
      lower
    );

  if (hasTomorrow) {
    const hr = timeMatch ? parseInt(timeMatch[1], 10) : 11;
    const mins = timeMatch?.[2] || '00';
    const isPm =
      /\b(?:pm|shaam|sham|evening|rat|raat|night|maalai|malai|iravu)\b|शाम|रात|மாலை|இரவு/u.test(lower) ||
      (timeMatch && hr >= 1 && hr <= 7 && !/\b(?:am|subah|morning|kaalai)\b|सुबह|காலை/u.test(lower));
    updateBy = timeMatch ? `Tomorrow, ${hr}:${mins} ${isPm ? 'PM' : 'AM'}` : 'Tomorrow, 11:00 AM';
    dueToday = false;
    if (timeMatch?.[0]) timePhraseToStrip = timeMatch[0];
  } else if (
    timeMatch &&
    (/\b(?:baje|mani|pm|am)\b|बजे|மணி/iu.test(timeMatch[0]) ||
      /\b(?:aaj|today|innikku|shaam|evening|subah|morning|maalai|kaalai)\b|आज|शाम|सुबह|இன்று|மாலை|காலை/u.test(lower))
  ) {
    const h = parseInt(timeMatch[1], 10);
    const mins = timeMatch[2] || '00';
    const isPm =
      /\b(?:pm|shaam|sham|evening|rat|raat|night|maalai|malai|iravu)\b|शाम|रात|மாலை|இரவு/u.test(lower) ||
      (h >= 1 && h <= 8 && !/\b(?:am|subah|morning|kaalai|kalai)\b|सुबह|காலை/u.test(lower));
    updateBy = `Today, ${h}:${mins} ${isPm ? 'PM' : 'AM'}`;
    dueToday = true;
    timePhraseToStrip = timeMatch[0];
  } else if (/\b(?:aaj|today|innikku|inikku)\b|आज|இன்று/u.test(lower)) {
    updateBy = 'Today, 6:00 PM';
    dueToday = true;
    const dayOnly = lower.match(/(?:\b(?:aaj|today|innikku|inikku|shaam|evening|maalai)\b|आज|शाम|இன்று|மாலை)+/iu);
    if (dayOnly) timePhraseToStrip = dayOnly[0];
  }

  if (timePhraseToStrip.trim()) {
    working = working.replace(new RegExp(escapeRegExp(timePhraseToStrip.trim()), 'i'), ' ');
  }
  working = working
    .replace(/\b(?:update\s*(?:dena|by|time)?|due|deliver\s*by)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[,،.\s]+|[,،.\s]+$/g, '')
    .trim();

  // 2. Detect product (and optional preceding brand)
  let product = explicitProduct ? titleCase(explicitProduct[1]) : '';
  let matchedProductSpan = '';

  if (!product) {
    const workLower = working.toLowerCase();
    for (const entry of KNOWN_PRODUCTS) {
      const isAscii = /^[\x00-\x7F]+$/.test(entry.match);
      const rx = isAscii
        ? new RegExp(`(?:([a-z0-9-]+)\\s+)?\\b${escapeRegExp(entry.match)}\\b`, 'i')
        : new RegExp(escapeRegExp(entry.match), 'u');
      const m = workLower.match(rx);
      if (m) {
        if (entry.canonical) {
          product = entry.canonical;
          matchedProductSpan = m[0];
        } else {
          const maybeBrand = m[1] && BRAND_PREFIXES.has(m[1].toLowerCase()) ? m[1] : '';
          matchedProductSpan = maybeBrand ? `${maybeBrand} ${entry.match}` : entry.match;
          product = titleCase(matchedProductSpan);
        }
        break;
      }
    }
  }

  // 3. Detect customer name (explicit -> connector -> comma part -> words before product)
  let customerName = explicitCustomer ? titleCase(explicitCustomer[1]) : '';

  if (!customerName) {
    const connectorMatch = working.match(
      /^([\p{L}.\s]{2,32}?)\s+(?:ka|ki|ke|oda|udaiya|'s|का|की|के|உடைய)(?=\s|$)/iu
    );
    if (connectorMatch) {
      const candidate = connectorMatch[1].trim();
      const candLower = candidate.toLowerCase();
      if (!KNOWN_PRODUCTS.some((p) => candLower.includes(p.match))) {
        customerName = titleCase(candidate);
      }
    }
  }

  if (!customerName && matchedProductSpan) {
    const prodIdx = working.toLowerCase().indexOf(matchedProductSpan.toLowerCase());
    if (prodIdx > 1) {
      const prefix = working
        .slice(0, prodIdx)
        .replace(/[,،\-:]+$/g, '')
        .replace(/\b(?:ka|ki|ke|oda|udaiya|'s|from|for)\s*$/i, '')
        .replace(/(?:का|की|के|உடைய)\s*$/u, '')
        .replace(/^(?:customer|name|from|mr|mrs|ms|shri|sri)\.?\s+/i, '')
        .trim();
      const prefixWords = prefix.split(/\s+/).filter(Boolean);
      if (prefixWords.length >= 1 && prefixWords.length <= 3 && !/\d/.test(prefix)) {
        customerName = titleCase(prefix);
      }
    }
  }

  if (!customerName) {
    const commaParts = working.split(/[,،;]/).map((s) => s.trim()).filter(Boolean);
    if (commaParts.length >= 2 && commaParts[0].split(/\s+/).length <= 3) {
      const candidate = commaParts[0];
      if (!KNOWN_PRODUCTS.some((p) => candidate.toLowerCase().includes(p.match)) && !/\d/.test(candidate)) {
        customerName = titleCase(candidate);
      }
    }
  }

  // 4. Detect problem/reason
  let reason = explicitReason ? explicitReason[1].trim() : '';

  if (!reason) {
    const problemPatterns: Array<[RegExp, string]> = [
      [/motor\s*(start|chalu|on)\s*nahi|motor not starting|motor dead|मोटर\s*(?:स्टार्ट|चालू)\s*नहीं|மோட்டார்\s*ஓடவில்லை/iu, 'Motor not starting'],
      [/motor\s*(jam|stuck|burn|jala)|मोटर\s*(?:जाम|जल)|மோட்டார்\s*(?:ஜாம்|எரிந்த)/iu, 'Motor burnt / jammed'],
      [/speed\s*(slow|kam|low)|धीरे\s*चल|स्पीड\s*कम|வேகம்\s*குறைவு/iu, 'Speed very slow'],
      [/screen\s*(broken|crack|toot|change|replace)|स्क्रीन\s*(?:टूटा|टूट|बदल)|திரை\s*(?:உடை|மாற்ற)/iu, 'Screen replacement'],
      [/leak(ing|age)?|paani\s*tapak|पानी\s*टपक|लीक|லீக்|தண்ணீர்/iu, 'Water leakage'],
      [/heating\s*nahi|garam\s*nahi|not\s*heating|गरम\s*नहीं|சூடாகவில்லை/iu, 'Not heating'],
      [/noise|awaaz|sound|satham|आवाज़|आवाज|शोर|சத்தம்/iu, 'Heavy noise / vibration'],
      [/power\s*nahi|on\s*nahi|start\s*nahi|no\s*power|dead|चालू\s*नहीं|ऑन\s*नहीं|ஆன்\s*ஆகவில்லை/iu, 'Not turning on'],
      [/wire|cord|cable|plug|तार|केबल|வயர்|பிளக்/iu, 'Power cord issue'],
      [/battery|backup|charge|बैटरी|चार्ज|பேட்டரி|சார்ஜ்/iu, 'Battery / charging issue'],
      [/blade|jar|coupler|ब्लेड|जार|பிளேடு|ஜார்/iu, 'Blade / jar repair'],
    ];

    for (const [rx, label] of problemPatterns) {
      if (rx.test(lower)) {
        reason = label;
        break;
      }
    }
  }

  if (!reason) {
    // Strip customerName and matchedProductSpan from working to recover remaining problem phrase
    let remainder = working;
    if (customerName) {
      remainder = remainder.replace(new RegExp(escapeRegExp(customerName), 'i'), ' ');
    }
    if (matchedProductSpan) {
      remainder = remainder.replace(new RegExp(escapeRegExp(matchedProductSpan), 'i'), ' ');
    } else if (product) {
      remainder = remainder.replace(new RegExp(escapeRegExp(product), 'i'), ' ');
    }
    remainder = remainder
      .replace(/^\s*(?:ka|ki|ke|oda|udaiya|'s|has|have|with|for|का|की|के|உடைய)\b/iu, ' ')
      .replace(/[,،;:\-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (remainder.length >= 3) {
      reason = remainder.charAt(0).toUpperCase() + remainder.slice(1, 120);
    }
  }

  return {
    customerName: filterProfanity(customerName).cleaned,
    product: filterProfanity(product).cleaned,
    reason: filterProfanity(reason).cleaned,
    updateBy: filterProfanity(updateBy).cleaned,
    dueToday,
    hasWho: Boolean(customerName),
    hasProduct: Boolean(product),
    hasProblem: Boolean(reason),
    hasTime: Boolean(updateBy),
  };
}

export function buildSpokenReply(item: CounterItem, lang: ScreenLanguageCode): string {
  const firstName = item.customerName.split(' ')[0];
  if (item.status === 'ready') {
    const pricePart = item.charge ? ` ₹${item.charge}` : '';
    if (lang === 'hi') {
      return `${firstName} का ${item.product} तैयार है।${pricePart ? ` बिल ${pricePart} है।` : ''}`;
    }
    if (lang === 'ta') {
      return `${firstName} ${item.product} தயார் ஆகிவிட்டது.${pricePart ? ` பில் ${pricePart}.` : ''}`;
    }
    return `${item.product} for ${firstName} is ready for pickup.${pricePart ? ` Charge is${pricePart}.` : ''}`;
  }
  if (item.status === 'delivered') {
    if (lang === 'hi') return `${item.product} पहले ही ${firstName} को डिलीवर हो चुका है।`;
    if (lang === 'ta') return `${item.product} ஏற்கனவே ${firstName}-க்கு ஒப்படைக்கப்பட்டது.`;
    return `${item.product} was already delivered to ${firstName}.`;
  }
  if (item.status === 'on_hold') {
    return lang === 'hi'
      ? `एंट्री #${item.tagNumber} होल्ड पर है (${item.declineReason || 'जांच बाकी'})।`
      : lang === 'ta'
      ? `பதிவு #${item.tagNumber} நிறுத்தி வைக்கப்பட்டுள்ளது (${item.declineReason || 'சரிபார்ப்பு'}).`
      : `Entry #${item.tagNumber} is on hold (${item.declineReason || 'pending review'}).`;
  }
  if (lang === 'hi') {
    return `अभी रिपेयर में है। अपडेट ${item.updateBy.replace('Due today, ', '').replace('Today, ', '')} तक है।`;
  }
  if (lang === 'ta') {
    return `இப்போது பழுதில் உள்ளது. அப்டேட் ${item.updateBy.replace('Due today, ', '').replace('Today, ', '')} நேரம்.`;
  }
  return `Currently ${item.status === 'in_repair' ? 'in repair' : 'at counter'}. Update due ${item.updateBy}.`;
}

export function parseStatusUpdateUtterance(
  text: string
): {
  status?: CounterItem['status'];
  charge?: number;
  timelineLabel?: string;
  updateBy?: string;
} {
  const cleanText = filterProfanity(normalizeDigits(text)).cleaned;
  const lower = cleanText.toLowerCase();
  const priceMatch = cleanText.match(
    /(?:₹|rs\.?|rupees?|rupaye|रुपये|ரூபாய்)?\s*(\d{2,5})\s*(?:rs|rupees|rupaye|रुपये|ரூபாய்)?/iu
  );
  const charge = priceMatch ? parseInt(priceMatch[1], 10) : undefined;

  if (
    /ready|tayyar|tayar|done|complete|ban gaya|aayiduchu|mudinjiduchu|तैयार|रेडी|हो गया|बन गया|தயார்|ரெடி|முடிந்தது|ஆகிவிட்டது/iu.test(
      lower
    )
  ) {
    return {
      status: 'ready',
      charge,
      timelineLabel: charge ? `Ready · ₹${charge.toLocaleString('en-IN')}` : 'Ready for pickup',
      updateBy: 'Ready for pickup',
    };
  }
  if (/technician|mechanic|bheja|sent|repair|तकनीशियन|मैकेनिक|रिपेयर|டெக்னீஷியன்|மெக்கானிக்/iu.test(lower)) {
    return {
      status: 'in_repair',
      charge,
      timelineLabel: 'Sent to technician',
    };
  }
  if (/hold|cancel|wait|part|होल्ड|पार्ट|रुका|ஹோல்ட்|நிறுத்து/iu.test(lower)) {
    return {
      status: 'on_hold',
      charge,
      timelineLabel: 'On hold · waiting for part',
    };
  }
  if (charge) {
    return {
      status: 'ready',
      charge,
      timelineLabel: `Ready · ₹${charge.toLocaleString('en-IN')}`,
      updateBy: 'Ready for pickup',
    };
  }
  return {
    timelineLabel: cleanText.trim().slice(0, 40),
  };
}

export function parseNewCustomerUtterance(text: string): {
  name: string;
  phone: string;
  area: string;
  note: string;
} {
  const normalized = filterProfanity(normalizeDigits(text)).cleaned.trim();
  if (!normalized) {
    return { name: '', phone: '', area: '', note: '' };
  }

  // 1. Extract phone number even with spaces or +91 prefix (e.g. "+91 98450 11223" or "98450 11223")
  let phone = '';
  let remainder = normalized;
  const phoneMatch = remainder.match(/(?:\+?91[\s-]*)?((?:\d[\s-]*){8,12})/);
  if (phoneMatch) {
    const digits = phoneMatch[1].replace(/\D/g, '');
    if (digits.length >= 8) {
      phone = digits.length >= 10 ? digits.slice(-10) : digits;
      remainder = remainder.replace(phoneMatch[0], ' , ');
    }
  } else {
    const rawDigits = remainder.replace(/\D/g, '');
    if (rawDigits.length >= 6) {
      phone = rawDigits.length >= 10 ? rawDigits.slice(-10) : rawDigits;
      remainder = remainder.replace(/\d+/g, ' ');
    }
  }

  // 2. Extract optional note if mentioned explicitly
  let note = '';
  const noteMatch = remainder.match(
    /(?:note|callback|call\s*(?:after|at|in)|prefers?|नोट|कॉल|குறிப்பு|கால்)\s*(?::|is)?\s*([^,;\n]+)$/iu
  );
  if (noteMatch) {
    note = noteMatch[0].replace(/^note\s*(?::|is)?\s*/i, '').trim();
    remainder = remainder.slice(0, noteMatch.index).trim();
  }

  // 3. Split by comma if present, otherwise detect Indian area/landmark triggers without commas
  const cleanRemainder = remainder
    .replace(/\b(?:customer(?:\s+name)?|name|mobile|phone|number|area|address)\b\s*(?::|is)?/gi, ' ')
    .replace(/(?:नाम|मोबाइल|नंबर|पता|इलाका|பெயர்|எண்|பகுதி)\s*(?::)?/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const parts = cleanRemainder
    .split(/[,،;]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  let name = '';
  let area = '';

  const areaTriggerRx =
    /\b(?:near|opp|opposite|behind|beside|front of|next to|bus stand|station|road|street|nagar|colony|market|chowk|cross|temple|church|mosque|school|hospital|lane|gali|sector|phase|block|ke paas|paas)\b|(?:के\s*पास|पास|नज़दीक|नजदीक|रोड|नगर|मार्केट|चौक|बस\s*स्टैंड|अருகில்|அருகில்|பக்கம்|ரோடு|நகர்|தெரு|பேருந்து\s*நிலையம்)/iu;

  if (parts.length >= 2) {
    name = titleCase(parts[0]);
    area = parts.slice(1).join(', ').replace(/ke paas/gi, '').trim();
  } else if (parts.length === 1) {
    const single = parts[0];
    const trig = single.match(areaTriggerRx);
    if (trig && trig.index !== undefined) {
      if (trig.index > 1) {
        name = titleCase(single.slice(0, trig.index).trim());
        area = single.slice(trig.index).replace(/ke paas/gi, '').trim();
      } else {
        // Trigger word itself might be attached after the name/area prefix e.g. "Sunita Devi Gandhi Nagar"
        const words = single.split(/\s+/);
        if (words.length >= 3) {
          name = titleCase(words.slice(0, 2).join(' '));
          area = words.slice(2).join(' ');
        } else {
          name = titleCase(single);
        }
      }
    } else {
      name = titleCase(single);
    }
  }

  if (area) {
    area = area.replace(/^near\b/i, 'Near').trim();
    if (/bus stand/i.test(area) && !/^near/i.test(area)) {
      area = `Near ${area}`;
    }
    area = /^[\x00-\x7F]/.test(area) ? area.charAt(0).toUpperCase() + area.slice(1) : area;
  }

  return {
    name: filterProfanity(name).cleaned,
    phone,
    area: filterProfanity(area).cleaned,
    note: filterProfanity(note).cleaned,
  };
}
