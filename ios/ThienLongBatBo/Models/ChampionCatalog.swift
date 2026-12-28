import Foundation
import CoreGraphics

enum ChampionCatalog {
    // Verified v6.2 PRO 10x10 Solo Duel tuning stats (8,640-duel verified)
    static let duelStats: [ChampionId: (hp: CGFloat, atk: CGFloat)] = [
        .tieuVienSon: (3635, 113),
        .duThanChi: (3615, 112),
        .tieuPhong: (3580, 114),
        .huTruc: (3470, 119),
        .moDungPhuc: (3320, 120),
        .thienSonDongLao: (3315, 118),
        .cuuMaTri: (3270, 122),
        .moDungBac: (3265, 117),
        .lyThuThuy: (3225, 121),
        .doanDu: (3205, 124),
    ]

    static let difficulties: [DifficultyId: DifficultyDef] = [
        .giangHo: DifficultyDef(id: .giangHo, name: "Giang Hồ", tag: "Vừa Phải", desc: "Boss vừa sức, thư giãn tập combo Tốc Chiến.", hpMult: 0.72, atkMult: 0.78, cdMult: 1.18, rewardMult: 0.85),
        .caoThu: DifficultyDef(id: .caoThu, name: "Cao Thủ", tag: "Chuẩn", desc: "Boss 3 giai đoạn + Khiên Hộ Thể + liên chiêu giằng co!", hpMult: 1.0, atkMult: 1.0, cdMult: 1.0, rewardMult: 1.0),
        .tongSu: DifficultyDef(id: .tongSu, name: "Tông Sư", tag: "Cực Khó", desc: "Boss cực trâu, chiêu nhanh & đau — thử thách kỹ năng đỉnh cao!", hpMult: 1.45, atkMult: 1.32, cdMult: 0.82, rewardMult: 1.5),
    ]

    static let meridians: [MeridianDef] = [
        MeridianDef(id: "nham", name: "Nhâm Mạch • Sinh Lực", hanzi: "任脈", desc: "+180 Máu tối đa & +1,5% Hút Máu Toàn Phần mỗi tầng.", maxLv: 6, baseCost: 60, stepCost: 45),
        MeridianDef(id: "doc", name: "Đốc Mạch • Tuyệt Học", hanzi: "督脈", desc: "+12% Sát Thương mọi chiêu Q W E R & Đánh Thường mỗi tầng.", maxLv: 6, baseCost: 65, stepCost: 50),
        MeridianDef(id: "xung", name: "Xung Mạch • Hồi Chiêu", hanzi: "衝脈", desc: "Giảm 7% thời gian hồi chiêu & +16% hồi Nội Lực mỗi tầng.", maxLv: 6, baseCost: 60, stepCost: 45),
        MeridianDef(id: "ky", name: "Bát Mạch • Thần Hành", hanzi: "奇經", desc: "+15 Tốc Độ Di Chuyển & +5% Chí Mạng mỗi tầng.", maxLv: 6, baseCost: 70, stepCost: 50),
    ]

    static let arenas: [ArenaId: ArenaDef] = [
        .shaolin: ArenaDef(id: .shaolin, name: "Thiếu Lâm Tự • Đại Hùng Quảng Trường", width: 1840, height: 1120, bgHex: "#13100d", tileAHex: "#1d1813", tileBHex: "#181410", rimHex: "#e6b85c", accentHex: "#ff9642", weather: .leaves, emblem: "少林"),
        .tianlong: ArenaDef(id: .tianlong, name: "Thiên Long Tự • Thương Sơn Liên Trì", width: 1840, height: 1120, bgHex: "#0c1520", tileAHex: "#152230", tileBHex: "#111c28", rimHex: "#6ec4f5", accentHex: "#64e3ff", weather: .petals, emblem: "大理"),
        .juxian: ArenaDef(id: .juxian, name: "Tụ Hiền Trang • Hỏa Diệm Anh Hùng Đài", width: 1840, height: 1120, bgHex: "#180b08", tileAHex: "#24120d", tileBHex: "#1d0e0a", rimHex: "#f07d42", accentHex: "#ff5e2b", weather: .embers, emblem: "聚賢"),
        .leigu: ArenaDef(id: .leigu, name: "Lôi Cổ Sơn • Trân Lung Bát Quái Đài", width: 1840, height: 1120, bgHex: "#091715", tileAHex: "#122622", tileBHex: "#0e1f1c", rimHex: "#62d9b4", accentHex: "#7cf5d0", weather: .mist, emblem: "逍遙"),
        .cangjing: ArenaDef(id: .cangjing, name: "Thiếu Thất Sơn • Thiên Long Kết Nghĩa Đài", width: 1840, height: 1120, bgHex: "#120e1b", tileAHex: "#1d1629", tileBHex: "#171222", rimHex: "#d9a95c", accentHex: "#a8beff", weather: .lotus, emblem: "天龍"),
        .yanmen: ArenaDef(id: .yanmen, name: "Nhạn Môn Quan • Tuyết Lạc Trường Thành", width: 1840, height: 1120, bgHex: "#0e141c", tileAHex: "#1b232e", tileBHex: "#151c26", rimHex: "#c7d9ed", accentHex: "#a8d8ff", weather: .snow, emblem: "雁門"),
    ]

