import { PATHS } from './settings.js';

// runPath(path) runs one path and returns { path, confidence, costUsd, answer, ... }.
// It is passed in so this loop can be tested without any API.
export async function runWithEscalation({ startPath, runPath, settings, spentSoFar = 0 }) {
  const attempts = [];
  const escalations = [];
  let path = startPath;
  let spent = spentSoFar;
  let budgetStopped = false;
  let rescued = false; // a "not found" answer is escalated at most once

  for (;;) {
    const attempt = await runPath(path);
    attempts.push(attempt);
    spent += attempt.costUsd;

    const next = PATHS[PATHS.indexOf(path) + 1]; // undefined after "careful"
    if (!next) break;

    let reason;
    if (attempt.answer?.found === false) {
      // "Not found" has no confidence to measure. Ask one stronger model to confirm, then accept either result.
      const canRescue = !rescued && (settings.rescueAbstainFrom ?? []).includes(path);
      if (!canRescue) break;
      rescued = true;
      reason = `${path} could not find an answer, asking ${next} to confirm`;
    } else if (attempt.confidence < settings.thresholds[path]) {
      reason = `confidence ${attempt.confidence.toFixed(2)} below ${settings.thresholds[path]} on ${path}`;
    } else {
      break;
    }

    if (spent >= settings.budgetUsd) {
      budgetStopped = true;
      escalations.push({ from: path, to: null, reason: `budget exhausted ($${spent.toFixed(4)} of $${settings.budgetUsd})` });
      break;
    }
    escalations.push({ from: path, to: next, reason });
    path = next;
  }
  return { final: attempts[attempts.length - 1], attempts, escalations, budgetStopped };
}
