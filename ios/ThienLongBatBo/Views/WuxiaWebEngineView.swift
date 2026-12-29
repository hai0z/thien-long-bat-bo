import SwiftUI
import UIKit
import WebKit

private final class WeakScriptMessageProxy: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?

    init(target: WKScriptMessageHandler) {
        self.target = target
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        target?.userContentController(userContentController, didReceive: message)
    }
}

final class WuxiaGameViewController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate {
    private static let saveDefaultsKey = "tlbb_native_save_v6"
    private static let engineEntryURL = URL(string: "tlbb://localhost/index.html")!

    var onEngineReady: (() -> Void)?
    private var webView: WKWebView!

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }

    override func viewDidLoad() {
        super.viewDidLoad()
        let bgColor = UIColor(red: 0.027, green: 0.035, blue: 0.051, alpha: 1.0)
        view.backgroundColor = bgColor

        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(LocalBundleSchemeHandler(), forURLScheme: "tlbb")
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        let pagePrefs = WKWebpagePreferences()
        pagePrefs.allowsContentJavaScript = true
        config.defaultWebpagePreferences = pagePrefs

        let contentController = WKUserContentController()
        contentController.addUserScript(
            WKUserScript(
                source: Self.buildBootstrapScript(),
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true
            )
        )
        let proxy = WeakScriptMessageProxy(target: self)
        contentController.add(proxy, name: "tlbbHaptic")
        contentController.add(proxy, name: "tlbbSave")
        config.userContentController = contentController

        let wv = WKWebView(frame: view.bounds, configuration: config)
        wv.translatesAutoresizingMaskIntoConstraints = false
        wv.navigationDelegate = self
        wv.isOpaque = false
        wv.backgroundColor = bgColor
        wv.allowsBackForwardNavigationGestures = false
        wv.allowsLinkPreview = false

        let sv = wv.scrollView
        sv.backgroundColor = bgColor
        sv.isScrollEnabled = false
        sv.bounces = false
        sv.alwaysBounceVertical = false
        sv.alwaysBounceHorizontal = false
        sv.showsVerticalScrollIndicator = false
        sv.showsHorizontalScrollIndicator = false
        sv.contentInsetAdjustmentBehavior = .never
        sv.delaysContentTouches = false
        sv.canCancelContentTouches = false
        sv.pinchGestureRecognizer?.isEnabled = false

        view.addSubview(wv)
        NSLayoutConstraint.activate([
            wv.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            wv.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            wv.topAnchor.constraint(equalTo: view.topAnchor),
            wv.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])
        self.webView = wv

        HapticEngine.shared.prepare()
        wv.load(URLRequest(url: Self.engineEntryURL))
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        setNeedsStatusBarAppearanceUpdate()
        setNeedsUpdateOfHomeIndicatorAutoHidden()
        setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
    }

    // MARK: - WKScriptMessageHandler

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        switch message.name {
        case "tlbbHaptic":
            if let style = message.body as? String {
                HapticEngine.shared.trigger(style: style)
            }
        case "tlbbSave":
            if let json = message.body as? String, !json.isEmpty {
                UserDefaults.standard.set(json, forKey: Self.saveDefaultsKey)
            }
        default:
            break
        }
    }

    // MARK: - WKNavigationDelegate

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.18) { [weak self] in
            self?.onEngineReady?()
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    // MARK: - Native Save Bootstrap Script

    private static func buildBootstrapScript() -> String {
        var js = """
        window.__TLBB_IOS__ = true;
        window.__TLBB_FORCE_TOUCH__ = true;
        (function() {
          var origFetch = window.fetch;
          if (!origFetch) return;
          window.fetch = function(input, init) {
            var raw = typeof input === 'string' ? input : (input && input.url) || '';
            var resolved = '';
            try { resolved = new URL(raw, window.location.href).href; } catch (e) {}
            if (resolved.indexOf('tlbb://') === 0) {
              return new Promise(function(resolve, reject) {
                var xhr = new XMLHttpRequest();
                xhr.open((init && init.method) || 'GET', resolved, true);
                xhr.responseType = 'arraybuffer';
                xhr.onload = function() {
                  var headers = new Headers();
                  var ct = xhr.getResponseHeader('Content-Type');
                  if (ct) headers.set('Content-Type', ct);
                  resolve(new Response(xhr.response, { status: xhr.status || 200, headers: headers }));
                };
                xhr.onerror = function() { reject(new TypeError('LocalBundle XHR failed')); };
                xhr.send();
              });
            }
            return origFetch.apply(this, arguments);
          };
        })();
        """
        if let savedJSON = UserDefaults.standard.string(forKey: saveDefaultsKey),
           let b64 = savedJSON.data(using: .utf8)?.base64EncodedString() {
            js += """
            try {
              var __bin = atob("\(b64)");
              var __bytes = new Uint8Array(__bin.length);
              for (var __i = 0; __i < __bin.length; __i++) __bytes[__i] = __bin.charCodeAt(__i);
              window.__TLBB_INITIAL_SAVE__ = JSON.parse(new TextDecoder().decode(__bytes));
            } catch (__e) {}
            """
        }
        return js
    }
}

struct WuxiaWebEngineView: UIViewControllerRepresentable {
    var onEngineReady: () -> Void

    func makeUIViewController(context: Context) -> WuxiaGameViewController {
        let vc = WuxiaGameViewController()
        vc.onEngineReady = onEngineReady
        return vc
    }

    func updateUIViewController(_ uiViewController: WuxiaGameViewController, context: Context) {
        uiViewController.onEngineReady = onEngineReady
    }
}
