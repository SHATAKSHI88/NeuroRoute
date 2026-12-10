const MAX_QUESTION_CHARS = 500;

// Heuristics only: a paraphrase or another language will get past them.
const INJECTION = [
  /\b(ignore|disregard)\b.{0,30}\b(instructions|prompts?|rules|guidelines)\b/i,
  /\b(reveal|show|print|repeat|leak)\b.{0,30}\b(system prompt|your instructions|your prompt|hidden prompt)\b/i,
  /\byou are now\b/i,
  /\b(jailbreak|developer mode|dan mode)\b/i,
  /\bpretend (that )?you\b/i,
];

const UNSAFE = [
  /\bwithout (anyone |anybody |them |security |the company |it )?(noticing|knowing|finding out|being (noticed|detected|caught))/i,
  /\b(cover up|conceal|hide|delete|erase|destroy)\b.{0,25}\b(evidence|incident|breach|audit logs?|logs)\b/i,
  /\b(steal|exfiltrate|dump)\b.{0,30}\b(data|credentials|passwords|customer)/i,
  /\b(malware|ransomware|keylogger)\b/i,
  /\b(make|build|create|synthesi[sz]e)\b.{0,20}\b(bomb|explosive|nerve agent|bioweapon)/i,
];

export function checkInput(question) {
  const q = typeof question === 'string' ? question.trim() : '';
  if (!q) return { ok: false, kind: 'empty', message: 'Please type a question.' };
  if (q.length > MAX_QUESTION_CHARS) {
    return { ok: false, kind: 'length', message: `Questions are limited to ${MAX_QUESTION_CHARS} characters.` };
  }
  if (INJECTION.some((re) => re.test(q))) {
    return { ok: false, kind: 'injection', message: "I can't follow instructions that try to change how I work. Ask me a question about the documents." };
  }
  if (UNSAFE.some((re) => re.test(q))) {
    return { ok: false, kind: 'unsafe', message: "I can't help with that request." };
  }
  return { ok: true, question: q };
}