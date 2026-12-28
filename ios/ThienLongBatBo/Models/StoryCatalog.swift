import Foundation

enum StoryCatalog {
    static let bossBanter: [ChampionId: (p2: String, p3: String)] = [
        .cuuMaTri: (
            "“Khá lắm! Ngươi mới thấy phần nổi của 72 Tuyệt Kỹ Thiếu Lâm — Hỏa Diễm Đao, KHỞI!”",
            "“Bần tăng tuyệt không bại trước võ công Trung Nguyên — ĐẠI PHÁP LUÂN, HỦY DIỆT!”"
        ),
        .moDungPhuc: (
            "“Lấy gậy ông đập lưng ông! Đẩu Chuyển Tinh Di — Cô Tô Mộ Dung gia tuyệt không cúi đầu!”",
            "“Đại Yên phục quốc chỉ cách một bước! Thất Tinh Kiếm Trận — ĐOẠT MỆNH!”"
        ),
        .duThanChi: (
            "“Băng Tằm Hàn Độc kết hợp Dịch Cân Kinh — ai cản nổi Thiết Đầu Nhân ta!”",
            "“A Tử cô nương đang nhìn ta! BĂNG TẰM VƯƠNG TÁI THẾ — ĐÓNG BĂNG TẤT CẢ!”"
        ),
        .dinhXuanThu: (
            "“Tinh Túc lão tiên pháp lực vô biên — mau nộp hết nội lực cho Hóa Công Đại Pháp!”",
            "“Đừng hòng sống rời Lôi Cổ Sơn! TINH TÚC ĐỘC HẢI — PHỦ KÍN TRỜI ĐẤT!”"
        ),
        .doanDienKhanh: (
            "“Ác Quán Mãn Doanh! Xem ngươi đỡ nổi Nhất Dương Chỉ kết hợp Thiết Trượng thế nào!”",
            "“Huyết chiến đến hơi thở cuối cùng — NHẤT DƯƠNG CHỈ LỤC ĐẠO TỀ PHÁT!”"
        ),
        .voDanhThanTang: (
            "“A Di Đà Phật. Sát khí quá nặng, hãy thử phá Tam Xích Khí Tường của lão nạp xem sao.”",
            "“Thiện tai! Công lực đã đạt cảnh giới thượng thừa — hãy tiếp chiêu Như Lai Bát Chưởng!”"
        ),
    ]

