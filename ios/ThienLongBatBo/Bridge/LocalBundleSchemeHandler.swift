import Foundation
import WebKit

/// Serves the offline-bundled PixiJS v8 WebGL game (`WebBundle/`) over `tlbb://localhost/...`
/// with full ES module MIME headers and CORS support inside WKWebView.
final class LocalBundleSchemeHandler: NSObject, WKURLSchemeHandler {
    private var stoppedTasks = Set<ObjectIdentifier>()

    func webView(_ webView: WKWebView, start urlSchemeTask: any WKURLSchemeTask) {
        let taskID = ObjectIdentifier(urlSchemeTask as AnyObject)
        defer { stoppedTasks.remove(taskID) }

        guard let requestURL = urlSchemeTask.request.url else {
            fail(urlSchemeTask, taskID: taskID, code: 400)
            return
        }

        guard let bundleRoot = Bundle.main.resourceURL?.appendingPathComponent("WebBundle", isDirectory: true) else {
            fail(urlSchemeTask, taskID: taskID, code: 500)
            return
        }

        var relativePath = requestURL.path
        while relativePath.hasPrefix("/") {
            relativePath.removeFirst()
        }
        if relativePath.isEmpty {
            relativePath = "index.html"
        }

        let stdRoot = bundleRoot.standardizedFileURL
        var targetURL = stdRoot.appendingPathComponent(relativePath).standardizedFileURL

        // Prevent directory traversal outside WebBundle
        if !targetURL.path.hasPrefix(stdRoot.path) {
            fail(urlSchemeTask, taskID: taskID, code: 403)
            return
        }

        var isDir: ObjCBool = false
        if !FileManager.default.fileExists(atPath: targetURL.path, isDirectory: &isDir) || isDir.boolValue {
            targetURL = stdRoot.appendingPathComponent("index.html").standardizedFileURL
        }

        guard let data = try? Data(contentsOf: targetURL) else {
            fail(urlSchemeTask, taskID: taskID, code: 404)
            return
        }

        guard !stoppedTasks.contains(taskID) else { return }

        let mime = Self.mimeType(forExtension: targetURL.pathExtension)
        let headers: [String: String] = [
            "Content-Type": mime,
            "Content-Length": "\(data.count)",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-cache",
        ]

        if let response = HTTPURLResponse(
            url: requestURL,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: headers
        ) {
            urlSchemeTask.didReceive(response)
            urlSchemeTask.didReceive(data)
            urlSchemeTask.didFinish()
        } else {
            fail(urlSchemeTask, taskID: taskID, code: 500)
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: any WKURLSchemeTask) {
        let taskID = ObjectIdentifier(urlSchemeTask as AnyObject)
        stoppedTasks.insert(taskID)
    }

    private func fail(_ task: any WKURLSchemeTask, taskID: ObjectIdentifier, code: Int) {
        guard !stoppedTasks.contains(taskID) else { return }
        let err = NSError(
            domain: NSURLErrorDomain,
            code: code,
            userInfo: [NSLocalizedDescriptionKey: "WebBundle error \(code)"]
        )
        task.didFailWithError(err)
    }

    private static func mimeType(forExtension ext: String) -> String {
        switch ext.lowercased() {
        case "html", "htm":
            return "text/html; charset=utf-8"
        case "js", "mjs":
            return "application/javascript; charset=utf-8"
        case "css":
            return "text/css; charset=utf-8"
        case "json":
            return "application/json; charset=utf-8"
        case "svg":
            return "image/svg+xml"
        case "png":
            return "image/png"
        case "jpg", "jpeg":
            return "image/jpeg"
        case "webp":
            return "image/webp"
        case "woff2":
            return "font/woff2"
        case "woff":
            return "font/woff"
        case "mp3":
            return "audio/mpeg"
        case "wav":
            return "audio/wav"
        default:
            return "application/octet-stream"
        }
    }
}
