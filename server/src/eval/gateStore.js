import EvalRun from '../models/EvalRun.js';
import EvalResult from '../models/EvalResult.js';
import GateState from '../models/GateState.js';
import { DEFAULT_SETTINGS } from '../pipeline/settings.js';

export async function loadRun(name) {
  const run = await EvalRun.findOne({ name }).lean();
  if (!run) return null;
  const results = await EvalResult.find({ runId: name }).select('-trace').lean(); // traces are large; the gate doesn't need them
  return { run, results };
}

export const getState = () => GateState.findOne({ key: 'main' }).lean();

let cache = { at: 0, settings: null };

// The live app runs on the settings of the approved baseline, so an approved change really goes live.
export async function getLiveSettings() {
  if (cache.settings && Date.now() - cache.at < 60_000) return cache.settings;
  let settings = DEFAULT_SETTINGS;
  try {
    const state = await getState();
    const run = state && (await EvalRun.findOne({ name: state.baselineRun }).select('settings').lean());
    if (run?.settings) {
      const s = run.settings;
      settings = {
        ...DEFAULT_SETTINGS, ...s,
        thresholds: { ...DEFAULT_SETTINGS.thresholds, ...s.thresholds },
        weights: { ...DEFAULT_SETTINGS.weights, ...s.weights },
      };
    }
  } catch (e) {
    console.error('live settings lookup failed, using defaults:', e.message);
  }
  cache = { at: Date.now(), settings };
  return settings;
}