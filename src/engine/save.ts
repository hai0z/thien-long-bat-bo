import { DIFFICULTIES } from '../data/champions';
import type { DifficultyDef, PerfMode, SaveData } from '../types/game';
import { persistNativeSave, readNativeInjectedSave } from './nativeBridge';

const SAVE_KEY = 'tlbb_moba_v3_save';

const DEFAULT_SAVE: SaveData = {
  qi: 150,
  cleared: [],
  meridians: { nham: 0, doc: 0, xung: 0, ky: 0 },
  difficulty: 'cao_thu',
  perfMode: 'high',
};

export interface MeridianStats {
  hpBonus: number;
  omnivamp: number;
  atkMult: number;
  cdMult: number;
  qiRegenMult: number;
  speedBonus: number;
  critChance: number;
}

const meridianStatsCache = new WeakMap<SaveData, MeridianStats>();

function normalizeSaveObj(raw: Record<string, unknown>): SaveData {
  const perfMode: PerfMode = raw.perfMode === 'smooth' ? 'smooth' : 'high';
  return {
    qi: typeof raw.qi === 'number' ? raw.qi : 150,
    cleared: Array.isArray(raw.cleared) ? (raw.cleared as number[]) : [],
    meridians: { nham: 0, doc: 0, xung: 0, ky: 0, ...((raw.meridians as Record<string, number>) || {}) },
    difficulty:
      typeof raw.difficulty === 'string' && DIFFICULTIES[raw.difficulty as keyof typeof DIFFICULTIES]
        ? (raw.difficulty as SaveData['difficulty'])
        : 'cao_thu',
    perfMode,
  };
}

export function loadSave(): SaveData {
  const nativeRaw = readNativeInjectedSave();
  if (nativeRaw && typeof nativeRaw === 'object') {
    return normalizeSaveObj(nativeRaw as Record<string, unknown>);
  }
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return normalizeSaveObj(raw as Record<string, unknown>);
    }
  } catch {
    // ignore storage errors
  }
  return {
    ...DEFAULT_SAVE,
    cleared: [...DEFAULT_SAVE.cleared],
    meridians: { ...DEFAULT_SAVE.meridians },
  };
}

export function persistSave(save: SaveData): void {
  const json = JSON.stringify(save);
  persistNativeSave(json);
  try {
    localStorage.setItem(SAVE_KEY, json);
  } catch {
    // ignore storage quota errors
  }
}

export function getDiff(save: SaveData): DifficultyDef {
  return DIFFICULTIES[save.difficulty] || DIFFICULTIES.cao_thu;
}

export function getMeridianStats(save: SaveData): MeridianStats {
  const cached = meridianStatsCache.get(save);
  if (cached) return cached;
  const m = save.meridians || {};
  const stats: MeridianStats = {
    hpBonus: (m.nham || 0) * 180,
    omnivamp: 0.04 + (m.nham || 0) * 0.015,
    atkMult: 1 + (m.doc || 0) * 0.12,
    cdMult: Math.max(0.58, 1 - (m.xung || 0) * 0.07),
    qiRegenMult: 1 + (m.xung || 0) * 0.16,
    speedBonus: (m.ky || 0) * 15,
    critChance: 0.12 + (m.ky || 0) * 0.05,
  };
  meridianStatsCache.set(save, stats);
  return stats;
}
