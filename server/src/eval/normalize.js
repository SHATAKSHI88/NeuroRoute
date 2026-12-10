// Makes model output and benchmark facts comparable: same characters, same spacing, same case.
export function normalizeText(text) {
  return String(text ?? '')
    .normalize('NFKC') // turns no-break, narrow no-break and thin spaces (and other look-alikes) into plain characters
    .replace(/[​-‍⁠﻿]/g, '') // zero-width characters
    .replace(/[‐-―−]/g, '-') // every kind of dash and minus becomes "-"
    .replace(/[‘’ʼ]/g, "'") // curly apostrophes
    .replace(/[“”]/g, '"')
    .replace(/(\d),(?=\d{3}\b)/g, '$1') // 1,000 -> 1000
    .replace(/(\d)\s+%/g, '$1%') // "25 %" -> "25%"
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A fact matches as a whole word or phrase: "12" must not match "120", and "$8" must not match "$80".
export function factMatches(answer, fact) {
  const f = normalizeText(fact);
  if (!f) return false;
  return new RegExp(`(?<![a-z0-9])${escapeRegExp(f)}(?![a-z0-9])`).test(normalizeText(answer));
}

// Each required fact is a string, or an array of acceptable alternatives. Reports which facts were found.
export function checkFacts(answer, requiredFacts) {
  const results = requiredFacts.map((fact) => {
    const options = Array.isArray(fact) ? fact : [fact];
    return { fact: options[0], found: options.some((o) => factMatches(answer, o)) };
  });
  return {
    results,
    foundCount: results.filter((r) => r.found).length,
    allFound: results.every((r) => r.found),
  };
}
