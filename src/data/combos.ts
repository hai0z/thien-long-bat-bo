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
    playstyle: 'Áp sát kéo choáng, cực trâu, nổ Long Hồn 3 đòn & xả 5 Kim Long hình quạt',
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
        tip: 'Kéo gom [W] → Nhảy Phi Long [E] hất tung 1.0s & tích 2 Long Ấn → Lướt [Q] nổ Long Hồn → Xả 5 Kim Long [R] kết liễu!',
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
    playstyle: 'Xạ thủ thả diều, Hố Đen giữ chân & Trận Pháp 36 đạo Lục Mạch Thần Kiếm',
    stats: { hp: 62, dmg: 90, range: 100, mobility: 98 },
    combos: [
      {
        title: 'Combo Thả Diều Song Kiếm Liên Thanh',
        tag: 'Cấu rỉa nhanh',
        steps: ['Q', 'AA', 'W', 'Q'],
        tip: 'Sau mỗi chiêu, Đánh Thường kế bắn 2 tia & giảm 0.5s hồi [Q]. Dùng Lăng Ba [W] lướt né đòn + bắn 4 kiếm truy đuổi!',
      },
      {
        title: 'Combo Hố Đen Khóa Chân + Mưa 36 Kiếm',
        tag: 'Dồn sát thương',
        steps: ['E', 'Q', 'R', 'W'],
        tip: 'Mở Hố Đen Bắc Minh [E] hút địch vào tâm → Bắn Song Kiếm [Q] → Giáng 36 đạo Lục Mạch [R] → Lăng Ba [W] thoát hiểm!',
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
    playstyle: 'Boomerang Sinh Tử Phù 2 chiều, lộn sau lưng cầm nã, 3 Cầu Âm Dương & Đại Pháo 780px',
    stats: { hp: 88, dmg: 90, range: 74, mobility: 84 },
    combos: [
      {
        title: 'Combo Boomerang 2 Chiều & Lộn Sau Lưng',
        tag: 'Trao đổi chiêu',
        steps: ['Q', 'W', 'E'],
        tip: 'Ném Boomerang [Q] rồi lướt Chiết Mai [W] lộn ra sau lưng địch để lá băng lượt về (+25% ST) cắt xuyên lưng địch! Bật [E] gọi 3 Cầu Âm Dương chắn đạn.',
      },
      {
        title: 'Combo 5 Tầng Sinh Tử Phù + Đại Pháo Lưỡng Nghi',
        tag: 'Xuyên bản đồ',
        steps: ['E', 'W', 'Q', 'R'],
        tip: 'Bật 3 Cầu Âm Dương [E] lao vào khóa đóng băng bằng Chiết Mai [W] → Ném Boomerang [Q] tích 4–5 tầng → Bắn Đại Pháo Lưỡng Nghi [R] 780px KÍCH NỔ toàn sân!',
      },
    ],
    previewSequence: [
      { skillIdx: 0, delayAfter: 0.95, label: 'Q • Boomerang Sinh Tử Phù đi & về (+25% ST)' },
      { skillIdx: 1, delayAfter: 0.85, label: 'W • Chiết Mai lộn qua lưng đóng băng & hút HP' },
      { skillIdx: 2, delayAfter: 1.05, label: 'E • 3 Cầu Âm Dương xoay quanh chắn đạn!', spawnIncomingOrb: true },
      { skillIdx: 3, delayAfter: 1.45, label: 'R • Đại Pháo Lưỡng Nghi 780px xuyên sân!' },
    ],
  },

  cuu_ma_tri: {
    id: 'cuu_ma_tri',
    difficulty: 'Kỹ Thuật Cao',
    playstyle: 'Hỏa Đao chữ X, Xích Hoa Sen, Bàn Tay Phật & BIẾN THÂN PHÁP TƯỚNG giảm 45% CD!',
    stats: { hp: 72, dmg: 98, range: 86, mobility: 74 },
    combos: [
      {
        title: 'Combo Hỏa Đao Chữ X + Khóa Sen Giật Lùi',
        tag: 'Cấu rỉa & giữ tầm',
        steps: ['W', 'Q', 'E'],
        tip: 'Khóa choáng bằng Niêm Hoa [W] (đồng thời lùi 105px giữ tầm) → Chém 2 Hỏa Đao vòng cung [Q] cắt giao điểm chữ X → Đập Bàn Tay Phật [E] ở mốc 3/3 (+32% ST & -1.6s CD)!',
      },
      {
        title: 'Combo Pháp Tướng Minh Vương Xả Chiêu Vô Tận',
        tag: 'Biến thân 6.5s',
        steps: ['R', 'W', 'Q', 'E'],
        tip: 'Hóa Pháp Tướng Minh Vương [R] gọi 3 Đại Pháp Luân tự xả Hỏa Đao & giảm 45% hồi chiêu → Spam liên hoàn [W] → [Q] → [E] dìm địch trong biển lửa!',
      },
    ],
    previewSequence: [
      { skillIdx: 0, delayAfter: 0.72, label: 'Q • 2 Hỏa Diễm Đao vòng cung cắt chữ X' },
      { skillIdx: 1, delayAfter: 0.75, label: 'W • Niêm Hoa khóa choáng & giật lùi' },
      { skillIdx: 2, delayAfter: 1.05, label: 'E • Bàn Tay Phật (+32% ST mốc 3/3!)' },
      { skillIdx: 3, delayAfter: 1.75, label: 'R • Biến Thân Minh Vương 3 Đại Pháp Luân!' },
    ],
  },

  mo_dung_phuc: {
    id: 'mo_dung_phuc',
    difficulty: 'Kỹ Thuật Cao',
    playstyle: 'Kiếm khách sát thủ cực ảo: Tàn Ảnh chém nối, Phản Kính trả 150% ST & Omnislash 7 nhát!',
    stats: { hp: 78, dmg: 97, range: 64, mobility: 98 },
    combos: [
      {
        title: 'Combo Tham Hợp Giảm CD + Tàn Ảnh Cắt Kép',
        tag: 'Sát thủ trao đổi',
        steps: ['Q', 'W', 'E', 'Q'],
        tip: 'Bắn tỉa Tham Hợp [Q] xuyên 620px (giảm 1.5s hồi W) → Lướt [W] xuyên qua địch để Tàn Ảnh phía sau tự chém nối dây kiếm → Bật Phản Kính [E] hấp thụ & chém trả!',
      },
      {
        title: 'Combo Bắc Đẩu Thất Tinh Vô Ảnh Kết Liễu',
        tag: 'Omnislash kết liễu',
        steps: ['Q', 'W', 'E', 'R'],
        tip: 'Cấu rỉa bằng [Q] + Tàn Ảnh [W] + Phản Kính [E] hạ máu địch xuống thấp → Tung Bắc Đẩu Thất Tinh [R] vô địch dịch chuyển chém 7 nhát KẾT LIỄU theo % Máu Đã Mất!',
      },
    ],
    previewSequence: [
      { skillIdx: 0, delayAfter: 0.62, label: 'Q • Tham Hợp Chỉ xuyên 620px (-1.5s hồi W)' },
      { skillIdx: 1, delayAfter: 0.85, label: 'W • Lướt để Tàn Ảnh tự chém dây kiếm Bắc Đẩu' },
      { skillIdx: 2, delayAfter: 1.15, label: 'E • Phản Kính x2.15 & chém trả sát thương!', spawnIncomingOrb: true },
      { skillIdx: 3, delayAfter: 1.65, label: 'R • Vô Ảnh Thất Tinh 7 Nhát Omnislash!' },
    ],
  },

  du_than_chi: {
    id: 'du_than_chi',
    difficulty: 'Dễ Chơi',
    playstyle: 'Juggernaut Mặt Nạ Sắt: Xích Hàn Độc hút máu, Lao húc trải đầm, Dịch Cân cuồng đánh & Khổng Lồ Hóa!',
    stats: { hp: 96, dmg: 92, range: 54, mobility: 80 },
    combos: [
      {
        title: 'Combo Xích Độc + Lao Húc Miễn Khống Chế',
        tag: 'Áp sát càn quét',
        steps: ['Q', 'W', 'E', 'AA'],
        tip: 'Khóa Xích Băng Tằm [Q] hút máu → Lao húc Miễn Khống Chế [W] trải 4 đầm độc → Bật Dịch Cân Cuồng Huyết [E] (+460 Giáp, +45% Tốc Đánh lan độc) chém nát đội hình!',
      },
      {
        title: 'Combo Khổng Lồ Hóa & Đàn 6 Băng Tằm Bất Tử',
        tag: 'Càn quét bất tử',
        steps: ['W', 'Q', 'R', 'E'],
        tip: 'Lao húc [W] thẳng vào giữa sân → Trói Xích Độc [Q] → Bật Khổng Lồ Hóa [R] thả đàn 6 Băng Tằm truy sát hút 25% Máu → Bật Cuồng Huyết [E] chém không thể ngăn cản!',
      },
    ],
    previewSequence: [
      { skillIdx: 0, delayAfter: 0.92, label: 'Q • Xích Băng Tằm khóa hút & đóng băng' },
      { skillIdx: 1, delayAfter: 0.88, label: 'W • Lao húc miễn khống chế trải 4 đầm độc' },
      { skillIdx: 2, delayAfter: 0.82, label: 'E • Dịch Cân Bạo Huyết (+460 Giáp • +45% Tốc Đánh)' },
      { skillIdx: 3, delayAfter: 1.85, label: 'R • Khổng Lồ Hóa + Đàn 6 Băng Tằm Vương Truy Sát!' },
    ],
  },
};

export const AIM_TYPE_VI: Record<string, string> = {
  line: 'Định hướng thẳng',
  cone: 'Hình quạt',
  aoe: 'Vùng chỉ định',
  dash: 'Lướt cơ động',
  self: 'Bản thân / Biến thân',
};
