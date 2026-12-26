import { useState } from 'react';
import { ARENA_LIST } from '../../data/arenas';
import { CHAMPIONS } from '../../data/champions';
import { gameController } from '../../engine/GameController';
import { getDiff } from '../../engine/save';
import type { ChampionId, DuelConfig, PlayableHeroId, SaveData } from '../../types/game';
import { DifficultyBar } from '../components/DifficultyBar';
import { PortraitCanvas } from '../components/PortraitCanvas';
import { SkillPreviewStage } from '../components/SkillPreviewStage';
import { ModalShell } from './ModalShell';

interface ArenaModalProps {
  save: SaveData;
  cfg: DuelConfig;
}

const PLAYABLE_IDS: PlayableHeroId[] = [
  'tieu_phong',
  'doan_du',
  'hu_truc',
  'cuu_ma_tri',
  'mo_dung_phuc',
  'du_than_chi',
];
const TRIO_IDS: PlayableHeroId[] = ['tieu_phong', 'hu_truc', 'doan_du'];
const BOSS_IDS: ChampionId[] = [
  'cuu_ma_tri',
  'mo_dung_phuc',
  'du_than_chi',
  'dinh_xuan_thu',
  'doan_dien_khanh',
  'vo_danh_than_tang',
];

export function ArenaModal({ save, cfg }: ArenaModalProps) {
  const diff = getDiff(save);
  const [trioPreviewHero, setTrioPreviewHero] = useState<PlayableHeroId>('tieu_phong');

  const modes: Array<{ id: DuelConfig['mode']; title: string; desc: string }> = [
    { id: 'boss', title: '⚔ 1v1 Quyết Đấu Boss', desc: 'Solo Boss 3 Giai Đoạn giằng co (chọn đủ 6 Đại Cao Thủ!).' },
    { id: 'trio', title: '☯ Tam Huynh Đệ Liên Chiến', desc: 'Đổi tự do 1/2/3 Tiêu Phong • Hư Trúc • Đoàn Dự vs 3 Boss!' },
    { id: 'survival', title: '🔥 Vô Lượng Sinh Tồn', desc: 'Càn quét hàng loạt quần địch & Boss vô tận cày Chân Khí!' },
  ];

  const activePreviewHero: PlayableHeroId = cfg.mode === 'trio' ? trioPreviewHero : cfg.hero;

  return (
    <ModalShell seal="VÕ ĐÀI TỰ DO" title="Chọn 6 Đại Cao Thủ & Xem Trước Combo Chiêu Thức" qi={save.qi}>
      <div className="space-y-3">
        <DifficultyBar current={save.difficulty} />

        {/* Game Mode Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => gameController.updateDuelConfig({ mode: m.id })}
              className={`px-3 py-2 text-left border cursor-pointer transition ${
                cfg.mode === m.id ? 'border-[#ffe28a] bg-[#b53020]/30' : 'border-white/15 bg-black/50 hover:border-[#d6ad5e]/45'
              }`}
            >
              <div className="font-bold text-xs sm:text-sm text-[#fff1d4]">{m.title}</div>
              <div className="text-[11px] text-[#cfc2aa] mt-0.5 leading-snug">{m.desc}</div>
            </button>
          ))}
        </div>

        {/* Champion Picker (6 Playable Champions OR Trio Selector) */}
        {cfg.mode !== 'trio' ? (
          <div>
            <div className="text-xs font-bold text-[#f0c464] uppercase tracking-wider mb-1.5">
              1. Chọn Đại Cao Thủ Điều Khiển (6 Tướng — Bấm để xem demo chiêu &amp; combo!)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {PLAYABLE_IDS.map((id) => {
                const c = CHAMPIONS[id];
                const active = cfg.hero === id;
                const isNew = id === 'mo_dung_phuc' || id === 'du_than_chi';
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => gameController.updateDuelConfig({ hero: id })}
                    className={`p-2 text-left border cursor-pointer space-y-1 transition relative ${
                      active
                        ? 'border-[#ffe28a] bg-[#d6a84c]/25 shadow-[0_0_14px_rgba(240,196,100,0.22)]'
                        : 'border-white/15 bg-black/50 hover:border-[#d6ad5e]/45'
                    }`}
                  >
                    {isNew && (
                      <span className="absolute top-1 right-1 px-1 py-0.2 text-[8px] font-bold bg-[#c73424] border border-[#ffe28a] text-[#fff8e0]">
                        MỚI
                      </span>
                    )}
                    <div className="flex items-center gap-1.5">
                      <PortraitCanvas
                        charId={id}
                        width={46}
                        height={46}
                        className="w-10 h-10 rounded border border-[#d6ad5e]/55 bg-black/50 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-[#fff2d6] truncate">{c.name}</div>
                        <div className="text-[9px] text-[#7ce3ff] truncate">{c.role?.split('•')[0].trim()}</div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 p-2 bg-black/45 border border-[#d6ad5e]/35">
            <span className="text-xs font-bold text-[#f0c464] uppercase">Xem chiêu Tam Huynh Đệ (Phím 1/2/3):</span>
            {TRIO_IDS.map((id, i) => (
              <button
                key={id}
                type="button"
                onClick={() => setTrioPreviewHero(id)}
                className={`px-2.5 py-1 text-xs font-bold border cursor-pointer transition ${
                  trioPreviewHero === id
                    ? 'border-[#ffe28a] bg-[#d6a84c]/25 text-[#fff4d8]'
                    : 'border-white/15 bg-black/50 text-[#cfc2aa] hover:border-[#d6ad5e]/55'
                }`}
              >
                {i + 1}. {CHAMPIONS[id].name}
              </button>
            ))}
          </div>
        )}

        {/* LIVE INTERACTIVE SKILL & COMBO PREVIEW STAGE */}
        <SkillPreviewStage heroId={activePreviewHero} />

        {/* Boss & Arena Picker */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {cfg.mode === 'boss' && (
            <div>
              <div className="text-xs font-bold text-[#f0c464] uppercase tracking-wider mb-1.5">
                2. Chọn Đối Thủ Boss
              </div>
              <div className="grid grid-cols-1 gap-1">
                {BOSS_IDS.map((id) => {
                  const b = CHAMPIONS[id];
                  const active = cfg.boss === id;
                  const dispHp = Math.round((b.bossHp || b.hp) * diff.hpMult);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => gameController.updateDuelConfig({ boss: id })}
                      className={`px-2.5 py-1.5 text-left border cursor-pointer flex items-center justify-between ${
                        active ? 'border-[#ff8a6b] bg-[#b53020]/30' : 'border-white/15 bg-black/50 hover:border-[#d6ad5e]/45'
                      }`}
                    >
                      <span className="text-xs font-bold text-[#fff1d4]">
                        <span className="seal px-1.5 py-0.5 text-[10px] mr-1.5">{b.seal}</span>
                        {b.name}
                      </span>
                      <span className="text-[11px] font-mono text-[#ffbe85]">{dispHp.toLocaleString()} HP</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className={cfg.mode !== 'boss' ? 'md:col-span-2' : ''}>
            <div className="text-xs font-bold text-[#f0c464] uppercase tracking-wider mb-1.5">
              {cfg.mode === 'boss' ? '3.' : '2.'} Chọn Võ Đài 2.5D
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {ARENA_LIST.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => gameController.updateDuelConfig({ arena: a.id })}
                  className={`px-2.5 py-1.5 text-left border cursor-pointer ${
                    cfg.arena === a.id
                      ? 'border-[#7ee8ff] bg-[#1c5c94]/35'
                      : 'border-white/15 bg-black/50 hover:border-[#d6ad5e]/45'
                  }`}
                >
                  <div className="text-xs font-bold text-[#fff2d6] truncate">{a.name.split('•')[0].trim()}</div>
                  <div className="text-[10px] text-[#9eb4cc] truncate">{a.name.split('•')[1] || ''}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="sticky -bottom-4 sm:-bottom-5 z-10 -mx-4 sm:-mx-5 -mb-4 sm:-mb-5 px-4 sm:px-5 py-2.5 bg-[#0d1017]/98 border-t border-[#d6ad5e]/40 flex items-center justify-between gap-2 backdrop-blur-sm">
          <span className="text-[11px] text-[#cfc2aa] hidden sm:inline">{diff.desc}</span>
          <button
            type="button"
            onClick={() => gameController.launchFreeArenaFromCfg()}
            className="wx-btn wx-btn-primary text-sm sm:text-base !px-7 !py-2 ml-auto"
          >
            ⚔ VÀO VÕ ĐÀI NGAY! ({diff.name})
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
