import 'dotenv/config';
import mongoose from 'mongoose';
import { runPipeline } from '../src/pipeline/pipeline.js';
import { DEFAULT_SETTINGS } from '../src/pipeline/settings.js';

const args = process.argv.slice(2);
const flag = (name) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const question = args.filter((a) => !a.startsWith('--')).join(' ');
const mode = args.includes('--fixed') ? 'fixed' : 'router';

// Optional overrides for testing escalation: --fast=0.99  --budget=0.0001
const settings = { ...DEFAULT_SETTINGS };
if (flag('fast')) settings.thresholds = { ...settings.thresholds, fast: Number(flag('fast')) };
if (flag('budget')) settings.budgetUsd = Number(flag('budget'));

await mongoose.connect(process.env.MONGODB_URI);
const t = await runPipeline({ question, mode, settings }); // userId null = shared corpus only
console.log(JSON.stringify({
  ...t,
  retrieved: t.retrieved.map((c) => `${c.score} ${c.docSlug} > ${c.heading}`),
  citations: t.citations.map((c) => `[${c.n}] ${c.docSlug} > ${c.heading}`),
}, null, 2));
await mongoose.disconnect();