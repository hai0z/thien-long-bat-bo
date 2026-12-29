import SwiftUI

struct ContentView: View {
    @State private var engineReady = false

    var body: some View {
        ZStack {
            Color(red: 0.027, green: 0.035, blue: 0.051)
                .ignoresSafeArea()

            WuxiaWebEngineView {
                withAnimation(.easeOut(duration: 0.32)) {
                    engineReady = true
                }
            }
            .ignoresSafeArea()

            if !engineReady {
                ZStack {
                    LinearGradient(
                        colors: [
                            Color(red: 0.03, green: 0.04, blue: 0.06),
                            Color(red: 0.09, green: 0.05, blue: 0.04),
                            Color(red: 0.03, green: 0.04, blue: 0.06),
                        ],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    )
                    .ignoresSafeArea()

                    VStack(spacing: 12) {
                        Text("天 龍 八 部")
                            .font(.system(size: 16, weight: .bold, design: .serif))
                            .tracking(6)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 5)
                            .background(Color(red: 0.65, green: 0.14, blue: 0.10))
                            .overlay(
                                Rectangle()
                                    .stroke(Color(red: 0.96, green: 0.78, blue: 0.42), lineWidth: 1.5)
                            )
                            .foregroundColor(Color(red: 1.0, green: 0.95, blue: 0.85))

                        Text("THIÊN LONG BÁT BỘ")
                            .font(.system(size: 36, weight: .heavy, design: .serif))
                            .tracking(4)
                            .foregroundColor(Color(red: 1.0, green: 0.95, blue: 0.85))
                            .shadow(color: Color(red: 0.94, green: 0.72, blue: 0.28).opacity(0.45), radius: 14)

                        Text("VÕ LÂM HUYỀN THOẠI • ĐANG KHỞI ĐỘNG ĐẤU TRƯỜNG WEBGL")
                            .font(.system(size: 12, weight: .semibold))
                            .tracking(2)
                            .foregroundColor(Color(red: 0.94, green: 0.78, blue: 0.42))
                    }
                }
                .transition(.opacity)
                .allowsHitTesting(false)
            }
        }
        .statusBarHidden(true)
        .persistentSystemOverlays(.hidden)
        .onAppear {
            // Safety fallback so splash always dismisses even if navigation callback fires early
            DispatchQueue.main.asyncAfter(deadline: .now() + 2.2) {
                if !engineReady {
                    withAnimation(.easeOut(duration: 0.3)) {
                        engineReady = true
                    }
                }
            }
        }
    }
}