    static func arena(_ id: ArenaId) -> ArenaDef {
        arenas[id] ?? arenas[.shaolin]!
    }

    static func champion(_ id: ChampionId) -> ChampionDef {
        all[id] ?? all[.tieuPhong]!
    }

    static let all: [ChampionId: ChampionDef] = [
        .tieuPhong: ChampionDef(
            id: .tieuPhong, name: "Tiêu Phong", seal: "蕭", playable: true, isBoss: false, isMob: false,
            role: "Đấu Sĩ Rồng Vàng • Tam Liên Chưởng",
            summary: "Đấu sĩ cận chiến bền bỉ: Liên chiêu 3 Thức Giáng Long [Q], kéo nổ hố địa chấn [E+W], càng ít máu đánh càng đau & hút máu, [R] hóa Long Thần xả 5 Kim Long!",
            passive: "Long Hồn Hào Khí: Mỗi 3 đòn/chiêu nổ Long Hồn (sát thương chuẩn + hồi 2,6% Máu). Máu càng thấp càng tăng Sát Thương & Hút Máu!",
            hp: 2180, bossHp: 7800, atk: 114, bossAtk: 96, speed: 356, bossSpeed: 280, range: 132, aaCd: 0.45, bossAaCd: 1.0, maxQi: 100,
            style: .broad,
            col: ChampionColors(robe: "#593520", inner: "#b32d1e", sash: "#f2c357", aura: "#ffb838", glow: "#ffe182", skin: "#ecc19b", hair: "#161311"),
            skills: [
                SkillDef(key: "Q", kind: "tp_q", name: "Thập Bát Chưởng • Tam Liên Thức", short: "Tam Liên", icon: "🐉", qi: 10, cd: 4.7, aim: .line, range: 460, radius: 60, desc: "Liên hoàn 3 thức: Kiến Long → Song Long → Kháng Long Đại Kim Long choáng 0,5s!", quote: nil),
                SkillDef(key: "W", kind: "tp_w", name: "Cầm Long Công • Phá Long Mạch", short: "Cầm Long", icon: "🌀", qi: 18, cd: 6.65, aim: .cone, range: 390, radius: 130, desc: "Kéo địch hình nón về sát người, choáng 0,7s & nhận Giáp 240. Kích nổ Hố Long Viêm [E] hồi máu!", quote: nil),
                SkillDef(key: "E", kind: "tp_e", name: "Phi Long Tại Thiên • Địa Chấn", short: "Phi Long", icon: "💥", qi: 22, cd: 7.6, aim: .aoe, range: 440, radius: 178, desc: "Nhảy vô địch tới điểm ngắm giáng địa chấn choáng 0,65s & để lại Hố Long Viêm đốt sân 4,5s!", quote: nil),
                SkillDef(key: "R", kind: "tp_r", name: "Giáng Long Thập Bát Chưởng", short: "Giáng Long", icon: "🔥", qi: 0, cd: 21, aim: .cone, range: 700, radius: 220, desc: "Bá Thể + Giáp 220, xả 5 Kim Long quạt & Cự Long choáng 0,55s, hóa Long Thần 4s (-35% hồi Q)!", quote: "“Kháng Long Hữu Hối — THẬP BÁT KIM LONG XUẤT HẢI CHẤN SƠN HÀ!”"),
            ],
            bossMoves: []
        ),

        .doanDu: ChampionDef(
            id: .doanDu, name: "Đoàn Dự", seal: "段", playable: true, isBoss: false, isMob: false,
            role: "Xạ Thủ Ẩn Thân • Lục Mạch Thần Kiếm",
            summary: "Xạ thủ siêu cơ động & tàng hình biến ảo: Lăng Ba Vi Bộ ẩn thân tạo khiên + Ảo Ảnh, [Q] luân chuyển 3 thế Lục Mạch & [R] tàng hình giáng 36 kiếm khí!",
            passive: "Lục Mạch Ẩn Kiếm: Sau mỗi chiêu đòn kế bắn Song Kiếm & -0,5s hồi Q. Phá Tàng Hình chắc chắn Chí Mạng + 2 kiếm truy đuổi!",
            hp: 1920, bossHp: 7200, atk: 124, bossAtk: 96, speed: 374, bossSpeed: 290, range: 360, aaCd: 0.44, bossAaCd: 1.0, maxQi: 120,
            style: .scholar,
            col: ChampionColors(robe: "#edf3f8", inner: "#256096", sash: "#4ee8bc", aura: "#5cd8ff", glow: "#baf2ff", skin: "#f7ddc4", hair: "#151924"),
            skills: [
                SkillDef(key: "Q", kind: "dd_q", name: "Lục Mạch Thần Kiếm • Tam Thế", short: "Lục Mạch", icon: "⚔️", qi: 12, cd: 2.3, aim: .line, range: 600, radius: 44, desc: "Luân chuyển 3 thế kiếm: Đại Kiếm Đỏ đẩy lùi → 3 Tia Quạt → Song Kiếm Hội Tụ! Xuyên Hố Đen [E] khúc xạ thêm 3 tia!", quote: nil),
                SkillDef(key: "W", kind: "dd_w", name: "Lăng Ba Ẩn Bộ • Tàng Hình", short: "Ẩn Thân", icon: "☯️", qi: 18, cd: 7.2, aim: .dash, range: 340, radius: 90, desc: "Lướt Bát Quái vô địch, Giáp 200 & TÀNG HÌNH 2,0s (+35% tốc chạy), để lại Ảo Ảnh bắn kiếm!", quote: nil),
                SkillDef(key: "E", kind: "dd_e", name: "Bắc Minh Thần Công • Mê Vụ", short: "Bắc Minh", icon: "🌌", qi: 22, cd: 8.8, aim: .aoe, range: 450, radius: 185, desc: "Mở Hố Đen Âm Dương 2,8s hút địch, rút máu & nội lực. Bước vào vòng sẽ tự Tàng Hình!", quote: nil),
                SkillDef(key: "R", kind: "dd_r", name: "Lục Mạch • Vạn Kiếm Quy Tông", short: "Vạn Kiếm", icon: "✨", qi: 0, cd: 22, aim: .aoe, range: 560, radius: 265, desc: "Lập tức Tàng Hình 2,2s + lộn ngược để lại Ảo Ảnh, giáng mưa 36 đạo Lục Mạch & 6 Đại Kiếm choáng!", quote: "“Lăng Ba Ẩn Ảnh — LỤC MẠCH TỀ PHÁT, VẠN KIẾM QUY TÔNG!”"),
            ],
            bossMoves: []
        ),

        .huTruc: ChampionDef(
            id: .huTruc, name: "Hư Trúc", seal: "竹", playable: true, isBoss: false, isMob: false,
            role: "Tông Sư Tiêu Dao • Băng Hỏa Lưỡng Nghi",
            summary: "Bền bỉ biến hóa: Boomerang Sinh Tử Phù đi-về, Chiết Mai lộn sau lưng đóng băng hút máu, 3 Cầu Âm Dương chắn đạn & Đại Pháo Lưỡng Nghi 780px!",
            passive: "Sinh Tử Phù Ấn: Gắn băng ấn (tối đa 5 tầng) làm chậm, tăng +4,5% ST đánh thường/tầng & bị [R] kích nổ hồi 2,5% HP/tầng!",
            hp: 2080, bossHp: 7600, atk: 118, bossAtk: 96, speed: 358, bossSpeed: 280, range: 235, aaCd: 0.45, bossAaCd: 1.0, maxQi: 140,
            style: .monk,
            col: ChampionColors(robe: "#266152", inner: "#d49a38", sash: "#f7db86", aura: "#64ebbf", glow: "#b8ffea", skin: "#ebd0b3", hair: "bald"),
            skills: [
                SkillDef(key: "Q", kind: "ht_q", name: "Sinh Tử Phù • Hồi Phong Tiêu", short: "Hồi Phong", icon: "❄️", qi: 14, cd: 2.8, aim: .line, range: 490, radius: 48, desc: "Phóng 3 lá băng Sinh Tử Phù bay thẳng rồi vòng Boomerang quay về tay (+25% ST lượt về)!", quote: nil),
                SkillDef(key: "W", kind: "ht_w", name: "Thiên Sơn Chiết Mai Thủ", short: "Chiết Mai", icon: "🌀", qi: 18, cd: 6.6, aim: .dash, range: 340, radius: 110, desc: "Lướt vô địch xuyên qua sau lưng địch, Đóng Băng 0,78s, gắn 2 Sinh Tử Phù & hồi 6,8% Máu!", quote: nil),
                SkillDef(key: "E", kind: "ht_e", name: "Tiểu Vô Tướng • Tam Châu", short: "Tam Châu", icon: "☯️", qi: 22, cd: 8.5, aim: .selfCast, range: 140, radius: 140, desc: "Triệu hồi 3 Cầu Băng-Hỏa xoay quanh 4s + Giáp 245: tự CHẶN đạn địch & gắn băng ấn liên tục!", quote: nil),
                SkillDef(key: "R", kind: "ht_r", name: "Thiên Sơn Lục Dương • Đại Pháo", short: "Lục Dương", icon: "☄️", qi: 0, cd: 21, aim: .line, range: 760, radius: 120, desc: "Đẩy thẳng Đại Pháo Xoắn Ốc Băng-Hỏa dài 760px đóng băng & KÍCH NỔ toàn bộ Sinh Tử Phù hồi máu!", quote: "“Chí Dương rực lửa, Chí Âm hàn băng — LƯỠNG NGHI ĐẾ QUANG XUYÊN PHÁ CÀN KHÔN!”"),
            ],
            bossMoves: []
        ),

        .cuuMaTri: ChampionDef(
            id: .cuuMaTri, name: "Cưu Ma Trí", seal: "智", playable: true, isBoss: true, isMob: false,
            role: "Pháp Sư Pháp Tướng • 72 Tuyệt Kỹ Thiếu Lâm",
            summary: "Pháp sư xả chiêu liên thanh: 2 Hỏa Diễm Đao cắt chữ X, Niêm Hoa Chỉ choáng + Kim Cang Giáp, Bàn Nhược Chưởng & Biến Thân Pháp Tướng 5,5s!",
            passive: "72 Tuyệt Kỹ Thiếu Lâm: Chiêu thứ 3 cường hóa +30% uy lực & giảm ngay 1,3s hồi các chiêu cơ bản!",
            hp: 1980, bossHp: 7600, atk: 122, bossAtk: 98, speed: 354, bossSpeed: 280, range: 285, aaCd: 0.46, bossAaCd: 1.12, maxQi: 130,
            style: .lama,
            col: ChampionColors(robe: "#941e13", inner: "#e8b03c", sash: "#ff7033", aura: "#ff6e2b", glow: "#ffd97a", skin: "#e8bc94", hair: "crown"),
            skills: [
                SkillDef(key: "Q", kind: "cmt_q", name: "Hỏa Diễm Đao • Thập Tự", short: "Hỏa Đao", icon: "🔥", qi: 12, cd: 2.5, aim: .line, range: 520, radius: 55, desc: "Chém 2 lưỡi Hỏa Diễm Đao vòng cung cắt chéo chữ X & để lại thảm lửa đốt sân!", quote: nil),
                SkillDef(key: "W", kind: "cmt_w", name: "Niêm Hoa Chỉ • Kim Cang", short: "Niêm Hoa", icon: "👆", qi: 18, cd: 6.4, aim: .line, range: 540, radius: 55, desc: "Bắn Kim Chỉ nở hoa sen choáng 0,85s, nảy xích ánh sáng, đẩy lùi & nhận +180 Giáp!", quote: nil),
                SkillDef(key: "E", kind: "cmt_e", name: "Bàn Nhược Chưởng • Như Lai", short: "Bàn Nhược", icon: "☸️", qi: 22, cd: 8.6, aim: .aoe, range: 460, radius: 178, desc: "Giáng Bàn Tay Phật Kim Quang (如來神掌) từ trên trời đập nứt đất, choáng 0,85s!", quote: nil),
                SkillDef(key: "R", kind: "cmt_r", name: "Đại Luân Minh Vương Pháp Tướng", short: "Pháp Tướng", icon: "☸️", qi: 0, cd: 23, aim: .selfCast, range: 250, radius: 250, desc: "Biến Thân Pháp Tướng 5,5s (+290 Giáp, +25% Tốc Chạy, -35% Hồi Chiêu), 3 Pháp Luân Lửa cưa địch!", quote: "“Niêm Hoa! Bàn Nhược! ĐẠI LUÂN MINH VƯƠNG HIỂN THẾ — 72 TUYỆT KỸ VÔ TẬN!”"),
            ],
            bossMoves: ["flame_fan", "buddha_palms", "dharma_storm"]
        ),

        .moDungPhuc: ChampionDef(
            id: .moDungPhuc, name: "Mộ Dung Phục", seal: "慕", playable: true, isBoss: true, isMob: false,
            role: "Kiếm Sĩ Sát Thủ • Tàn Ảnh & Thất Tinh",
            summary: "Sát thủ kiếm khách cực ảo: Tham Hợp Chỉ tầm xa giảm hồi W, lướt để lại Tàn Ảnh cắt kép, phản kính Đẩu Chuyển [E] & 7 nhát Bắc Đẩu Vô Ảnh!",
            passive: "Tinh Di Kiếm Ý: Tích 3 ấn Tinh Quang phóng Hàn Tinh xuyên giáp, hồi 18 Nội Lực & tăng tốc!",
            hp: 2000, bossHp: 8000, atk: 120, bossAtk: 102, speed: 366, bossSpeed: 295, range: 175, aaCd: 0.43, bossAaCd: 1.08, maxQi: 120,
            style: .noble,
            col: ChampionColors(robe: "#1b2c52", inner: "#d6e6ff", sash: "#d8b65c", aura: "#8ea8ff", glow: "#e4eeff", skin: "#f2d9be", hair: "#12151f"),
            skills: [
                SkillDef(key: "Q", kind: "mdp_q", name: "Tham Hợp Chỉ • Xuyên Tinh", short: "Tham Hợp", icon: "✦", qi: 14, cd: 2.8, aim: .line, range: 620, radius: 36, desc: "Phóng đạo Tham Hợp Chỉ siêu mảnh 620px xuyên thẳng, tích ấn & giảm 1,05s hồi [W]!", quote: nil),
                SkillDef(key: "W", kind: "mdp_w", name: "Yến Tử Phi Vân • Tàn Ảnh", short: "Tàn Ảnh", icon: "🌙", qi: 18, cd: 6.6, aim: .dash, range: 330, radius: 90, desc: "Lướt vô địch (+135 Giáp) để lại Tàn Ảnh; 0,36s sau Tàn Ảnh phóng đường kiếm cắt kép mục tiêu!", quote: nil),
                SkillDef(key: "E", kind: "mdp_e", name: "Đẩu Chuyển Tinh Di • Phản Kính", short: "Tinh Di", icon: "🪞", qi: 20, cd: 8.6, aim: .line, range: 360, radius: 130, desc: "Mở Phản Kính 0,93s (+155 Giáp): phản 100% đạn thường & hấp thụ 41% ST rồi chém ngân hà hoàn trả!", quote: nil),
                SkillDef(key: "R", kind: "mdp_r", name: "Bắc Đẩu Thất Tinh Vô Ảnh Trảm", short: "Thất Tinh", icon: "🌠", qi: 0, cd: 21, aim: .line, range: 460, radius: 170, desc: "Vô địch dịch chuyển chớp nhoáng chém liên hoàn 7 nhát Bắc Đẩu — nhát thứ 7 kết liễu theo % máu mất!", quote: "“Dĩ Bỉ Chi Đạo, Hoàn Thi Bỉ Thân — BẮC ĐẨU THẤT TINH VÔ ẢNH TRẢM!”"),
            ],
            bossMoves: ["star_cones", "mirror_shield", "sword_rain"]
        ),

        .duThanChi: ChampionDef(
            id: .duThanChi, name: "Du Thản Chi", seal: "蠶", playable: true, isBoss: true, isMob: false,
            role: "Chiến Binh Mặt Nạ Sắt • Băng Tằm Hàn Độc",
            summary: "Đấu sĩ Juggernaut cận chiến: Xích Băng Tằm trói hút máu, lao húc miễn khống chế trải đầm độc, Dịch Cân Kinh giải CC cuồng đánh & Khổng Lồ Hóa!",
            passive: "Băng Tằm Độc Sương: Cấy Hàn Độc (tối đa 4 tầng) làm chậm; đủ 4 tầng tự Đóng Băng, nổ Độc Băng & hồi 3,2% HP!",
            hp: 2200, bossHp: 8400, atk: 112, bossAtk: 104, speed: 344, bossSpeed: 278, range: 165, aaCd: 0.47, bossAaCd: 1.06, maxQi: 125,
            style: .broad,
            col: ChampionColors(robe: "#1f2833", inner: "#3ce8b5", sash: "#8c2620", aura: "#3cf0be", glow: "#c2fff0", skin: "#9aa4ad", hair: "iron_mask"),
            skills: [
                SkillDef(key: "Q", kind: "dtc_q", name: "Băng Tằm Độc Xích • Trói Hồn", short: "Độc Xích", icon: "🦂", qi: 14, cd: 3.4, aim: .line, range: 480, radius: 52, desc: "Phóng Băng Tằm khóa Xích Hàn Độc 2,2s hút 24% ST thành Máu & Đóng Băng 0,62s nếu không thoát xích!", quote: nil),
                SkillDef(key: "W", kind: "dtc_w", name: "Hủ Thi Độc Chướng • Cuồng Lộ", short: "Cuồng Lộ", icon: "☠️", qi: 18, cd: 6.5, aim: .dash, range: 340, radius: 100, desc: "Miễn khống chế lao húc 340px hất văng địch & rải 4 vũng Đầm Hàn Độc đốt sát thương!", quote: nil),
                SkillDef(key: "E", kind: "dtc_e", name: "Dịch Cân Kinh • Hấp Độc Bạo Huyết", short: "Bạo Huyết", icon: "🛡️", qi: 16, cd: 8.8, aim: .selfCast, range: 200, radius: 200, desc: "Giải khống chế, hiến 8% HP đổi ngay Giáp 285 + Cuồng Huyết 3,6s (+28% Tốc Đánh, hút máu & +35% tốc chạy)!", quote: nil),
                SkillDef(key: "R", kind: "dtc_r", name: "Băng Tằm Vương • Khổng Lồ Hóa", short: "Tằm Vương", icon: "❄️", qi: 0, cd: 22, aim: .selfCast, range: 520, radius: 230, desc: "Khổng Lồ Hóa 4,6s (+268 Giáp, giải CC) & thả Đàn 6 Băng Tằm Vương truy sát toàn sân hút 15,5% Máu!", quote: "“Mặt Nạ Sắt bất diệt — BĂNG TẰM VƯƠNG HÓA THÂN, VẠN TẰM TRUY SÁT!”"),
            ],
            bossMoves: ["ice_worm_volley", "frost_venom_nova", "yijin_blizzard"]
        ),

        .moDungBac: ChampionDef(
            id: .moDungBac, name: "Mộ Dung Bác", seal: "博", playable: true, isBoss: false, isMob: false,
            role: "Tông Sư Đẩu Chuyển • Tham Hợp Chỉ",
            summary: "Dựng bóng Yến Phản [W], khóa huyệt [E] bắn song chỉ [Q] tích 2 Yến Ấn rồi khai mở Đại Trận Đẩu Chuyển Tinh Di [R] phản vạn đạn (kể cả Chiêu Cuối!) & Hoàn Thi Bỉ Thân!",
            passive: "Đánh thường lên mục tiêu có Yến Ấn tăng 25% ST mỗi ấn & giảm 0,30s hồi Q. Tối đa 2 ấn trong 5 giây.",
            hp: 2020, bossHp: 8800, atk: 119, bossAtk: 105, speed: 354, bossSpeed: 290, range: 274, aaCd: 0.46, bossAaCd: 1.0, maxQi: 110,
            style: .noble,
            col: ChampionColors(robe: "#34214f", inner: "#8763ac", sash: "#d0a063", aura: "#bd8aff", glow: "#ffdfa4", skin: "#dfad86", hair: "#384464"),
            skills: [
                SkillDef(key: "Q", kind: "mdb_q", name: "Tham Hợp Chỉ", short: "Tham Hợp", icon: "博", qi: 14, cd: 2.65, aim: .line, range: 535, radius: 44, desc: "Chỉ lực xuyên hàng đặt Yến Ấn. Đủ 2 ấn nhận giáp 120. Nếu còn bóng yến [W], bóng cùng bắn về điểm ngắm!", quote: nil),
                SkillDef(key: "W", kind: "mdb_w", name: "Yến Phản • Di Hình Hoán Ảnh", short: "Yến Phản", icon: "博", qi: 18, cd: 7.0, aim: .dash, range: 175, radius: 105, desc: "Giải khống chế, lùi tạo giáp 195. Bóng nổ sau 0,4s đặt Yến Ấn & ở lại 3,8s tiếp ứng Q và E!", quote: nil),
                SkillDef(key: "E", kind: "mdb_e", name: "Phong Huyệt", short: "Phong Huyệt", icon: "博", qi: 22, cd: 7.8, aim: .aoe, range: 430, radius: 140, desc: "Khóa huyệt sau 0,3s (choáng 0,9s). Nếu còn bóng yến, sợi chỉ nối bóng với tâm trận làm chậm trước khi khóa!", quote: nil),
                SkillDef(key: "R", kind: "mdb_r", name: "Đẩu Chuyển Tinh Di • Vạn Tinh Quy Nguyên", short: "Đẩu Chuyển", icon: "🪞", qi: 0, cd: 23, aim: .aoe, range: 480, radius: 176, desc: "[CHIÊU CUỐI PRO MAX] Bá Thể + Giáp 185, mở Đại Trận 1,1s: PHẢN NGƯỢC VẠN ĐẠN (kể cả Chiêu Cuối!) hóa đạn Tử Quang truy đuổi gắn Yến Ấn, hấp thụ 26%–48% ST, kéo 7 tia Bắc Đẩu & giáng 2 đợt Hoàn Thi Bỉ Thân!", quote: "“Dĩ Bỉ Chi Đạo, Hoàn Thi Bỉ Thân — ĐẨU CHUYỂN TINH DI, DI TINH HOÁN ĐẨU!”"),
            ],
            bossMoves: []
        ),

        .tieuVienSon: ChampionDef(
            id: .tieuVienSon, name: "Tiêu Viễn Sơn", seal: "遠", playable: true, isBoss: false, isMob: false,
            role: "Thiết Kỵ Quyền Cước • Phá Trận",
            summary: "Dựng Kim Cang Hộ Thể [W] lao Thiết Kỵ [Q], rải 3 đợt Liệt Địa [E] đặt dấu rạn rồi phá dấu bằng [Q] hoặc [R] Nhạn Môn Chấn Sơn!",
            passive: "Đòn đánh thứ 3 gây 185% ST, hồi 2,5% Máu & giảm 0,96s hồi W. E và phản chấn W đặt Dấu Rạn trong 4 giây.",
            hp: 2220, bossHp: 8800, atk: 114, bossAtk: 105, speed: 354, bossSpeed: 285, range: 149, aaCd: 0.46, bossAaCd: 1.0, maxQi: 110,
            style: .broad,
            col: ChampionColors(robe: "#38252a", inner: "#963c2a", sash: "#eeaa49", aura: "#ff853f", glow: "#ffe499", skin: "#cd9367", hair: "#332d32"),
            skills: [
                SkillDef(key: "Q", kind: "tvs_q", name: "Thiết Kỵ Xung Phong", short: "Thiết Kỵ", icon: "遠", qi: 16, cd: 4.3, aim: .dash, range: 355, radius: 60, desc: "Xung phong đẩy lùi. Va tường hoặc phá Dấu Rạn choáng 0,88s, tạo giáp 126 & giảm 3s hồi E!", quote: nil),
                SkillDef(key: "W", kind: "tvs_w", name: "Kim Cang Hộ Thể", short: "Hộ Thể", icon: "遠", qi: 18, cd: 8.8, aim: .selfCast, range: 188, radius: 188, desc: "Giải khống chế, xóa độc, dựng giáp 268. Sau 1,1s phản chấn theo giáp đã hấp thụ & đặt Dấu Rạn!", quote: nil),
                SkillDef(key: "E", kind: "tvs_e", name: "Liệt Địa Quyền", short: "Liệt Địa", icon: "遠", qi: 22, cd: 6.2, aim: .line, range: 425, radius: 78, desc: "Ba đợt nứt đất nối tiếp nhau làm chậm và đặt Dấu Rạn để Q hoặc R phá dấu!", quote: nil),
                SkillDef(key: "R", kind: "tvs_r", name: "Nhạn Môn Chấn Sơn", short: "Chấn Sơn", icon: "遠", qi: 0, cd: 22, aim: .aoe, range: 420, radius: 192, desc: "Nhảy giáng phá Dấu Rạn gây choáng + 3 dư chấn. Trúng tâm lập tức hồi ngay Q & nhận giáp 222!", quote: "“Nhạn Môn Quan huyết lệ — THIẾT KỴ PHÁ SƠN HÀ!”"),
            ],
            bossMoves: []
        ),

        .thienSonDongLao: ChampionDef(
            id: .thienSonDongLao, name: "Thiên Sơn Đồng Lão", seal: "童", playable: true, isBoss: false, isMob: false,
            role: "Linh Thứu Cung Chủ • Mai Hoa Cấm Chế",
            summary: "Đặt trận Mai Hoa [E] dưới chân địch, ném 3 phiến Sinh Tử Phù [Q], lướt Đạp Tuyết [W] dời hoa đóng băng rồi thu phù [R] Bát Hoang Lục Hợp!",
            passive: "Đánh thường lên địch có phù tăng +15% ST/tầng, làm chậm & giảm 0,35s hồi E. Tối đa 3 phù trong 6 giây.",
            hp: 2000, bossHp: 8200, atk: 118, bossAtk: 102, speed: 364, bossSpeed: 290, range: 252, aaCd: 0.46, bossAaCd: 1.0, maxQi: 110,
            style: .monk,
            col: ChampionColors(robe: "#811832", inner: "#e5435f", sash: "#ffca76", aura: "#ff7296", glow: "#ffe79b", skin: "#ffddbc", hair: "#39243d"),
            skills: [
                SkillDef(key: "Q", kind: "tsdl_q", name: "Sinh Tử Phù", short: "Sinh Tử", icon: "童", qi: 13, cd: 2.7, aim: .line, range: 495, radius: 46, desc: "Phóng 3 phiến băng gắn phù. Đánh vào địch đã có 2 phù tạo giáp 130 & giảm 1,25s hồi W!", quote: nil),
                SkillDef(key: "W", kind: "tsdl_w", name: "Đạp Tuyết Vô Ngân", short: "Đạp Tuyết", icon: "童", qi: 18, cd: 6.9, aim: .dash, range: 280, radius: 95, desc: "Giải khống chế, giáp 185 & lướt. Trúng địch hồi ngay Q; lướt qua trận hoa sẽ dời hoa & đóng băng!", quote: nil),
                SkillDef(key: "E", kind: "tsdl_e", name: "Mai Hoa Cấm", short: "Mai Hoa", icon: "童", qi: 24, cd: 8.1, aim: .aoe, range: 450, radius: 145, desc: "Đặt trận mai 3,2s: lần nở đầu đóng băng & gài 2 phù, 3 đợt tiếp theo bồi thêm phù!", quote: nil),
                SkillDef(key: "R", kind: "tsdl_r", name: "Bát Hoang Lục Hợp", short: "Bát Hoang", icon: "童", qi: 0, cd: 21, aim: .selfCast, range: 410, radius: 410, desc: "Thu toàn bộ phù trong vùng, tạo giáp 245 & tăng tốc; mỗi phù kéo dài đóng băng, hồi máu & bắn trả băng phiến!", quote: "“Bát Hoang Lục Hợp — DUY NGÃ ĐỘC TÔN!”"),
            ],
            bossMoves: []
        ),

        .lyThuThuy: ChampionDef(
            id: .lyThuThuy, name: "Lý Thu Thủy", seal: "李", playable: true, isBoss: false, isMob: false,
            role: "Tây Hạ Hoàng Phi • Kính Hoa Thủy Nguyệt",
            summary: "Phóng nguyệt nhận Bạch Hồng [Q], lướt Lưu Ảnh [W] đón đường về, chém song quạt [E] choáng & kết liễu bằng [R] Kính Hoa Thủy Nguyệt!",
            passive: "Bóng W tồn tại 3,5s. Đánh thường khi địch gần bóng tăng +53% ST & giảm 0,27s hồi Q!",
            hp: 1960, bossHp: 8000, atk: 121, bossAtk: 102, speed: 370, bossSpeed: 295, range: 168, aaCd: 0.43, bossAaCd: 1.0, maxQi: 110,
            style: .scholar,
            col: ChampionColors(robe: "#28585f", inner: "#a5e5d8", sash: "#ffd777", aura: "#5dedd7", glow: "#dafffa", skin: "#ffdec3", hair: "#27304e"),
            skills: [
                SkillDef(key: "Q", kind: "ltt_q", name: "Bạch Hồng Chưởng", short: "Bạch Hồng", icon: "李", qi: 14, cd: 2.9, aim: .line, range: 480, radius: 48, desc: "Nguyệt nhận bay ra rồi quay về tay: lượt về tạo giáp 122 & giảm 1,45s hồi W. Bóng phóng thêm lưỡi!", quote: nil),
                SkillDef(key: "W", kind: "ltt_w", name: "Lăng Ba Lưu Ảnh", short: "Lưu Ảnh", icon: "李", qi: 19, cd: 7.2, aim: .dash, range: 310, radius: 95, desc: "Giải khống chế, giáp 188, lướt để lại bóng. Dùng khi Q đang bay phóng thêm 1 lưỡi & -1,15s hồi Q!", quote: nil),
                SkillDef(key: "E", kind: "ltt_e", name: "Hàn Ngọc Đoản Kiếm", short: "Hàn Ngọc", icon: "李", qi: 19, cd: 6.4, aim: .cone, range: 345, radius: 130, desc: "Chém quạt từ bản thể và bóng về điểm ngắm. Địch trúng cả 2 nhát bị choáng ngay lập tức!", quote: nil),
                SkillDef(key: "R", kind: "ltt_r", name: "Kính Hoa Thủy Nguyệt", short: "Thủy Nguyệt", icon: "李", qi: 0, cd: 20, aim: .aoe, range: 470, radius: 162, desc: "Giáp 235 & tung 3 nhát cắt chéo. Nếu còn bóng, lướt xuyên tiêu bóng chém thêm nhát thứ 4 & -2,6s hồi W!", quote: "“Kính Hoa Thủy Nguyệt — BẠCH HỒNG QUÁN NHẬT!”"),
            ],
            bossMoves: []
        ),

        // MARK: - Story Bosses
        .dinhXuanThu: ChampionDef(
            id: .dinhXuanThu, name: "Đinh Xuân Thu", seal: "丁", playable: false, isBoss: true, isMob: false,
            role: "Tinh Túc Lão Quái • Hóa Công Đại Pháp", summary: "", passive: "",
            hp: 7000, bossHp: 7000, atk: 96, bossAtk: 96, speed: 265, bossSpeed: 265, range: 275, aaCd: 1.15, bossAaCd: 1.15, maxQi: 120,
            style: .elder,
            col: ChampionColors(robe: "#1c3d2b", inner: "#48e084", sash: "#9ef5bd", aura: "#49e083", glow: "#b8ffd2", skin: "#efcbb0", hair: "#e4ede8"),
            skills: [], bossMoves: ["poison_rings", "vortex_drain", "flame_fan"]
        ),
        .doanDienKhanh: ChampionDef(
            id: .doanDienKhanh, name: "Đoàn Diên Khánh", seal: "延", playable: false, isBoss: true, isMob: false,
            role: "Ác Quán Mãn Doanh • Nhất Dương Chỉ", summary: "", passive: "",
            hp: 6600, bossHp: 6600, atk: 94, bossAtk: 94, speed: 270, bossSpeed: 270, range: 255, aaCd: 1.12, bossAaCd: 1.12, maxQi: 120,
            style: .gaunt,
            col: ChampionColors(robe: "#292422", inner: "#8f3324", sash: "#c9a664", aura: "#f0bc48", glow: "#ffea9e", skin: "#dbbda2", hair: "#302d2d"),
            skills: [], bossMoves: ["yiyang_lines", "crutch_slam", "flame_fan"]
        ),
        .voDanhThanTang: ChampionDef(
            id: .voDanhThanTang, name: "Vô Danh Thần Tăng", seal: "禪", playable: false, isBoss: true, isMob: false,
            role: "Tảo Địa Tăng • Tàng Kinh Các Chí Tôn", summary: "", passive: "",
            hp: 10800, bossHp: 10800, atk: 114, bossAtk: 114, speed: 285, bossSpeed: 285, range: 270, aaCd: 1.02, bossAaCd: 1.02, maxQi: 150,
            style: .elder,
            col: ChampionColors(robe: "#59554e", inner: "#d4ae58", sash: "#fae08c", aura: "#ffe182", glow: "#fff8d4", skin: "#ebd0b3", hair: "bald_white"),
            skills: [], bossMoves: ["buddha_palms", "mirror_shield", "dharma_storm"]
        ),

        // MARK: - Minions
        .phienTang: ChampionDef(
            id: .phienTang, name: "Phiên Tăng Thổ Phồn", seal: "番", playable: false, isBoss: false, isMob: true,
            role: "Võ Tăng", summary: "", passive: "",
            hp: 720, bossHp: 720, atk: 54, bossAtk: 54, speed: 225, bossSpeed: 225, range: 100, aaCd: 1.12, bossAaCd: 1.12, maxQi: 50,
            style: .monk,
            col: ChampionColors(robe: "#751f16", inner: "#c48f35", sash: "#e0622d", aura: "#ff7033", glow: "#ffc48a", skin: "#d9aa82", hair: "bald"),
            skills: [], bossMoves: []
        ),
        .tuHienKiem: ChampionDef(
            id: .tuHienKiem, name: "Cao Thủ Tụ Hiền", seal: "俠", playable: false, isBoss: false, isMob: true,
            role: "Kiếm Khách", summary: "", passive: "",
            hp: 800, bossHp: 800, atk: 58, bossAtk: 58, speed: 242, bossSpeed: 242, range: 112, aaCd: 1.08, bossAaCd: 1.08, maxQi: 50,
            style: .scholar,
            col: ChampionColors(robe: "#303642", inner: "#872f24", sash: "#d1a75a", aura: "#e0b868", glow: "#fff0c4", skin: "#e6be9a", hair: "#171615"),
            skills: [], bossMoves: []
        ),
        .tinhTucDeTu: ChampionDef(
            id: .tinhTucDeTu, name: "Đệ Tử Tinh Túc", seal: "毒", playable: false, isBoss: false, isMob: true,
            role: "Độc Sư", summary: "", passive: "",
            hp: 680, bossHp: 680, atk: 56, bossAtk: 56, speed: 228, bossSpeed: 228, range: 280, aaCd: 1.25, bossAaCd: 1.25, maxQi: 50,
            style: .scholar,
            col: ChampionColors(robe: "#1a3829", inner: "#42b872", sash: "#82f0ac", aura: "#4ee888", glow: "#b8ffd2", skin: "#e2c2a2", hair: "#1c1b19"),
            skills: [], bossMoves: []
        ),
        .yenKiemKhach: ChampionDef(
            id: .yenKiemKhach, name: "Kiếm Khách Cô Tô", seal: "燕", playable: false, isBoss: false, isMob: true,
            role: "Kiếm Sĩ", summary: "", passive: "",
            hp: 860, bossHp: 860, atk: 62, bossAtk: 62, speed: 250, bossSpeed: 250, range: 116, aaCd: 1.06, bossAaCd: 1.06, maxQi: 50,
            style: .noble,
            col: ChampionColors(robe: "#1f2e4d", inner: "#a5bff0", sash: "#7598d6", aura: "#94b8f5", glow: "#dce9ff", skin: "#ebd0b5", hair: "#131620"),
            skills: [], bossMoves: []
        ),
    ]
}
