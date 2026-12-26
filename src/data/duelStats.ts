import type { ChampionId, ChampionDef } from '../types/game';

// Base HP and attack for duels only. Story units and bosses use the campaign values.
const tuning: Partial<Record<ChampionId, [number,number]>> = {
  tieu_phong: [3160,93],
  doan_du: [3770,165],
  hu_truc: [3760,152],
  cuu_ma_tri: [3870,160],
  mo_dung_phuc: [2840,93],
  du_than_chi: [3380,105],
  mo_dung_bac: [3370,129],
  tieu_vien_son: [3260,94],
  thien_son_dong_lao: [3520,133],
  ly_thu_thuy: [3180,118],
};

export function duelStats(def: ChampionDef) {
  const [hp, atk] = tuning[def.id] ?? [Math.round(def.hp*1.65),def.atk];
  return {hp,atk};
}
