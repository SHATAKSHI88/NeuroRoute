import 'dotenv/config';
import mongoose from 'mongoose';
import { retrieve } from '../src/rag/retrieve.js';
import { generateAnswer } from '../src/pipeline/answer.js';
import { DEFAULT_SETTINGS } from '../src/pipeline/settings.js';

if (process.env.DEV_MODE === 'true') {
  console.error('Set DEV_MODE=false in .env first. The probe must hit the real models.');
  process.exit(1);
}

// Rough checks for the probe only. The real grading comes in Phase 7.
const QUESTIONS = [
  { id: 'U-01', facts: ['local law'], question: 'If I resign with vacation days still unused, will the company pay me for them?' },
  { id: 'U-02', facts: ['2 hours', 'severity 2', 'security@quillmark.example'], question: 'My work laptop was stolen from my car this morning. Who do I tell, how quickly, and how seriously is this treated?' },
  { id: 'U-03', facts: [], question: 'Does Quillmark hold a SOC 2 certification?' },
  { id: 'U-04', facts: ['30 days', '10%'], question: 'Since annual plans can be refunded in full within 60 days, can a customer who bought 45 days ago get everything back?' },
  { id: 'U-05', facts: ['4 hours', 'uptime commitment'], question: "We're on the Team plan. Will we get a first response within 15 minutes on a P1 ticket, and a credit if uptime drops to 99.5%?" },
];
const SLOTS = ['fast', 'standard', 'baseline']; // 20b low, 120b low, 120b medium

await mongoose.connect(process.env.MONGODB_URI);
const totals = Object.fromEntries(SLOTS.map((s) => [s, { calls: 0, tokens: 0, ms: 0 }]));

for (const q of QUESTIONS) {
  const chunks = await retrieve(q.question, { userId: null, k: DEFAULT_SETTINGS.topK });
  console.log(`\n${q.id}  best retrieval ${chunks[0].score.toFixed(3)} (${chunks[0].docSlug})`);
  for (const slot of SLOTS) {
    try {
      const { call, parsed } = await generateAnswer({ slot, question: q.question, chunks, settings: DEFAULT_SETTINGS });
      const visible = Math.ceil(call.text.length / 4); // rough size of the JSON we actually got back
      const hidden = Math.max(0, call.completionTokens - visible);
      const answer = (parsed?.answer ?? '').toLowerCase();
      const hits = q.facts.filter((f) => answer.includes(f)).length;
      totals[slot].calls++;
      totals[slot].tokens += call.promptTokens + call.completionTokens;
      totals[slot].ms += call.latencyMs;
      console.log(
        `  ${slot.padEnd(9)} ${call.model.padEnd(20)} in ${String(call.promptTokens).padStart(4)} out ${String(call.completionTokens).padStart(4)} (~${hidden} hidden)  ${String(call.latencyMs).padStart(5)} ms  found=${parsed?.found} cited=${JSON.stringify(parsed?.cited)} self=${parsed?.self}  facts ${hits}/${q.facts.length}${call.truncated ? '  TRUNCATED' : ''}${call.cached ? '  (cached)' : ''}`
      );
    } catch (e) {
      console.log(`  ${slot.padEnd(9)} FAILED: ${e.message}`);
    }
  }
}

console.log('\nAverage per call, and projected tokens for a 45-question run:');
for (const [slot, t] of Object.entries(totals)) {
  if (!t.calls) continue;
  console.log(`  ${slot.padEnd(9)} ${Math.round(t.tokens / t.calls)} tokens/call, ${Math.round(t.ms / t.calls)} ms/call  ->  about ${Math.round((t.tokens / t.calls) * 45)} tokens per 45 questions`);
}
await mongoose.disconnect();