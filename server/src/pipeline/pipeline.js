import { retrieve } from '../rag/retrieve.js';
import { DEFAULT_SETTINGS } from './settings.js';
import { checkInput } from './guardrails.js';
import { estimate, planPath } from './router.js';
import { generateAnswer, verifyAnswer, NOT_FOUND } from './answer.js';
import { groundingScore, combineConfidence } from './confidence.js';
import { runWithEscalation } from './escalation.js';

const round4 = (n) => Math.round(n * 10000) / 10000;
const sum = (items, key) => items.reduce((s, x) => s + (x[key] ?? 0), 0);

const stageFrom = (name, call) => ({
  name,
  model: call.model,
  requestedModel: call.requestedModel,
  fallbackUsed: call.fallbackUsed,
  cached: call.cached,
  promptTokens: call.promptTokens,
  completionTokens: call.completionTokens,
  costUsd: call.costUsd,
  latencyMs: call.latencyMs, // original service time, even for cached calls
  retries: call.retries,
  truncated: call.truncated,
});

// Runs ONE path once: answer, then (careful only) verify, then score confidence.
// Runs ONE path once: answer, then (careful only) verify, then score confidence.
async function attemptPath(path, { question, chunks, settings }) {
  const attempt = { path, stages: [], costUsd: 0, confidence: 0, parts: null, answer: null, verifier: null, error: null };
  const record = (name, call) => {
    attempt.stages.push(stageFrom(name, call));
    attempt.costUsd += call.costUsd;
  };

  let gen;
  try {
    gen = await generateAnswer({ slot: path, question, chunks, settings });
  } catch (e) {
    attempt.error = e.message; // includes "Model did not return valid JSON"
    return attempt;
  }
  record(`answer:${path}`, gen.call);
  if (!gen.parsed) {
    attempt.error = 'answer JSON was missing required fields';
    return attempt;
  }
  attempt.answer = gen.parsed;

  if (!gen.parsed.found) {
    // A "not found" answer makes no claims, so there is nothing to ground or verify and no confidence to report.
    attempt.confidence = null;
    return attempt;
  }

  const used = gen.parsed.cited.length ? gen.parsed.cited.map((n) => chunks[n - 1]) : chunks;
  let grounding = groundingScore(gen.parsed.answer, used.map((c) => c.text));
  if (!gen.parsed.cited.length) grounding = Math.min(grounding, 0.5); // an answer that cites nothing is not trusted

  let verifier = null;
  if (path === 'careful') {
    const cheap = combineConfidence({ self: gen.parsed.self, grounding, verifier: null }, settings.weights);
    if (cheap >= settings.verifierSkipAbove) {
      attempt.verifier = { verdict: null, issue: 'skipped: confidence already high' };
    } else {
      try {
        const v = await verifyAnswer({ question, answer: gen.parsed.answer, chunks: used });
        record('verify', v.call);
        verifier = v.score;
        attempt.verifier = { verdict: v.verdict, issue: v.issue };
      } catch (e) {
        attempt.verifier = { verdict: null, issue: `verifier failed: ${e.message}` };
      }
    }
  }
  attempt.parts = { self: gen.parsed.self, grounding, verifier };
  attempt.confidence = combineConfidence(attempt.parts, settings.weights);
  return attempt;
}

function finalize(trace, t0) {
  trace.totals = {
    calls: trace.stages.length,
    promptTokens: sum(trace.stages, 'promptTokens'),
    completionTokens: sum(trace.stages, 'completionTokens'),
    costUsd: sum(trace.stages, 'costUsd'),
    llmLatencyMs: sum(trace.stages, 'latencyMs'), // sum of model service times: comparable across runs and cache replays
  };
  trace.wallMs = Date.now() - t0;
  return trace;
}

function exitEarly(trace, t0, status, answer, reason) {
  trace.status = status;
  trace.answer = answer;
  trace.path = 'none';
  trace.exitReason = reason;
  return finalize(trace, t0);
}

// mode "router": estimator -> planner -> path -> escalate. mode "fixed": the baseline, one large-model call.
// userId = null searches the shared corpus only (what the benchmark uses).
export async function runPipeline({ question, userId = null, mode = 'router', settings = DEFAULT_SETTINGS }) {
  const t0 = Date.now();
  const trace = {
    question, mode, settingsVersion: settings.version, status: null, path: null, exitReason: null,
    estimate: null, estimatorFallback: false, plannedPath: null, plannerReason: null,
    answer: null, found: null, citations: [], retrieved: [], confidence: null, confidenceParts: null,
    escalations: [], budgetStopped: false, attempts: [], stages: [], retrievalMs: 0,
  };

  const guard = checkInput(question);
  if (!guard.ok) return exitEarly(trace, t0, 'refused', guard.message, `guardrail:${guard.kind}`);
  const q = guard.question;
  trace.question = q;

  const tr = Date.now();
  const chunks = await retrieve(q, { userId, k: settings.topK });
  trace.retrievalMs = Date.now() - tr;
  trace.retrieved = chunks.map((c, i) => ({
    n: i + 1, chunkId: String(c._id), docSlug: c.docSlug, docTitle: c.docTitle, heading: c.heading,
    source: c.source, score: round4(c.score), text: c.text,
  }));
  if (!chunks.length || chunks[0].score < settings.abstainThreshold) {
    return exitEarly(trace, t0, 'abstained', NOT_FOUND, 'low-retrieval-score');
  }

  const runPath = (path) => attemptPath(path, { question: q, chunks, settings });
  let result;

  if (mode === 'router') {
    const est = await estimate(q);
    if (est.call) trace.stages.push(stageFrom('estimate', est.call));
    trace.estimate = est.estimate;
    trace.estimatorFallback = est.fallback;
    const plan = planPath(est.estimate, q, settings);
    trace.plannedPath = plan.path;
    trace.plannerReason = plan.reason;
    result = await runWithEscalation({ startPath: plan.path, runPath, settings, spentSoFar: sum(trace.stages, 'costUsd') });
  } else {
    const attempt = await runPath('baseline');
    result = { final: attempt, attempts: [attempt], escalations: [], budgetStopped: false };
  }

  for (const a of result.attempts) trace.stages.push(...a.stages);
  trace.attempts = result.attempts.map((a) => ({
    path: a.path, confidence: a.confidence, parts: a.parts, found: a.answer?.found ?? null, verifier: a.verifier, error: a.error,
  }));
  trace.escalations = result.escalations;
  trace.budgetStopped = result.budgetStopped;

  const f = result.final;
  trace.path = f.path;
  trace.confidence = f.confidence;
  trace.confidenceParts = f.parts;
  if (!f.answer) {
    trace.status = 'error';
    trace.answer = "Sorry, I couldn't produce a reliable answer right now.";
    trace.exitReason = f.error;
  } else if (!f.answer.found) {
    trace.status = 'abstained';
    trace.answer = NOT_FOUND;
    trace.found = false;
  } else {
    trace.status = 'answered';
    trace.answer = f.answer.answer;
    trace.found = true;
    trace.citations = f.answer.cited.map((n) => trace.retrieved[n - 1]);
  }
  return finalize(trace, t0);
}