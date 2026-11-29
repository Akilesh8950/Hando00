export interface ProfanityFilterResult {
  cleaned: string;
  hasProfanity: boolean;
}

// Whole-word profanity patterns across English, Hindi/Hinglish, and Tamil/Tanglish
const LATIN_PROFANITY_WORDS = [
  // English
  'fuck', 'fucker', 'fucking', 'fucked', 'fucks', 'motherfucker', 'mf',
  'shit', 'shitty', 'bullshit',
  'bitch', 'bitches', 'bitching',
  'asshole', 'dumbass', 'jackass', 'bastard', 'bastards',
  'dick', 'dickhead', 'cock', 'cunt', 'whore', 'slut', 'pussy',
  'damn', 'goddamn', 'crap', 'wtf', 'stfu', 'idiot', 'moron',
  // Hindi / Hinglish (Romanized)
  'madarchod', 'madarchodh', 'mc', 'behenchod', 'bhenchod', 'bc', 'bhosdi',
  'bhosdike', 'bhosadi', 'bhosadike', 'chutiya', 'chutiye', 'chutya', 'choot',
  'chut', 'lund', 'lauda', 'lawda', 'loda', 'gand', 'gaand', 'gandu', 'gaandu',
  'harami', 'haramkhor', 'haraami', 'kamina', 'kameena', 'kutta', 'kutte',
  'kutiya', 'kutti', 'saala', 'saale', 'sala', 'sale', 'randi', 'raand',
  'chinal', 'bhadwa', 'bhadwe', 'ullu', 'bakwas', 'tatti', 'suar',
  // Tamil / Tanglish (Romanized)
  'otha', 'ootha', 'punda', 'pundai', 'sunni', 'soothu', 'koothi', 'koodhi',
  'thevdiya', 'thevidiya', 'thevudiya', 'potta', 'oombu', 'loosu', 'loosudhi',
  'mayiru', 'mairu', 'naayi', 'naaye', 'pannada', 'panni', 'baadu', 'badu',
  'puluthi', 'poolu', 'lavada', 'lavda', 'myru',
];

const INDIC_PROFANITY_WORDS = [
  // Hindi (Devanagari)
  'मादरचोद', 'बहनचोद', 'भोसड़ी', 'भोसड़ीके', 'चूतिया', 'चूत', 'लंड', 'लौड़ा',
  'गांड', 'गांडू', 'हरामी', 'हरामखोर', 'कमीना', 'कमीने', 'कुत्ता', 'कुत्ती',
  'कुतिया', 'रंडी', 'भड़वा', 'सुअर', 'टट्टी',
  // Tamil
  'ஓத்தா', 'புண்டை', 'புண்ட', 'சுன்னி', 'சூத்து', 'கூதி', 'தேவடியா', 'தேவிடியா',
  'ஊம்பு', 'லூசு', 'மயிரு', 'நாயே', 'நாய்', 'பன்னி', 'பன்னாடை', 'பொட்ட',
];

const LATIN_REGEX = new RegExp(
  `(^|[^\\p{L}\\p{N}])(${LATIN_PROFANITY_WORDS.join('|')})(?=$|[^\\p{L}\\p{N}])`,
  'giu'
);

const INDIC_REGEX = new RegExp(
  `(^|[\\s,.;:!?'"()।|/\\\\-])(${INDIC_PROFANITY_WORDS.join('|')})(?=$|[\\s,.;:!?'"()।|/\\\\-])`,
  'gu'
);

export function filterProfanity(input: string): ProfanityFilterResult {
  if (!input || !input.trim()) {
    return { cleaned: input, hasProfanity: false };
  }

  let hasProfanity = false;

  const afterLatin = input.replace(LATIN_REGEX, (_match, prefix: string, word: string) => {
    hasProfanity = true;
    const mask = '*'.repeat(Math.min(6, Math.max(3, word.length)));
    return `${prefix}${mask}`;
  });

  const cleaned = afterLatin.replace(INDIC_REGEX, (_match, prefix: string, word: string) => {
    hasProfanity = true;
    const mask = '*'.repeat(Math.min(6, Math.max(3, word.length)));
    return `${prefix}${mask}`;
  });

  return { cleaned, hasProfanity };
}

export function sanitizeExtractedProfanity(
  extracted: Record<string, unknown> | null | undefined
): { cleaned: Record<string, unknown> | null; hasProfanity: boolean } {
  if (!extracted) return { cleaned: extracted ?? null, hasProfanity: false };

  let hasProfanity = false;
  const out: Record<string, unknown> = {};

  for (const [k, v] of Object.entries(extracted)) {
    if (typeof v === 'string') {
      const res = filterProfanity(v);
      if (res.hasProfanity) hasProfanity = true;
      out[k] = res.cleaned;
    } else {
      out[k] = v;
    }
  }

  return { cleaned: out, hasProfanity };
}
