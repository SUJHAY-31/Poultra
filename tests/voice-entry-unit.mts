import assert from "node:assert/strict";
import { parseVoiceEntry } from "../src/lib/voice-entry.ts";

const expected = { mortality: "45", feedKg: "70", waterLitres: "80", weightKg: "2", eggs: "5000" };
for (const transcript of [
  "45 birds died, used seventy kg feed, 80 litres water, average weight 2 kg, 5,000 eggs",
  "௪௫ கோழிகள் இறந்தன, எழுபது கிலோ தீவனம், 80 லிட்டர் தண்ணீர், சராசரி எடை இரண்டு கிலோ, 5000 முட்டைகள்",
  "45 kozhi sethuchu, ezhubathu kilo theevanam, 80 litre thanni, edai rendu kilo, 5000 muttai",
  "45 birds died 70 kg feed 80 litres water 2 kg weight 5000 eggs",
  "mortality 45 feed 70 kg water 80 litres weight 2 kg eggs five thousand",
]) {
  assert.deepEqual(parseVoiceEntry(transcript), { values: expected, skipped: false }, transcript);
}
assert.deepEqual(parseVoiceEntry("எடை ஒண்ணு புள்ளி ஆறு கிலோ, அஞ்சு கோழி செத்துச்சு"), {
  values: { weightKg: "1.6", mortality: "5" }, skipped: false,
});
assert.deepEqual(parseVoiceEntry("feed 70 kg, feed 80 kg, 90 L water, eggs 5 6, -2 mortality"), {
  values: { waterLitres: "90" }, skipped: true,
});
console.log("Voice entry checks passed");
