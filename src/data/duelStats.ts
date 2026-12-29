import type { ChampionId, ChampionDef } from '../types/game';

// Base HP and attack for Solo PvP duels (~1.65x base HP, role-accurate ATK).
// Story units and bosses use the campaign values in champions.ts.
const tuning: Partial<Record<ChampionId, [number, number]>> = {
  tieu_vien_son: [3635, 113],
  du_than_chi: [3615, 112],
  tieu_phong: [3580, 114],
  hu_truc: [3470, 119],
  mo_dung_bac: [3175, 108],
  mo_dung_phuc: [3320, 120],
  thien_son_dong_lao: [3315, 118],
  cuu_ma_tri: [3270, 122],
  ly_thu_thuy: [3210, 112],
  doan_du: [3205, 124],
};

export function duelStats(def: ChampionDef) {
  const [hp, atk] = tuning[def.id] ?? [Math.round(def.hp * 1.65), def.atk];
  return { hp, atk };
}