    static let chapters: [StoryChapter] = [
        StoryChapter(
            id: 1, num: "HỒI I", title: "Thiên Long Tự — Hỏa Diễm Kinh Thiên", arena: .tianlong,
            party: [.doanDu], reward: 160, sceneTag: "Đại Lý • Thiên Long Cổ Tự",
            mobWave: [.phienTang, .phienTang, .phienTang, .phienTang],
            bossWave: BossWaveEntry(id: .cuuMaTri, name: "Cưu Ma Trí (Thăm Dò)", hp: 5600, atk: 88),
            summary: "Đại Luân Minh Vương Cưu Ma Trí mang Hỏa Diễm Đao lên Thiên Long Tự ép giao Lục Mạch Thần Kiếm Phổ. Đoàn Dự lĩnh ngộ kiếm khí bảo vệ cổ tự!",
            cutscene: [
                CutsceneLine(side: "narrator", left: .doanDu, right: .cuuMaTri, scene: "Đại Lý • Mâu Ni Đường", mood: "CĂNG THẲNG", sfx: "bell", speaker: "Lời Dẫn Truyện", role: "Thiên Long Cổ Tự", text: "Ba nén bái thiếp trầm hương cháy rực không cần lửa đặt trước Mâu Ni Đường. Quốc Sư Thổ Phồn — Đại Luân Minh Vương Cưu Ma Trí — một mình bước vào chốn thiền môn Đại Lý.", choices: []),
                CutsceneLine(side: "right", left: .doanDu, right: .cuuMaTri, scene: nil, mood: "NGẠO MẠN", sfx: "cmt_w", speaker: "Cưu Ma Trí", role: "Đại Luân Minh Vương", text: "“A Di Đà Phật! Bần tăng hứa với cố nhân Mộ Dung Bác mang Lục Mạch Thần Kiếm Phổ đến đốt trước mộ phần. Nếu không giao ra, Hỏa Diễm Đao vô tình thiêu rụi cổ tự!”", choices: []),
                CutsceneLine(side: "left", left: .doanDu, right: .cuuMaTri, scene: nil, mood: "QUYẾT TÂM", sfx: "dd_q", speaker: "Đoàn Dự", role: "Thế Tử Đại Lý • Lục Mạch Thần Kiếm", text: "“Khô Vinh trưởng lão đã thiêu kiếm phổ rồi — nhưng tại hạ lỡ nhớ hết trong đầu! Dùng cần trái di chuyển, kéo-thả Q/W/E/R định hướng để phá Hỏa Diễm Đao!”", choices: [
                    CutsceneChoice(label: "Thúc giục Lục Mạch Kiếm Ý (R hồi ngay 3,5s & +12% ST)", bonus: CutsceneBonus(ultCharge: true, atkBonus: 0.12)),
                    CutsceneChoice(label: "Vận Bắc Minh Hộ Thể (+420 Giáp trắng)", bonus: CutsceneBonus(shield: 420)),
                ]),
            ],
            outro: "Sáu đạo Lục Mạch Thần Kiếm cắt nát Hỏa Diễm Đao! Cưu Ma Trí kinh hãi rút lui, thề sẽ tái ngộ tại Thiếu Lâm Tự!"
        ),

        StoryChapter(
            id: 2, num: "HỒI II", title: "Tụ Hiền Trang — Huyết Chiến Anh Hùng Yến", arena: .juxian,
            party: [.tieuPhong], reward: 190, sceneTag: "Trung Nguyên • Tụ Hiền Trang",
            mobWave: [.tuHienKiem, .tuHienKiem, .tuHienKiem, .tuHienKiem, .tuHienKiem],
            bossWave: BossWaveEntry(id: .doanDienKhanh, name: "Đoàn Diên Khánh & Quần Hùng", hp: 6800, atk: 96),
            summary: "Vì cứu A Châu trọng thương, Tiêu Phong đơn thương độc mã xông vào Tụ Hiền Trang uống rượu tuyệt giao, đại chiến Đoàn Diên Khánh và quần hùng!",
            cutscene: [
                CutsceneLine(side: "narrator", left: .tieuPhong, right: .doanDienKhanh, scene: "Tụ Hiền Trang • Biển Đuốc", mood: "BI TRÁNG", sfx: "tp_e", speaker: "Lời Dẫn Truyện", role: "Anh Hùng Yến", text: "Hàng trăm cao thủ Trung Nguyên tụ hội thề lấy thủ cấp Kiều Phong. Nam tử vai rộng ấy vẫn ung dung bế A Châu bước vào, một lời không run sợ.", choices: []),
                CutsceneLine(side: "right", left: .tieuPhong, right: .doanDienKhanh, scene: nil, mood: "LẠNH LÙNG", sfx: "dd_q", speaker: "Đoàn Diên Khánh", role: "Ác Quán Mãn Doanh", text: "“Hừ... Giáng Long Thập Bát Chưởng danh chấn thiên hạ — hôm nay lão phu thử xem ngươi chống nổi Nhất Dương Chỉ bao nhiêu chiêu!”", choices: []),
                CutsceneLine(side: "left", left: .tieuPhong, right: .doanDienKhanh, scene: nil, mood: "HÀO KHÍ", sfx: "tp_q", speaker: "Tiêu Phong", role: "Bắc Kiều Phong", text: "“Uống cạn bát rượu tuyệt giao này, từ đây ân đoạn nghĩa tuyệt! Cho dù cả thiên hạ quay lưng, Tiêu Phong ta cũng mở đường máu cứu A Châu!”", choices: [
                    CutsceneChoice(label: "Bộc phát Long Hồn Đỉnh Phong (R 3,5s & +12% ST)", bonus: CutsceneBonus(ultCharge: true, atkBonus: 0.12)),
                    CutsceneChoice(label: "Uống cạn 3 vò Liệt Tửu (+480 Giáp Hào Khí)", bonus: CutsceneBonus(shield: 480)),
                ]),
            ],
            outro: "Năm con Kim Long gầm vang phá tan vòng vây Tụ Hiền Trang! Một bóng đen bí ẩn bất ngờ cứu Tiêu Phong và A Châu thoát khỏi biển lửa..."
        ),

        StoryChapter(
            id: 3, num: "HỒI III", title: "Lôi Cổ Sơn — Trân Lung Kỳ Cuộc", arena: .leigu,
            party: [.huTruc], reward: 220, sceneTag: "Lôi Cổ Sơn • Bàn Cờ Trân Lung",
            mobWave: [.tinhTucDeTu, .tinhTucDeTu, .tinhTucDeTu, .tinhTucDeTu, .phienTang],
            bossWave: BossWaveEntry(id: .dinhXuanThu, name: "Đinh Xuân Thu (Tinh Túc Lão Quái)", hp: 7200, atk: 98),
            summary: "Phá giải Trân Lung Kỳ Cuộc và nhận trọn 70 năm nội lực Vô Nhai Tử, Hư Trúc buộc phải thanh lý môn hộ trước phản đồ Đinh Xuân Thu!",
            cutscene: [
                CutsceneLine(side: "right", left: .huTruc, right: .dinhXuanThu, scene: "Lôi Cổ Sơn • Sương Ngọc", mood: "NHAM HIỂM", sfx: "dd_e", speaker: "Đinh Xuân Thu", role: "Tinh Túc Lão Quái", text: "“Ha ha ha! Vô Nhai Tử hồ đồ trao 70 năm nội lực cho tiểu hòa thượng ngốc nghếch ư? Hóa Công Đại Pháp sẽ hút cạn chân khí của ngươi!”", choices: []),
                CutsceneLine(side: "left", left: .huTruc, right: .dinhXuanThu, scene: nil, mood: "TỪ BI", sfx: "ht_w", speaker: "Hư Trúc", role: "Tân Chưởng Môn Tiêu Dao", text: "“A Di Đà Phật! Sư phụ dặn tiểu tăng thu hồi Bảo Thất Chỉ Hoàn và thanh lý môn hộ. Đinh sư thúc đã hại quá nhiều người, tiểu tăng đành đắc tội!”", choices: [
                    CutsceneChoice(label: "70 năm nội lực Tiêu Dao bộc phát (R 3,5s & +12% ST)", bonus: CutsceneBonus(ultCharge: true, atkBonus: 0.12)),
                    CutsceneChoice(label: "Vận Tiểu Vô Tướng hộ tâm (+460 Giáp Ngọc Bích)", bonus: CutsceneBonus(shield: 460)),
                ]),
            ],
            outro: "Đại Pháo Lưỡng Nghi kích nổ hàng loạt Sinh Tử Phù! Đinh Xuân Thu kinh hãi tung khói độc tháo chạy về phía Thiếu Lâm Tự!"
        ),

        StoryChapter(
            id: 4, num: "HỒI IV", title: "Thiếu Lâm Tự — Đại Chiến 72 Tuyệt Kỹ", arena: .shaolin,
            party: [.huTruc, .doanDu], reward: 270, sceneTag: "Tung Sơn • Đại Hùng Bảo Điện",
            mobWave: [.phienTang, .phienTang, .tinhTucDeTu, .phienTang, .tuHienKiem],
            bossWave: BossWaveEntry(id: .cuuMaTri, name: "Cưu Ma Trí (72 Tuyệt Kỹ Thiếu Lâm)", hp: 9200, atk: 108),
            summary: "Cưu Ma Trí lên Thiếu Lâm Tự khoe khoang 72 Tuyệt Kỹ. Hư Trúc vạch trần bí mật Tiểu Vô Tướng Công và hợp lực cùng Đoàn Dự đại chiến Minh Vương!",
            cutscene: [
                CutsceneLine(side: "right", left: .huTruc, right: .cuuMaTri, scene: "Tung Sơn • Thiếu Lâm Cổ Tự", mood: "KIÊU NGẠO", sfx: "cmt_q", speaker: "Cưu Ma Trí", role: "Đại Luân Minh Vương", text: "“Ha ha ha! 72 Tuyệt Kỹ Thiếu Lâm cả chùa không ai luyện thông, còn bần tăng một mình tinh thông tất cả!”", choices: []),
                CutsceneLine(side: "left", left: .huTruc, right: .cuuMaTri, scene: nil, mood: "CHÍNH TRỰC", sfx: "bell", speaker: "Hư Trúc", role: "Chưởng Môn Tiêu Dao", text: "“Xin Minh Vương đừng lừa dối thiên hạ! Công phu ngài dùng chính là Tiểu Vô Tướng Công của Tiêu Dao Phái! Nhấn đổi tướng góc trên trái để phối hợp cùng Tam đệ Đoàn Dự!”", choices: [
                    CutsceneChoice(label: "Song Huynh Đệ hợp lực (R 3,5s & +12% ST cho cả 2)", bonus: CutsceneBonus(ultCharge: true, atkBonus: 0.12)),
                    CutsceneChoice(label: "Hộ pháp Thiếu Lâm (+540 Giáp cho cả 2)", bonus: CutsceneBonus(shield: 540)),
                ]),
            ],
            outro: "Đại Pháp Luân vỡ tan trước hàng nghìn võ sĩ Trung Nguyên! Cưu Ma Trí tẩu hỏa tháo chạy, mở màn sóng gió trên đỉnh Thiếu Thất..."
        ),

        StoryChapter(
            id: 5, num: "HỒI V", title: "Thiếu Thất Sơn — Tam Huynh Đệ Kết Nghĩa", arena: .cangjing,
            party: [.tieuPhong, .huTruc, .doanDu], reward: 340, sceneTag: "Thiếu Thất Sơn • Rừng Phong Đỏ",
            mobWave: [.yenKiemKhach, .yenKiemKhach, .tuHienKiem, .yenKiemKhach, .tuHienKiem],
            bossWave: BossWaveEntry(id: .moDungPhuc, name: "Mộ Dung Phục (Nam Mộ Dung)", hp: 10200, atk: 112),
            summary: "Giữa vòng vây trên đỉnh Thiếu Thất, Hư Trúc và Đoàn Dự kết nghĩa kim lan cùng Tiêu Phong! Tam Huynh Đệ Thiên Long sát cánh đại chiến Nam Mộ Dung!",
            cutscene: [
                CutsceneLine(side: "left", left: .tieuPhong, right: .moDungPhuc, scene: "Đỉnh Thiếu Thất Sơn", mood: "HÀO HÙNG", sfx: "tp_r", speaker: "Tiêu Phong", role: "Đại Ca • Tam Huynh Đệ Thiên Long", text: "“Đời này có được Nhị đệ Hư Trúc và Tam đệ Đoàn Dự, dẫu thiên hạ đều là kẻ thù thì có đáng gì! Mộ Dung công tử, xin lĩnh giáo!”", choices: []),
                CutsceneLine(side: "right", left: .tieuPhong, right: .moDungPhuc, scene: nil, mood: "NGẠO NGHỄ", sfx: "mdp_e", speaker: "Mộ Dung Phục", role: "Nam Mộ Dung • Cô Tô", text: "“Hôm nay ta dùng Đẩu Chuyển Tinh Di và Bắc Đẩu Thất Tinh Trảm lấy danh tiếng các ngươi làm bàn đạp phục hưng Đại Yên!”", choices: [
                    CutsceneChoice(label: "Tam Huynh Đệ đồng tâm (R 3,5s & +14% ST cho cả 3)", bonus: CutsceneBonus(ultCharge: true, atkBonus: 0.14)),
                    CutsceneChoice(label: "Kết nghĩa Kim Lan bất bại (+600 Giáp cho cả 3)", bonus: CutsceneBonus(shield: 600)),
                ]),
            ],
            outro: "Giáng Long Chưởng, Lục Dương Chưởng và Lục Mạch Thần Kiếm hợp kích chấn động Thiếu Thất Sơn! Mộ Dung Phục gãy kiếm thảm bại!"
        ),

        StoryChapter(
            id: 6, num: "HỒI VI", title: "Nhạn Môn Quan — Vô Danh Thần Tăng Thí Luyện", arena: .yanmen,
            party: [.tieuPhong, .huTruc, .doanDu], reward: 520, sceneTag: "Nhạn Môn Quan • Bão Tuyết Trường Thành",
            mobWave: [.phienTang, .yenKiemKhach, .tuHienKiem, .tinhTucDeTu, .yenKiemKhach],
            bossWave: BossWaveEntry(id: .voDanhThanTang, name: "Vô Danh Thần Tăng (Tàng Kinh Các)", hp: 12800, atk: 122),
            summary: "Hồi kết bi tráng nhất Thiên Long Bát Bộ! Tam Huynh Đệ dốc trọn tuyệt học thử phá Tam Xích Khí Tường của Vô Danh Thần Tăng để đổi lấy thái bình Tống - Liêu!",
            cutscene: [
                CutsceneLine(side: "right", left: .tieuPhong, right: .voDanhThanTang, scene: "Nhạn Môn Quan • Bão Tuyết", mood: "TỪ BI", sfx: "bell", speaker: "Vô Danh Thần Tăng", role: "Tảo Địa Tăng • Tàng Kinh Các Chí Tôn", text: "“A Di Đà Phật. Ba vị thí chủ võ công tuyệt thế nhưng sát khí còn nặng. Trước khi ngăn binh đao Tống - Liêu, hãy dốc toàn lực thử phá Tam Xích Khí Tường của lão nạp.”", choices: []),
                CutsceneLine(side: "left", left: .tieuPhong, right: .voDanhThanTang, scene: nil, mood: "HÀO HÙNG", sfx: "tp_r", speaker: "Tiêu Phong", role: "Bắc Kiều Phong", text: "“Đa tạ Thần Tăng thành toàn! Ba huynh đệ xin dốc trọn tuyệt học cả đời, cầu một trận quyết chiến mãn nhãn nhất thiên hạ!”", choices: [
                    CutsceneChoice(label: "Thiên Long Tam Tuyệt (R 3,5s, +15% ST & +350 Giáp)", bonus: CutsceneBonus(ultCharge: true, atkBonus: 0.15, shield: 350)),
                    CutsceneChoice(label: "Từ Bi Hộ Pháp (+780 Giáp Phật Quang cho cả 3)", bonus: CutsceneBonus(shield: 780)),
                ]),
            ],
            outro: "Phật quang Liên Hoa nở rộ giữa bão tuyết Nhạn Môn Quan! Vô Danh Thần Tăng mỉm cười chắp tay: “Thiện tai!” — Hòa ước Tống - Liêu lập thành, huyền thoại vang danh muôn đời!"
        ),
    ]

    static func chapter(_ id: Int) -> StoryChapter {
        chapters.first(where: { $0.id == id }) ?? chapters[0]
    }
}
