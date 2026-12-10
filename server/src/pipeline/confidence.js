const STOP = new Set([
  'the', 'and', 'for', 'are', 'was', 'were', 'that', 'this', 'with', 'from', 'have', 'has', 'had', 'will',
  'can', 'not', 'but', 'you', 'your', 'our', 'their', 'any', 'all', 'per', 'its', 'may', 'must', 'should',
  'would', 'could', 'than', 'then', 'when', 'what', 'which', 'who', 'how', 'into', 'out', 'off', 'also',
  'only', 'each', 'such', 'these', 'those', 'there', 'here', 'been', 'being', 'does', 'did', 'one', 'two',
]);

// Lowercased content words, with a crude plural fix ("days" -> "day"). Numbers are kept: they matter most.
function contentWords(text) {
  const words = new Set();
  for (const raw of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    if (STOP.has(raw)) continue;
    if (raw.length < 3 && !/^\d+$/.test(raw)) continue;
    words.add(raw.length > 3 ? raw.replace(/s$/, '') : raw);
  }
  return words;
}

// Share of the answer's content words that appear in the evidence text (0 to 1).
export function groundingScore(answer, evidenceTexts) {
  const answerWords = contentWords(answer);
  if (!answerWords.size) return 0;
  const evidence = contentWords(evidenceTexts.join(' '));
  let hits = 0;
  for (const w of answerWords) if (evidence.has(w)) hits++;
  return hits / answerWords.size;
}

// Weighted average of the signals we have. A missing signal (null) is dropped and the weights renormalised.
export function combineConfidence(parts, weights) {
  let sum = 0;
  let total = 0;
  for (const [name, value] of Object.entries(parts)) {
    if (value === null || value === undefined) continue;
    sum += weights[name] * value;
    total += weights[name];
  }
  return total ? sum / total : 0;
}