import 'dotenv/config';
import mongoose from 'mongoose';
import GateState from '../src/models/GateState.js';
import GateDecision from '../src/models/GateDecision.js';
import { evaluateGate } from '../src/eval/gate.js';
import { loadRun, getState } from '../src/eval/gateStore.js';

const args = process.argv.slice(2);
const flag = (n) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);

function printDecision(d) {
  console.log(`\nVerdict: ${d.verdict.toUpperCase()}`);
  if (d.problems) return d.problems.forEach((p) => console.log(`  - ${p}`));
  d.rules.forEach((r) => console.log(`  ${r.passed ? 'PASS' : 'FAIL'}  ${r.title}: ${r.detail}`));
  const ids = (list) => list.map((e) => e.caseId).join(', ') || 'none';
  console.log(`Fixed: ${ids(d.diff.fixed)}`);
  console.log(`Regressed: ${ids(d.diff.regressed)}`);
  console.log(`Unchanged: ${d.diff.unchangedPass.length} pass, ${d.diff.unchangedFail.length} fail`);
  const [b, c] = [d.summaries.baseline.overall, d.summaries.candidate.overall];
  console.log(`Avg cost ${b.avgCostUsd.toFixed(5)} -> ${c.avgCostUsd.toFixed(5)}, avg model time ${(b.avgModelMs / 1000).toFixed(2)}s -> ${(c.avgModelMs / 1000).toFixed(2)}s`);
}

try {
  await mongoose.connect(process.env.MONGODB_URI);

  if (args.includes('--init')) {
    const [baseName, fixedName] = [flag('baseline'), flag('fixed')];
    if (!baseName || !fixedName) throw new Error('Usage: npm run gate -- --init --baseline=<router run> --fixed=<fixed run>');
    const [base, fixed] = await Promise.all([loadRun(baseName), loadRun(fixedName)]);
    if (!base || !fixed) throw new Error('Run not found');
    const bad = [];
    if (base.run.mode !== 'router' || fixed.run.mode !== 'fixed') bad.push('the baseline must be a router run and the reference a fixed run');
    for (const x of [base, fixed]) if (x.run.status !== 'complete' || x.run.devMode) bad.push(`${x.run.name} is not a complete, non-dev run`);
    if (base.run.questionsHash !== fixed.run.questionsHash || base.run.corpusHash !== fixed.run.corpusHash) bad.push('the runs used different questions or corpus');
    if (bad.length) throw new Error(bad.join('\n'));
    await GateState.findOneAndUpdate({ key: 'main' }, { baselineRun: baseName, fixedRun: fixedName }, { upsert: true });
    console.log(`Gate initialised: baseline ${baseName}, fixed reference ${fixedName}`);
  } else {
    const candidateName = flag('candidate');
    if (!candidateName) throw new Error('Usage: npm run gate -- --candidate=<router run> [--dry]');
    const state = await getState();
    if (!state) throw new Error('No gate state yet. Run: npm run gate -- --init --baseline=... --fixed=...');
    const [baseline, candidate, fixed] = await Promise.all([loadRun(state.baselineRun), loadRun(candidateName), loadRun(state.fixedRun)]);
    const decision = evaluateGate({ baseline, candidate, fixed });
    printDecision(decision);
    if (decision.verdict !== 'invalid' && !args.includes('--dry')) {
      await GateDecision.create({
        candidateRun: candidateName, baselineRun: state.baselineRun, fixedRun: state.fixedRun,
        candidateVersion: candidate.run.settingsVersion, baselineVersion: baseline.run.settingsVersion,
        verdict: decision.verdict, rules: decision.rules, diff: decision.diff, summaries: decision.summaries,
      });
      if (decision.verdict === 'approved') {
        await GateState.updateOne({ key: 'main' }, { baselineRun: candidateName });
        console.log(`\nBaseline is now ${candidateName} (settings ${candidate.run.settingsVersion}). The live app picks it up within a minute.`);
      } else {
        console.log(`\nBlocked. The baseline stays ${state.baselineRun}.`);
      }
    }
  }
} catch (e) {
  console.error(`\n${e.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}