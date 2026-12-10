import 'dotenv/config';
import mongoose from 'mongoose';
import { runEval } from '../src/eval/runner.js';
import { loadSettings } from '../src/eval/loadSettings.js';
import { formatRunReport } from '../src/eval/report.js';

const args = process.argv.slice(2);
const flag = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

const mode = flag('mode');
if (!['fixed', 'router'].includes(mode)) {
  console.error('Usage: npm run eval -- --mode=fixed|router [--run=NAME] [--only=U-01,U-02] [--settings=file.json] [--concurrency=2] [--regrade] [--allow-dev]');
  process.exit(1);
}

try {
  const settings = await loadSettings(flag('settings'));
  const only = flag('only')?.split(',').map((s) => s.trim()).filter(Boolean) ?? null;
  const runName = flag('run') ?? (only ? `smoke-${mode}-${Date.now()}` : `${mode}-${settings.version}`);

  await mongoose.connect(process.env.MONGODB_URI);
  const { run, results } = await runEval({
    mode, runName, settings, only,
    concurrency: Math.max(1, Number(flag('concurrency')) || 2),
    regrade: args.includes('--regrade'),
    allowDev: args.includes('--allow-dev'),
  });
  console.log(`\n${formatRunReport(run, results)}`);
} catch (e) {
  console.error(`\n${e.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
