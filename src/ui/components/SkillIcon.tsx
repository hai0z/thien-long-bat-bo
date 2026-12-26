import { memo, useId } from 'react';
import type { SkillDef } from '../../types/game';

// Artwork in a 32-unit square. Each entry has a silhouette and an inset detail.
const emblems: Record<string, [string, string]> = {
  tp_q: [
    'M2 19L9 12L4 4L14 9L21 4L19 10L29 15L28 20L19 20L25 24L16 23L9 30L11 21Z',
    'M12 12L20 16L15 16ZM24 15L27 17L24 17ZM5 17L12 15L7 20Z',
  ],
  tp_w: [
    'M2 14Q8 1 21 5L14 7Q32 11 23 23L23 18Q13 33 4 19L10 23Q3 11 16 11L11 15Q12 21 18 17L19 12Q12 6 2 14Z',
    'M14 25Q30 24 28 11Q35 24 14 29Z',
  ],
  tp_e: ['M2 27L10 19L4 12L13 17L16 2L19 17L28 12L22 19L30 27L16 22Z', 'M12 24L16 18L20 24L16 30Z'],
  tp_r: [
    'M15 30Q1 25 5 10L10 15Q9 8 18 2Q16 11 22 13L25 6Q32 26 15 30Z',
    'M10 22L14 16L16 20L20 14L21 24L16 28Z',
  ],
  dd_q: [
    'M3 27L8 21L5 16L11 18L23 5L30 2L27 9L14 21L16 27L11 24L5 30Z',
    'M11 20L28 4L13 22ZM2 20L10 8L17 5Z',
  ],
  dd_w: [
    'M16 2A14 14 0 1 1 16 30A14 14 0 1 1 16 2Z',
    'M16 3A13 13 0 0 0 16 29A6.5 6.5 0 0 1 16 16A6.5 6.5 0 0 0 16 3ZM16 7a2.2 2.2 0 1 0 .01 0M16 21a2.2 2.2 0 1 0 .01 0',
  ],
  dd_e: [
    'M4 17Q1 4 19 3L13 7Q26 4 29 19L24 15Q28 28 11 29L17 25Q4 28 3 14Z',
    'M9 16A7 7 0 1 1 23 16A7 7 0 1 1 9 16Z',
  ],
  dd_r: ['M16 1L19 11L29 8L22 16L29 24L19 21L16 31L13 21L3 24L10 16L3 8L13 11Z', 'M16 8L19 16L16 24L13 16Z'],
  ht_q: [
    'M14 2H18L17 12L26 6L29 10L20 16L29 22L26 26L17 20L18 30H14L15 20L6 26L3 22L12 16L3 10L6 6L15 12Z',
    'M16 11L21 16L16 21L11 16Z',
  ],
  ht_w: ['M3 7L16 2L29 7Q29 22 16 30Q3 22 3 7Z', 'M8 9L16 6L23 9L16 13V25Q9 19 8 9Z'],
  ht_e: [
    'M16 29Q2 26 2 12L9 16L8 6L13 10L16 2L19 10L24 6L23 16L30 12Q30 26 16 29Z',
    'M16 8L19 16L16 26L13 16ZM6 18L12 20L14 26Z',
  ],
  ht_r: [
    'M16 2Q-3 13 12 28Q4 26 2 17Q1 5 16 2M16 30Q35 19 20 4Q28 6 30 15Q31 27 16 30M16 6L21 16L16 26L11 16Z',
    'M16 11L19 16L16 21L13 16Z',
  ],
  cmt_q: ['M7 27L15 18L12 24L29 6L24 5L25 1L6 17L13 14L2 23Z', 'M9 29L19 23L16 29ZM3 13L12 5L7 13Z'],
  cmt_w: ['M4 30Q29 13 11 2Q36 9 20 24L22 17L15 26L14 22Z', 'M7 22Q17 14 6 9Q16 11 15 16Z'],
  cmt_e: [
    'M6 27L1 15L4 12L9 17L7 6L11 5L13 12V2H17V12L20 3L24 5L21 14L26 8L29 11L24 24L19 29Z',
    'M16 13L18 17L23 19L18 21L16 26L14 21L9 19L14 17Z',
  ],
  cmt_r: [
    'M16 1L21 6L29 6L27 14L31 20L23 23L19 30L12 26L4 28L5 20L1 14L8 10L9 3Z',
    'M16 7A9 9 0 1 1 15.99 7ZM16 10L22 16L16 22L10 16Z',
  ],
  mdp_q: [
    'M16 1L19 13L31 16L19 19L16 31L13 19L1 16L13 13Z',
    'M5 2L7 6L11 8L7 9L5 13L4 9L0 7L4 6ZM25 19L27 23L31 25L27 26L25 31L24 26L20 25L24 23Z',
  ],
  mdp_w: [
    'M23 3Q11 10 16 19Q21 25 30 18Q22 36 8 24Q-3 8 23 3Z',
    'M23 6L25 11L30 12L25 14L23 19L21 14L16 12L21 11Z',
  ],
  mdp_e: ['M16 2L28 9V23L16 30L4 23V9Z', 'M15 7L24 12L15 25L8 21ZM9 10L13 8L8 17Z'],
  mdp_r: [
    'M16 1L20 9L18 20L24 18L20 23L17 22L16 31L14 22L9 22L7 18L14 20L12 9Z',
    'M3 3L9 11L8 17ZM29 3L23 11L24 17ZM2 11L7 23L3 20ZM30 11L25 23L29 20Z',
  ],
  dtc_q: [
    'M3 16L9 8L11 13L18 4L23 10L30 6L24 19L22 14L13 25L10 20L2 28Z',
    'M8 16L17 11L11 19ZM21 21L30 16L24 23Z',
  ],
  dtc_w: [
    'M4 14Q3 2 16 2Q29 2 28 14L25 21L21 22V28H11V22L6 21Z',
    'M7 11L14 14L12 18L8 17ZM25 11L18 14L20 18L24 17ZM16 17L19 22H13Z',
  ],
  dtc_e: [
    'M16 1L27 7L26 22L16 30L6 22L5 7Z',
    'M9 9L16 13L23 9L22 15L16 17L10 15ZM12 18L14 19V24L12 22ZM18 19L20 18V22L18 24Z',
  ],
  dtc_r: [
    'M16 30L2 19L4 7L11 17L10 10L16 1L22 10L21 17L28 7L30 19Z',
    'M16 4L20 10L16 26ZM6 13L13 25L6 19ZM26 13L19 25L26 19Z',
  ],
};

const hues: Record<string, string> = {
  tp: '#ffa331',
  dd: '#4fdcff',
  ht: '#68ffdc',
  cmt: '#ff6d2c',
  mdp: '#a0aaff',
  dtc: '#26e7a4',
};
export const SkillIcon = memo(function SkillIcon({ skill }: { skill: SkillDef }) {
  const id = useId();
  const mark = emblems[skill.kind];
  if (!mark) return <span>{skill.icon}</span>;
  const color = hues[skill.kind.split('_')[0]];
  const size = skill.key === 'R' ? 28 : 24;
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 32 32"
      style={{ filter: 'drop-shadow(0 0 4px ' + color + '88)' }}
    >
      <defs>
        <linearGradient id={id} x2="40%" y2="100%">
          <stop stopColor="#fffee0" />
          <stop offset="1" stopColor={color} />
        </linearGradient>
      </defs>
      <path d={mark[0]} fill={'url(#' + id + ')'} stroke={color} strokeLinejoin="round" strokeWidth=".8" />
      <path d={mark[1]} fill="#162137" fillRule="evenodd" stroke="#fff8d8" strokeWidth=".6" />
    </svg>
  );
});
