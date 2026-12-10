import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import Document from '../models/Document.js';
import EvalRun from '../models/EvalRun.js';
import EvalResult from '../models/EvalResult.js';
import { runPipeline } from '../pipeline/pipeline.js';
import { embedTexts } from '../rag/embeddings.js';
import { loadCases } from './cases.js';
import { judgeAnswer } from './judge.js';
import { buildResult, infraErrorResult, needsJudge } from './grade.js';
import { summarize } from './metrics.js';

const META = new URL('../../benchmark/meta.json', import.meta.url);
const hashOf = (obj) => createHash('sha256').update(JSON.stringify(obj)).digest('hex').slice(0, 16);

async function corpusFingerprint() {
  const docs = await Document.find({ source: 'corpus' }).select('slug corpusHash').lean();
  const hashes = new Set(docs.map((d) => d.corpusHash));
  if (!docs.length || hashes.size !== 1) throw new Error('The corpus is missing or has mixed hashes. Run: npm run ingest');
  return { hash: [...hashes][0], slugs: new Set(docs.map((d) => d.slug)) };
}

// Runs `worker` over `items`, at most `limit` at a time.
async function pool(items, limit, worker) {
  let next = 0;
  const lanes = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) await worker(items[next++]);
  });
  await Promise.all(lanes);
}

export async function runEval({ mode, runName, settings, concurrency = 2, regrade = false, only = null, allowDev = false, log = console.log }) {
  const devMode = process.env.DEV_MODE === 'true';
  if (devMode && !allowDev) {
    throw new Error('DEV_MODE=true sends every Groq slot to the 20b model, so these results would not be real. Set DEV_MODE=false (or pass --allow-dev for a throwaway test).');
  }

  const { cases: allCases, questionsHash } = await loadCases();
  const corpus = await corpusFingerprint();
  const expected = JSON.parse((await readFile(META, 'utf8')).replace(/^\uFEFF/, '')).corpusHash;
  if (corpus.hash !== expected) {
    throw new Error(`The corpus hash is ${corpus.hash}, but the benchmark expects ${expected}. The corpus is frozen: re-run npm run ingest with the original files.`);
  }
  for (const c of allCases) {
    for (const d of c.gold_docs) if (!corpus.slugs.has(d)) throw new Error(`${c.id}: gold document "${d}" is not in the corpus`);
  }

  let cases = allCases;
  if (only) {
    const unknown = only.filter((id) => !allCases.some((c) => c.id === id));
    if (unknown.length) throw new Error(`Unknown case ids: ${unknown.join(', ')}`);
    cases = allCases.filter((c) => only.includes(c.id));
  }
  const subset = cases.length !== allCases.length;
  const caseIds = cases.map((c) => c.id);
  const settingsHash = hashOf(settings);

  // A run is fingerprinted. Resuming one with different settings, corpus or questions would mix incomparable results.
  let run = await EvalRun.findOne({ name: runName });
  if (run) {
    const same = run.mode === mode && run.settingsHash === settingsHash && run.corpusHash === corpus.hash &&
      run.questionsHash === questionsHash && run.devMode === devMode && run.caseIds.join() === caseIds.join();
    if (!same) throw new Error(`A run named "${runName}" already exists with a different configuration. Choose a new --run name.`);
    await EvalRun.updateOne({ name: runName }, { status: 'running' });
    log(`Resuming run "${runName}"`);
  } else {
    run = await EvalRun.create({
      name: runName, mode, status: 'running', settingsVersion: settings.version, settings, settingsHash,
      corpusHash: corpus.hash, questionsHash, caseIds, caseCount: cases.length, subset, devMode, startedAt: new Date(),
    });
    log(`Starting run "${runName}": mode=${mode}, settings=${settings.version}, ${cases.length} cases`);
  }

  // Work out what is left: new cases, cases that hit an infrastructure error, and cases whose judge call failed.
  const existing = new Map((await EvalResult.find({ runId: runName }).lean()).map((r) => [r.caseId, r]));
  const todo = [];
  for (const tc of cases) {
    const prev = existing.get(tc.id);
    if (!prev || prev.infraError) todo.push({ tc, kind: 'run' });
    else if (regrade || prev.judge?.error || (needsJudge(tc, prev.trace) && !prev.judge)) todo.push({ tc, kind: 'regrade', prev });
  }
  if (!todo.length) log('Nothing left to do for this run.');

  const toRun = todo.filter((t) => t.kind === 'run');
  if (toRun.length) {
    // Embed every question in one go. Each pipeline call then finds its question vector in the cache.
    log(`Embedding ${toRun.length} questions...`);
    await embedTexts(toRun.map((t) => t.tc.question), { taskType: 'RETRIEVAL_QUERY', cache: true });
  }

  const usd = (n) => `$${n.toFixed(5)}`;
  let done = 0;
  await pool(todo, concurrency, async ({ tc, kind, prev }) => {
    let result;
    if (kind === 'run') {
      let trace = null;
      try {
        trace = await runPipeline({ question: tc.question, userId: null, mode, settings }); // userId null = shared corpus only
      } catch (e) {
        result = infraErrorResult(tc, e.message);
      }
      if (trace) {
        const judge = needsJudge(tc, trace)
          ? await judgeAnswer({ question: tc.question, expected: tc.expected_answer, answer: trace.answer })
          : null;
        result = buildResult(tc, trace, judge);
      }
    } else {
      const trace = prev.trace; // regrade: reuse the stored answer, only grade again
      const judge = needsJudge(tc, trace)
        ? await judgeAnswer({ question: tc.question, expected: tc.expected_answer, answer: trace.answer })
        : null;
      result = buildResult(tc, trace, judge);
    }
    await EvalResult.findOneAndUpdate({ runId: runName, caseId: tc.id }, { ...result, runId: runName }, { upsert: true });
    done++;
    log(
      `[${done}/${todo.length}] ${tc.id.padEnd(5)} ${tc.category.padEnd(12)} ${result.pass ? 'PASS' : 'FAIL'}  ` +
      `${String(result.path).padEnd(9)} ${usd(result.costUsd)}  ${(result.llmLatencyMs / 1000).toFixed(1)}s` +
      (result.pass ? '' : `  ${result.reason}`)
    );
  });

  const results = await EvalResult.find({ runId: runName, caseId: { $in: caseIds } }).lean();
  const incomplete = results.length < cases.length || results.some((r) => r.infraError || r.judge?.error);
  const status = subset ? 'subset' : incomplete ? 'partial' : 'complete';
  await EvalRun.updateOne({ name: runName }, { status, summary: summarize(results), finishedAt: new Date() });
  return { run: await EvalRun.findOne({ name: runName }).lean(), results };
}
