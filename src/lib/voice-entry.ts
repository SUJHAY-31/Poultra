import type { Fields, Measurement } from "./smart-entry";

const aliases: Record<Measurement, string> = {
  mortality: "mortality|dead|died|இறப்பு|இறந்தது|இறந்தன|இறந்துடுச்சு|செத்தது|செத்துச்சு|seththuchu|sethuchu|seththu|sethathu|sethuchchi|iranthathu|irandhathu",
  feedKg: "feed|தீவனம்|தீனி|theevanam|thevanam|theeni|teeni",
  waterLitres: "water|தண்ணீர்|தண்ணி|நீர்|thanneer|thannir|thanni|tanni",
  weightKg: "average body weight|average weight|body weight|weight|சராசரி எடை|எடை|வெயிட்|edai|yedai",
  eggs: "eggs|முட்டைகள்|முட்டை|muttai|muttaigal|mutta",
};

const numberWords = [
  "zero|பூஜ்ஜியம்|சுழியம்|poojiyam", "one|ஒன்று|ஒரு|ஒண்ணு|onnu|ondru|oru",
  "two|இரண்டு|ரெண்டு|இரு|rendu|irandu", "three|மூன்று|மூணு|moonu|moondru",
  "four|நான்கு|நாலு|naalu|naangu", "five|ஐந்து|அஞ்சு|anju|aindhu",
  "six|ஆறு|aaru|aru", "seven|ஏழு|ezhu|elu", "eight|எட்டு|ettu",
  "nine|ஒன்பது|ஒம்பது|onbadhu|ombodhu", "ten|பத்து|pathu|patthu",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen",
  "eighteen", "nineteen", "twenty|இருபது|irubathu", "", "", "", "", "", "", "", "", "",
  "thirty|முப்பது|muppathu", "", "", "", "", "", "", "", "", "",
  "forty|நாற்பது|naarpathu", "", "", "", "", "", "", "", "", "",
  "fifty|ஐம்பது|aimbathu", "", "", "", "", "", "", "", "", "",
  "sixty|அறுபது|arubathu", "", "", "", "", "", "", "", "", "",
  "seventy|எழுபது|ezhubathu", "", "", "", "", "", "", "", "", "",
  "eighty|எண்பது|enbathu", "", "", "", "", "", "", "", "", "",
  "ninety|தொண்ணூறு|thonnooru",
];
const words = new Map(numberWords.flatMap((group, value) =>
  group ? group.split("|").map(word => [word, value] as const) : [],
));
const scales = new Map(Object.entries({
  hundred: 100, நூறு: 100, nooru: 100, thousand: 1000, ஆயிரம்: 1000, aayiram: 1000,
}));
const decimalWords = new Set(["point", "புள்ளி", "pulli"]);
const noise = /^(?:is|was|are|of|for|the|collected|laid|used|consumed|drank|birds?|chickens?|kg|kgs|kilos?|kilograms?|l|litres?|liters?|கிலோ|கிலோகிராம்|லிட்டர்|கோழி|கோழிகள்|பறவைகள்|குடிச்சது|குடித்தது|சாப்பிட்டது|சாப்டுச்சு|போட்டது|போட்டுச்சு|kozhi|kolzhi|kudichathu|kudichuchu|sapttuchu|saapittathu|pottuchu)$/u;
const fields = Object.entries(aliases).flatMap(([key, group]) =>
  group.split("|").map(alias => [alias, key as Measurement] as const),
).sort(([a], [b]) => b.length - a.length);
const anchor = new RegExp(`(?<![\\p{L}\\p{M}])(?:${fields.map(([alias]) => alias).join("|")})(?![\\p{L}\\p{M}])`, "gu");

function readQuantity(tokens: string[]) {
  if (tokens.length === 1 && /^\d+(?:\.\d+)?$/.test(tokens[0])) return tokens[0];
  let whole = 0;
  let subtotal = 0;
  let fraction = "";
  let decimal = false;
  let previous = -1;
  for (const token of tokens) {
    if (decimalWords.has(token) && !decimal && previous >= 0) {
      decimal = true;
      continue;
    }
    const digit = words.get(token) ?? (/^\d+$/.test(token) ? Number(token) : undefined);
    if (decimal && digit !== undefined && digit < 10) {
      fraction += digit;
      continue;
    }
    const scale = scales.get(token);
    if (!decimal && scale !== undefined) {
      subtotal = (subtotal || 1) * scale;
      if (scale >= 1000) {
        whole += subtotal;
        subtotal = 0;
      }
      previous = -1;
      continue;
    }
    if (decimal || digit === undefined || (previous >= 0 && !(previous >= 20 && previous % 10 === 0 && digit < 10))) return undefined;
    subtotal += digit;
    previous = digit;
  }
  if (tokens.length === 0 || (decimal && !fraction)) return undefined;
  return String(whole + subtotal) + (decimal ? `.${fraction}` : "");
}

export function parseVoiceEntry(transcript: string): { values: Fields; skipped: boolean } {
  const values: Fields = {};
  const duplicates = new Set<Measurement>();
  let skipped = false;
  const normalized = transcript.normalize("NFC").toLowerCase()
    .replace(/[௦-௯]/g, digit => String(digit.charCodeAt(0) - 0x0be6))
    .replace(/(\d),(?=\d{3}(?:\D|$))/g, "$1")
    .replace(/\beggs?\b/g, "eggs");
  for (const clause of normalized.split(/[,;\n!?]|\.(?!\d)|\band\b|\bplus\b|மற்றும்/gu)) {
    const matches = [...clause.matchAll(anchor)];
    const gaps = matches.map((match, index) => clause.slice(
      index ? matches[index - 1].index! + matches[index - 1][0].length : 0,
      match.index,
    ));
    const last = matches.at(-1);
    gaps.push(last ? clause.slice(last.index! + last[0].length) : clause);
    const quantities = gaps.map(gap => readQuantity(gap.trim().split(/\s+/).filter(token => token && !noise.test(token))));
    if (!clause.trim()) continue;
    // For unpunctuated speech, accept only a consistent quantity-first or field-first order.
    const before = quantities.slice(0, matches.length);
    const after = quantities.slice(1);
    const prefix = before.every(Boolean) && !quantities.at(-1);
    const suffix = after.every(Boolean) && !quantities[0];
    if (!matches.length || prefix === suffix || gaps.some(gap => /[-−]/.test(gap))) {
      skipped = true;
      continue;
    }
    matches.forEach((match, index) => {
      const key = fields.find(([alias]) => alias === match[0])![1];
      if (values[key] !== undefined || duplicates.has(key)) {
        delete values[key];
        duplicates.add(key);
        skipped = true;
        return;
      }
      values[key] = (prefix ? before : after)[index];
    });
  }
  return { values, skipped };
}
