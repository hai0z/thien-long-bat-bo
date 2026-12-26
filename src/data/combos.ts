import type { PlayableHeroId } from '../types/game';

export type ComboStepKey = 'Q' | 'W' | 'E' | 'R' | 'AA' | 'D';

export interface ComboRecipe {
  title: string;
  tag: string;
  steps: ComboStepKey[];
  tip: string;
}

export interface PreviewStep {
  skillIdx: 0 | 1 | 2 | 3;
  delayAfter: number;
  label: string;
  spawnIncomingOrb?: boolean;
}

export interface ChampionComboGuide {
  id: PlayableHeroId;
  difficulty: 'Dễ Chơi' | 'Trung Bình' | 'Kỹ Thuật Cao';
  playstyle: string;
  stats: {
    hp: number; // 1..100
    dmg: number; // 1..100
    range: number; // 1..100
    mobility: number; // 1..100
  };
  combos: [ComboRecipe, ComboRecipe];
  previewSequence: PreviewStep[];
}

export const CHAMPION_COMBOS: Record<PlayableHeroId, ChampionComboGuide> = {
  tieu_phong: {
    id: 'tieu_phong',
    difficulty: 'Dễ Chơi',
    playstyle: 'Áp sát kéo choáng, cực trâu, nổ Long Hồn 3 đòn hồi máu',
    stats: { hp: 100, dmg: 94, range: 38, mobility: 78 },
    combos: [
      {
        title: 'Combo Kéo Choáng & Nổ Long Hồn',
        tag: 'Trao đổi chiêu',
        steps: ['W', 'Q', 'AA'],
        tip: 'Kéo địch bằng Cầm Long [W] lấy Giáp 420 & choáng 1.1s, nối Hàng Long [Q] + Đánh Thường kích nổ Long Hồn hồi 5% Máu!',
      },
      {
        title: 'Combo Thập Bát Kim Long Toàn Lực',
        tag: 'Dồn sát thương',
        steps: ['W', 'E', 'Q', 'R'],
        tip: 'Kéo gom [W] → Nhảy Phi Long [E] hất tung tiếp 1.0s & tích 2 Long Ấn → Lướt [Q] nổ Long Hồn → Xả 5 Kim Long [R] kết liễu!',
      },
    ],
    previewSequence: [
      { skillIdx: 1, delayAfter: 0.72, label: 'W • Cầm Long kéo choáng' },
      { skillIdx: 2, delayAfter: 0.9, label: 'E • Phi Long nhảy hất tung' },
      { skillIdx: 0, delayAfter: 0.65, label: 'Q • Hàng Long xuyên kích' },
      { skillIdx: 3, delayAfter: 1.55, label: 'R • 5 Kim Long Xuất Hải!' },
    ],
  },

  doan_du: {
    id: 'doan_du',
    difficulty: 'Trung Bình',
    playstyle: 'Thả diều tầm xa, xen kẽ Đánh Thường giảm hồi Q cực nhanh',
    stats: { hp: 62, dmg: 90, range: 100, mobility: 98 },
    combos: [
      {
        title: 'Combo Thả Diều Song Kiếm Liên Thanh',
        tag: 'Cấu rỉa nhanh',
        steps: ['Q', 'AA', 'W', 'Q'],
        tip: 'Mỗi chiêu cường hóa đòn Đánh Thường kế bắn 2 tia & giảm 0.5s hồi [Q]. Dùng Lăng Ba [W] lướt né đòn + bắn 4 kiếm truy đuổi!',
      },
      {
        title: 'Combo Hố Đen Khóa Chân + Mưa 36 Kiếm',
        tag: 'Dồn sát thương',
        steps: ['E', 'Q', 'R', 'W'],
        tip: 'Mở Hố Đen Bắc Minh [E] hút địch vào tâm → Bắn Song Kiếm [Q] → Giáng 36 đạo Lục Mạch [R] → Lướt Lăng Ba [W] thoát hiểm!',
      },
    ],
    previewSequence: [
      { skillIdx: 2, delayAfter: 0.68, label: 'E • Bắc Minh mở Hố Đen hút địch' },
      { skillIdx: 0, delayAfter: 0.55, label: 'Q • Song Kiếm cắt xuyên' },
      { skillIdx: 3, delayAfter: 1.55, label: 'R • Trận Pháp 36 Đạo Lục Mạch!' },
      { skillIdx: 1, delayAfter: 0.95, label: 'W • Lăng Ba lướt né + 4 kiếm truy đuổi' },
    ],
  },

  hu_truc: {
    id: 'hu_truc',
    difficulty: 'Trung Bình',
    playstyle: 'Tích 5 tầng Sinh Tử Phù, phản ngược đạn địch & kích nổ Thái Cực',
    stats: { hp: 88, dmg: 88, range: 68, mobility: 72 },
    combos: [
      {
        title: 'Combo Tích Băng Ấn & Phản Đòn Hồi Máu',
        tag: 'Công thủ toàn diện',
        steps: ['Q', 'W', 'Q'],
        tip: 'Rải Sinh Tử Phù [Q] làm chậm 35%; canh lúc địch tung đạn bấm Tiểu Vô Tướng [W] để PHẢN NGƯỢC đạn & hồi ngay 14% HP!',
      },
      {
        title: 'Combo Đóng Băng 5 Tầng Nổ Thái Cực',
        tag: 'Dồn sát thương',
        steps: ['Q', 'E', 'Q', 'R'],
        tip: 'Rải [Q] → Đóng băng phá giáp 1.25s bằng Chiết Mai [E] (+2 tầng) → Tích đủ 4–5 tầng rồi giáng Lục Dương [R] KÍCH NỔ cực đau!',
      },
    ],
    previewSequence: [
      { skillIdx: 0, delayAfter: 0.6, label: 'Q • Rải 5 Sinh Tử Phù làm chậm' },
      { skillIdx: 2, delayAfter: 0.78, label: 'E • Chiết Mai Trận đóng băng 1.25s' },
      { skillIdx: 1, delayAfter: 0.92, label: 'W • Tiểu Vô Tướng phản ngược đạn!', spawnIncomingOrb: true },
      { skillIdx: 3, delayAfter: 1.55, label: 'R • Thái Cực Bát Hoang kích nổ!' },
    ],
  },

  cuu_ma_tri: {
    id: 'cuu_ma_tri',
    difficulty: 'Kỹ Thuật Cao',
    playstyle: 'Pháp sư 72 Tuyệt Kỹ — canh chiêu thứ 3 hưởng +32% sát thương!',
    stats: { hp: 72, dmg: 98, range: 84, mobility: 66 },
    combos: [
      {
        title: 'Combo Canh Mốc 3/3 Cường Hóa Bàn Tay Phật',
        tag: 'Cấu rỉa chuẩn xác',
        steps: ['Q', 'W', 'E'],
        tip: 'Dùng Niêm Hoa [Q] + Hỏa Diễm Đao [W] tích 2/3 Pháp Luân, rồi đập Bàn Nhược [E] ở chiêu thứ 3 để Bàn Tay Phật +32% uy lực!',
      },
      {
        title: 'Combo Đại Pháp Luân 72 Tuyệt Kỹ Cường Hóa',
        tag: 'Dồn sát thương',
        steps: ['Q', 'E', 'R', 'W'],
        tip: 'Tích 2/3 bằng [Q] → Choáng giữ chân bằng Bàn Tay Phật [E] → Nổ Chiêu Cuối [R] đúng mốc 3/3 (+32% ST) → Quét Hỏa Diễm Đao [W]!',
      },
    ],
    previewSequence: [
      { skillIdx: 0, delayAfter: 0.58, label: 'Q • Niêm Hoa 3 chỉ kim quang (1/3)' },
      { skillIdx: 2, delayAfter: 0.82, label: 'E • Bàn Tay Phật choáng 1.0s (2/3)' },
      { skillIdx: 3, delayAfter: 1.55, label: 'R • 72 Tuyệt Kỹ cường hóa +32% (3/3)!' },
      { skillIdx: 1, delayAfter: 0.85, label: 'W • 3 Hỏa Diễm Đao thiêu đốt sân' },
    ],
  },

  mo_dung_phuc: {
    id: 'mo_dung_phuc',
    difficulty: 'Kỹ Thuật Cao',
    playstyle: 'Kiếm khách cơ động, phản đòn x1.8 ST giảm hồi Q/W & gọi 9 Cự Kiếm',
    stats: { hp: 78, dmg: 95, range: 54, mobility: 94 },
    combos: [
      {
        title: 'Combo Áp Sát, Phản Đòn & Reset Chiêu',
        tag: 'Trao đổi chiêu',
        steps: ['W', 'Q', 'E', 'Q'],
        tip: 'Lướt Yến Tử [W] làm chậm → Tham Hợp Chỉ [Q] → Bật Đẩu Chuyển Tinh Di [E] phản đạn x1.8 ST & giảm hồi chiêu để tung [Q] lần 2!',
      },
      {
        title: 'Combo Cửu Thiên Tinh Trận Đoạt Mạng',
        tag: 'Dồn sát thương',
        steps: ['W', 'E', 'R', 'Q'],
        tip: 'Lướt tiếp cận [W] → Bật Phản Kính [E] lấy Giáp 320 & tích ấn Tinh Quang → Mở Tinh Trận [R] hút địch nhận trọn 9 Cự Kiếm → [Q]!',
      },
    ],
    previewSequence: [
      { skillIdx: 1, delayAfter: 0.65, label: 'W • Yến Tử Phi Vân lướt chém làm chậm' },
      { skillIdx: 2, delayAfter: 0.92, label: 'E • Đẩu Chuyển Tinh Di phản đạn x1.8!', spawnIncomingOrb: true },
      { skillIdx: 3, delayAfter: 1.55, label: 'R • Cửu Thiên Tinh Trận 9 Cự Kiếm!' },
      { skillIdx: 0, delayAfter: 0.72, label: 'Q • Tham Hợp Chỉ Ngân Tinh Tam Kiếm' },
    ],
  },

  du_than_chi: {
    id: 'du_than_chi',
    difficulty: 'Dễ Chơi',
    playstyle: 'Đấu sĩ Mặt Nạ Sắt — tích 4 tầng Hàn Độc tự Đóng Băng & hồi 6% HP',
    stats: { hp: 94, dmg: 90, range: 52, mobility: 70 },
    combos: [
      {
        title: 'Combo Tích 4 Tầng Đóng Băng & Hồi Máu',
        tag: 'Cấu rỉa bền bỉ',
        steps: ['W', 'Q', 'E', 'AA'],
        tip: 'Thả Đầm Hàn Độc [W] làm chậm 45% → Phun Băng Tằm [Q] → Bật Dịch Cân [E] lao tới đánh thường (+2 tầng) nổ Đóng Băng 1.2s + hồi 6% HP!',
      },
      {
        title: 'Combo Băng Tằm Vương Trói Độc Liên Hoàn',
        tag: 'Dồn sát thương',
        steps: ['W', 'Q', 'R', 'E'],
        tip: 'Trải Hàn Đàm [W] & phun [Q] tích Hàn Độc → Gọi Băng Tằm Vương [R] giáng 8 cột băng đóng băng 1.6s nổ độc → Dịch Cân [E] dứt điểm!',
      },
    ],
    previewSequence: [
      { skillIdx: 1, delayAfter: 0.65, label: 'W • Hủ Thi Độc Chướng trải Hàn Đàm' },
      { skillIdx: 0, delayAfter: 0.62, label: 'Q • 3 luồng Băng Tằm cấy Hàn Độc' },
      { skillIdx: 2, delayAfter: 0.72, label: 'E • Dịch Cân Hộ Thể Giáp 380 & đẩy lùi' },
      { skillIdx: 3, delayAfter: 1.55, label: 'R • Băng Tằm Vương 8 Cột Băng Phong!' },
    ],
  },
};

export const AIM_TYPE_VI: Record<string, string> = {
  line: 'Định hướng thẳng',
  cone: 'Hình quạt',
  aoe: 'Vùng chỉ định',
  dash: 'Lướt cơ động',
  self: 'Bản thân / Hộ thể',
};
