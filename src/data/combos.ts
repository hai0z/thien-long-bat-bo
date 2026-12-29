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
  mo_dung_bac: {
    id: 'mo_dung_bac', difficulty: 'Trung Bình', playstyle: 'KHÔNG dùng bóng! Di Hình Hoán Vị [W] dịch chuyển ĐẢO NGƯỢC vị trí địch vào Khe Nứt, Tham Hợp Chỉ [Q] bắn nảy & chém chữ thập nổ ×3 Ấn, Kim Cang Ấn [E] kéo gom phá khiên & Đẩu Chuyển Tinh Di [R] phản vạn đạn!',
    stats: { hp: 82, dmg: 95, range: 94, mobility: 86 },
    combos: [
      { title: 'Di Hình Hoán Vị • Càn Khôn Đảo Ngược', tag: 'Đảo vị trí', steps: ['W','E','Q','R'], tip: 'Bấm [W] Hoán Vị dịch chuyển & ném ngược địch vào Khe Nứt Không Gian → Giáng Kim Cang Ấn [E] trùng Khe Nứt nổ Càn Khôn Đại Chấn & khóa choáng → Bắn [Q] Thập Tự Chỉ nổ ×3 Ấn → Mở Đẩu Chuyển Tinh Di [R] reset Q!' },
      { title: 'Dĩ Bỉ Chi Đạo • Phản Ngược Chiêu Cuối', tag: 'Tuyệt kỹ Tông Sư', steps: ['R','Q','E','W'], tip: 'Canh khoảnh khắc Boss/địch xả đạn hoặc Chiêu Cuối → bật [R] Đẩu Chuyển Tinh Di (1,75s) phản ngược đạn tự truy đuổi & hấp thụ 55% mọi ST giáng trả!' },
    ],
    previewSequence: [
      { skillIdx: 1, delayAfter: 0.48, label: 'W • Di Hình Hoán Vị — dịch chuyển & ĐẢO VỊ TRÍ ĐỊCH!' },
      { skillIdx: 2, delayAfter: 0.5, label: 'E • Kim Cang Ấn kéo gom & kích nổ Khe Nứt Càn Khôn!' },
      { skillIdx: 0, delayAfter: 0.56, label: 'Q • Tham Hợp Thập Tự Chỉ chém phản chấn nổ ×3 Ấn!' },
      { skillIdx: 3, delayAfter: 2.35, label: 'R • ĐẨU CHUYỂN TINH DI (Phản Vạn Đạn & Hoàn Thi Bỉ Thân!)', spawnIncomingOrb: true },
    ],
  },
  tieu_vien_son: {
    id: 'tieu_vien_son', difficulty: 'Trung Bình', playstyle: 'Đòn thường trúng thứ ba gây 185% sát thương, hồi 2,5% máu tối đa và giảm 0,96 giây hồi W. E và phản chấn W đánh dấu rạn trong 4 giây.',
    stats: { hp: 98, dmg: 84, range: 45, mobility: 78 },
    combos: [
      { title: 'Xung trận', tag: 'Liên chiêu', steps: ["W","Q","E"], tip: 'Dựng khiên, đặt vết rạn bằng E. Dùng Q phá dấu, đáp R trúng tâm rồi truy kích bằng Q.' },
      { title: 'Khóa góc', tag: 'Biến chiêu', steps: ["E","R","Q"], tip: 'Làm chậm bằng E, đáp R sát mục tiêu rồi dùng Q ép vào vách.' },
    ],
    previewSequence: [
      { skillIdx: 1, delayAfter: 0.46, label: 'W • Kim Cang Hộ Thể' },
      { skillIdx: 2, delayAfter: 0.52, label: 'E • Liệt Địa Quyền' },
      { skillIdx: 0, delayAfter: 0.42, label: 'Q • Phá dấu rạn' },
      { skillIdx: 3, delayAfter: 0.85, label: 'R • Nhạn Môn Chấn Sơn' },
      { skillIdx: 0, delayAfter: 1.5, label: 'Q • Truy kích' },
    ],
  },
  thien_son_dong_lao: {
    id: 'thien_son_dong_lao', difficulty: 'Trung Bình', playstyle: 'Đánh thường lên địch có phù gây thêm 15% sát thương mỗi tầng, làm chậm và giảm 0,35 giây hồi E. Tối đa 3 phù trong 6 giây.',
    stats: { hp: 76, dmg: 86, range: 86, mobility: 84 },
    combos: [
      { title: 'Mai tuyết liên hoàn', tag: 'Liên chiêu', steps: ['E','Q','W','Q','R'], tip: 'Đặt hoa, phóng băng rồi lướt qua hoa và đối thủ. Dùng Q vừa hồi, thu phù để phóng trả băng.' },
      { title: 'Cắt đường đuổi', tag: 'Biến chiêu', steps: ["W","E","Q"], tip: 'Lướt xuyên đối thủ và đặt hoa trên đường truy đuổi trước khi phóng phiến băng.' },
    ],
    previewSequence: [
      { skillIdx: 2, delayAfter: 0.46, label: 'E • Mai Hoa Cấm' },
      { skillIdx: 0, delayAfter: 0.58, label: 'Q • Sinh Tử Phù' },
      { skillIdx: 1, delayAfter: 0.56, label: 'W • Đạp Tuyết Vô Ngân' },
      { skillIdx: 0, delayAfter: 0.45, label: 'Q • Phiến băng thứ hai' },
      { skillIdx: 3, delayAfter: 2.1, label: 'R • Bát Hoang Lục Hợp' },
    ],
  },
  ly_thu_thuy: {
    id: 'ly_thu_thuy', difficulty: 'Trung Bình', playstyle: 'KHÔNG dùng bóng! Dựng Tường Gương Lưu Ly [W] chắn đạn & KHÚC XẠ chưởng bẻ cong [Q] tách đôi cầu vồng, quất Bạch Lụa [E] đập vỡ gương nổ pha lê choáng & dựng Lồng 6 Gương [R] phản xạ laser zig-zag kết liễu!',
    stats: { hp: 80, dmg: 96, range: 84, mobility: 96 },
    combos: [
      { title: 'Khúc Xạ Lưu Ly • Đập Vỡ Băng Kính', tag: 'Liên chiêu', steps: ['W','Q','E','R'], tip: 'Dựng Tường Gương [W] giữa bạn & địch → Bắn Bạch Hồng Chưởng [Q] xuyên qua gương KHÚC XẠ TÁCH ĐÔI cầu vồng → Quất Bạch Lụa [E] đập vỡ Tường Gương bắn mưa pha lê CHOÁNG → Dựng Lồng 6 Gương [R] phản xạ laser 6 lần kết liễu!' },
      { title: 'Bạch Hồng Bẻ Cong • Kiếm Khí Vô Tướng', tag: 'Cấu rỉa & hồi phục', steps: ['Q','AA','W','E'], tip: 'Phóng Bạch Hồng [Q] uốn cong cắt sườn → Xen kẽ đòn thường tiêu Vô Tướng Khí bắn kiếm khí xuyên thấu hồi Máu → Dựng Tường Gương [W] chắn đạn rồi quất [E] phá kính!' },
    ],
    previewSequence: [
      { skillIdx: 1, delayAfter: 0.52, label: 'W • Lưu Ly Băng Kính — dựng Tường Gương chặn đạn!', spawnIncomingOrb: true },
      { skillIdx: 0, delayAfter: 0.68, label: 'Q • Bạch Hồng Chưởng bẻ cong & KHÚC XẠ TÁCH ĐÔI qua Gương!' },
      { skillIdx: 2, delayAfter: 0.62, label: 'E • Bạch Lụa Phi Tiên ĐẬP VỠ Tường Gương nổ mưa pha lê CHOÁNG!' },
      { skillIdx: 3, delayAfter: 2.2, label: 'R • LỒNG 6 GƯƠNG LỤC GIÁC — Laser Zig-Zag 6 Lần & Vỡ Kính Kết Liễu!' },
    ],
  },
  tieu_phong: {
    id: 'tieu_phong',
    difficulty: 'Dễ Chơi',
    playstyle: 'Tam Liên Thức [Q1-Q2-Q3], kích nổ Long Mạch [E+W], càng ít máu càng trâu & Cự Long Chí Tôn!',
    stats: { hp: 96, dmg: 87, range: 42, mobility: 78 },
    combos: [
      {
        title: 'Combo Kích Nổ Long Mạch & Tam Liên Thức',
        tag: 'Trao đổi chiêu',
        steps: ['E', 'W', 'Q', 'Q', 'Q'],
        tip: 'Nhảy Phi Long [E] tạo Hố Long Viêm → Kéo Cầm Long [W] KÍCH NỔ LONG MẠCH (hồi 3.2% HP, -1.6s CD W) → Xả trọn 3 thức [Q1→Q2→Q3] choáng & đẩy lùi!',
      },
      {
        title: 'Combo Long Thần Bộc Phát Toàn Lực',
        tag: 'Dồn sát thương',
        steps: ['E', 'W', 'R', 'Q', 'Q', 'Q'],
        tip: 'Kéo nổ Long Mạch [E→W] → Bật [R] Bá Thể thả 5 Kim Long + Cự Long Chí Tôn → tận dụng Long Thần 4.0s (-35% CD Q) xả liên hoàn Tam Liên Thức!',
      },
    ],
    previewSequence: [
      { skillIdx: 2, delayAfter: 0.72, label: 'E • Phi Long giáng Hố Long Viêm' },
      { skillIdx: 1, delayAfter: 0.75, label: 'W • Cầm Long KÍCH NỔ LONG MẠCH!' },
      { skillIdx: 0, delayAfter: 0.48, label: 'Q1 • Kiến Long Tại Điền' },
      { skillIdx: 0, delayAfter: 0.52, label: 'Q2 • Song Long Thủ Thủy kẹp 2 cánh!' },
      { skillIdx: 0, delayAfter: 0.72, label: 'Q3 • Kháng Long Hữu Hối Đại Kim Long!' },
      { skillIdx: 3, delayAfter: 1.65, label: 'R • 5 Kim Long + Cự Long Chí Tôn!' },
    ],
  },

  doan_du: {
    id: 'doan_du',
    difficulty: 'Kỹ Thuật Cao',
    playstyle: 'TÀNG HÌNH Lăng Ba + Ảo Ảnh đánh lạc hướng địch, luân chuyển 3 thế [Q] & Ẩn Kiếm Trận Pháp!',
    stats: { hp: 70, dmg: 96, range: 100, mobility: 100 },
    combos: [
      {
        title: 'Combo Lăng Ba Tàng Hình + Phá Ẩn Chí Mạng',
        tag: 'Ám sát cấu rỉa',
        steps: ['W', 'Q', 'E', 'Q', 'Q'],
        tip: 'Lướt [W] nhận Giáp 200 & TÀNG HÌNH 2.0s (để lại Ảo Ảnh dụ địch) → Bắn [Q] PHÁ ẨN CHÍ MẠNG + 2 kiếm truy đuổi → Mở Hố Đen [E] rồi bắn [Q] xuyên qua kích KHÚC XẠ +3 kiếm!',
      },
      {
        title: 'Combo Hố Đen Ẩn Thân + Ẩn Kiếm Trận Pháp',
        tag: 'Dồn sát thương',
        steps: ['E', 'R', 'Q', 'W'],
        tip: 'Đặt Hố Đen [E] gom địch (bước vào vòng để tự Tàng Hình) → Bật [R] TÀNG HÌNH 2.2s giáng 36 kiếm + 6 Đại Kiếm Hợp Nhất → Chờ địch bị gom tung [Q] Phá Ẩn Chí Mạng!',
      },
    ],
    previewSequence: [
      { skillIdx: 1, delayAfter: 1.05, label: 'W • Lăng Ba TÀNG HÌNH + Ảo Ảnh Bát Quái!' },
      { skillIdx: 0, delayAfter: 0.65, label: 'Q1 • PHÁ ẨN CHÍ MẠNG (Đại Kiếm Đỏ)!' },
      { skillIdx: 2, delayAfter: 0.62, label: 'E • Bắc Minh mở Hố Đen Mê Vụ' },
      { skillIdx: 0, delayAfter: 0.62, label: 'Q2 • Tam Kiếm KHÚC XẠ qua Hố Đen!' },
      { skillIdx: 0, delayAfter: 0.65, label: 'Q3 • Song Kiếm Cong Chữ S hội tụ!' },
      { skillIdx: 3, delayAfter: 1.85, label: 'R • TÀNG HÌNH + 36 Kiếm + 6 Đại Kiếm Hợp Nhất!' },
    ],
  },

  hu_truc: {
    id: 'hu_truc',
    difficulty: 'Trung Bình',
    playstyle: 'Boomerang Sinh Tử Phù 2 chiều, lộn sau lưng cầm nã, 3 Cầu Âm Dương & Đại Pháo 780px',
    stats: { hp: 86, dmg: 88, range: 74, mobility: 84 },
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
    playstyle: 'Hỏa Đao chữ X, Xích Hoa Sen + Kim Cang Giáp, Bàn Tay Phật & BIẾN THÂN PHÁP TƯỚNG giảm 35% CD!',
    stats: { hp: 74, dmg: 94, range: 88, mobility: 76 },
    combos: [
      {
        title: 'Combo Hỏa Đao Chữ X + Khóa Sen Giật Lùi',
        tag: 'Cấu rỉa & giữ tầm',
        steps: ['W', 'Q', 'E'],
        tip: 'Khóa choáng bằng Niêm Hoa [W] (+180 Giáp & lùi 105px giữ tầm) → Chém 2 Hỏa Đao vòng cung [Q] cắt chữ X → Đập Bàn Tay Phật [E] ở mốc 3/3 (+30% ST & -1.4s CD)!',
      },
      {
        title: 'Combo Pháp Tướng Minh Vương Xả Chiêu Liên Hoàn',
        tag: 'Biến thân 5.5s',
        steps: ['R', 'W', 'Q', 'E'],
        tip: 'Hóa Pháp Tướng Minh Vương [R] gọi 3 Đại Pháp Luân tự xả Hỏa Đao & giảm 35% hồi chiêu → Spam liên hoàn [W] → [Q] → [E] dìm địch trong biển lửa!',
      },
    ],
    previewSequence: [
      { skillIdx: 0, delayAfter: 0.72, label: 'Q • 2 Hỏa Diễm Đao vòng cung cắt chữ X' },
      { skillIdx: 1, delayAfter: 0.75, label: 'W • Niêm Hoa khóa choáng, +Giáp & giật lùi' },
      { skillIdx: 2, delayAfter: 1.05, label: 'E • Bàn Tay Phật (+30% ST mốc 3/3!)' },
      { skillIdx: 3, delayAfter: 1.75, label: 'R • Biến Thân Minh Vương 3 Đại Pháp Luân!' },
    ],
  },

  mo_dung_phuc: {
    id: 'mo_dung_phuc',
    difficulty: 'Kỹ Thuật Cao',
    playstyle: 'Kiếm khách sát thủ cực ảo: Tàn Ảnh chém nối, Phản Kính hấp thụ 41% trả ST & Omnislash 7 nhát!',
    stats: { hp: 77, dmg: 92, range: 64, mobility: 96 },
    combos: [
      {
        title: 'Combo Tham Hợp Giảm CD + Tàn Ảnh Cắt Kép',
        tag: 'Sát thủ trao đổi',
        steps: ['Q', 'W', 'E', 'Q'],
        tip: 'Bắn tỉa Tham Hợp [Q] xuyên 620px (giảm 1.05s hồi W) → Lướt [W] xuyên qua địch để Tàn Ảnh phía sau tự chém nối dây kiếm → Bật Phản Kính [E] hấp thụ & chém trả!',
      },
      {
        title: 'Combo Bắc Đẩu Thất Tinh Vô Ảnh Kết Liễu',
        tag: 'Omnislash kết liễu',
        steps: ['Q', 'W', 'E', 'R'],
        tip: 'Cấu rỉa bằng [Q] + Tàn Ảnh [W] + Phản Kính [E] hạ máu địch xuống thấp → Tung Bắc Đẩu Thất Tinh [R] vô địch dịch chuyển chém 7 nhát KẾT LIỄU theo % Máu Đã Mất!',
      },
    ],
    previewSequence: [
      { skillIdx: 0, delayAfter: 0.62, label: 'Q • Tham Hợp Chỉ xuyên 620px (-1.05s hồi W)' },
      { skillIdx: 1, delayAfter: 0.85, label: 'W • Lướt để Tàn Ảnh tự chém dây kiếm Bắc Đẩu' },
      { skillIdx: 2, delayAfter: 1.15, label: 'E • Phản Kính bật đạn & chém trả sát thương!', spawnIncomingOrb: true },
      { skillIdx: 3, delayAfter: 1.65, label: 'R • Vô Ảnh Thất Tinh 7 Nhát Omnislash!' },
    ],
  },

  du_than_chi: {
    id: 'du_than_chi',
    difficulty: 'Dễ Chơi',
    playstyle: 'Juggernaut Mặt Nạ Sắt: Xích Hàn Độc hút máu, Lao húc trải đầm, Dịch Cân giải khống chế & Khổng Lồ Hóa!',
    stats: { hp: 96, dmg: 84, range: 54, mobility: 75 },
    combos: [
      {
        title: 'Combo Xích Độc + Lao Húc Miễn Khống Chế',
        tag: 'Áp sát càn quét',
        steps: ['Q', 'W', 'E', 'AA'],
        tip: 'Khóa Xích Băng Tằm [Q] hút máu → Lao húc Miễn Khống Chế [W] trải 4 đầm độc → Bật Dịch Cân Cuồng Huyết [E] (giải khống chế, +285 Giáp, +28% Tốc Đánh lan độc) chém nát đội hình!',
      },
      {
        title: 'Combo Khổng Lồ Hóa & Đàn 6 Băng Tằm Truy Sát',
        tag: 'Càn quét giao tranh',
        steps: ['W', 'Q', 'R', 'E'],
        tip: 'Lao húc [W] thẳng vào giữa sân → Trói Xích Độc [Q] → Bật Khổng Lồ Hóa [R] thả đàn 6 Băng Tằm truy sát hút máu → Bật Cuồng Huyết [E] áp đảo cự ly gần!',
      },
    ],
    previewSequence: [
      { skillIdx: 0, delayAfter: 0.92, label: 'Q • Xích Băng Tằm khóa hút & đóng băng' },
      { skillIdx: 1, delayAfter: 0.88, label: 'W • Lao húc miễn khống chế trải 4 đầm độc' },
      { skillIdx: 2, delayAfter: 0.82, label: 'E • Dịch Cân Bạo Huyết (+285 Giáp • Giải Khống Chế)' },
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
