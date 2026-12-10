import { readFile } from 'node:fs/promises';
import { DEFAULT_SETTINGS } from '../pipeline/settings.js';

// Candidate settings are a JSON file with only the fields that change, plus a new "version" name.
export async function loadSettings(path) {
  if (!path) return DEFAULT_SETTINGS;
  const override = JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
  if (!override.version || override.version === DEFAULT_SETTINGS.version) {
    throw new Error('A settings file must set a new "version" name, for example "v2".');
  }
  const unknown = Object.keys(override).filter((k) => !(k in DEFAULT_SETTINGS));
  if (unknown.length) throw new Error(`Unknown settings: ${unknown.join(', ')} (typo?)`);
  return {
    ...DEFAULT_SETTINGS,
    ...override,
    thresholds: { ...DEFAULT_SETTINGS.thresholds, ...override.thresholds },
    weights: { ...DEFAULT_SETTINGS.weights, ...override.weights },
  };
}
