import Foundation
import WallpaperCore

// Asks every keyless source for real wallpapers and reports what came back.
//   swift run --package-path Packages/WallpaperCore source-check
// Set PEXELS_API_KEY to check Pexels too.

let client = URLSessionHTTPClient()
var sources: [any WallpaperSource] = [RedditSource(), WallhavenSource(), BingDailySource(), AppleAerialsSource()]
if let key = ProcessInfo.processInfo.environment["PEXELS_API_KEY"], !key.isEmpty {
    sources.append(PexelsSource(apiKey: key))
}
let scopes: [(String, SourceQuery.Scope)] = [
    ("general", .general),
    ("cars", .interest(InterestCatalog.preset(id: "cars")!)),
    ("onePiece", .interest(InterestCatalog.preset(id: "onePiece")!)),
    ("nature", .interest(InterestCatalog.preset(id: "nature")!)),
]

func reach(_ url: URL) async -> String {
    var request = URLRequest(url: url)
    request.httpMethod = "HEAD"
    guard let (_, response) = try? await client.data(for: request) else { return "unreachable" }
    let size = response.expectedContentLength
    return "HTTP \(response.statusCode)" + (size > 0 ? ", \(size / 1_000_000) MB" : "")
}

var failed = false
for source in sources {
    for (name, scope) in scopes {
        for kind in MediaKind.allCases {
            guard source.supports(SourceQuery(scope: scope, kind: kind, sort: .top)) else { continue }
            let service = FeedService(sources: [source], client: client)
            let page = await service.load(FeedRequest(scopes: [scope], kind: kind, sort: .top))
            let mark = page.items.isEmpty ? "✘" : "✔"
            if page.items.isEmpty { failed = true }
            print("\(mark) \(source.id.displayName) · \(name) · \(kind.rawValue): \(page.items.count) items \(page.errors.map(\.message))")
            if let first = page.items.first {
                print("    \(first.title) — \(first.resolutionLabel ?? "?") — media \(await reach(first.mediaURL)), thumb \(await reach(first.thumbnailURL))")
                if let preview = first.previewURL { print("    preview \(await reach(preview))") }
            }
        }
    }
}

if CommandLine.arguments.contains("--aerials") {
    // Which of Apple's manifests is the best one to use?
    let base = "https://sylvan.apple.com/Aerials/"
    let deep = "https://sylvan.apple.com/itunes-assets/Aerials126/v4/"
    for path in [
        "\(base)resources-16.tar", "\(base)resources-15.tar", "\(base)resources-atv-23J-2.tar",
        "\(deep)c0/45/d9/c045d9d0-9606-1535-62fe-189edb4f79eb/resources-atv-23J-2.tar",
        "\(deep)82/2e/34/822e344c-f5d2-878c-3d56-508d5b09ed61/resources-26-4-1.tar",
    ] {
        do {
            let (data, response) = try await client.data(for: URLRequest(url: URL(string: path)!))
            print("— \(path.split(separator: "/").last!) HTTP \(response.statusCode) \(data.count) bytes")
            guard let json = AppleAerialsSource.manifestJSON(in: data),
                  let root = try JSONSerialization.jsonObject(with: json) as? [String: Any],
                  let assets = root["assets"] as? [[String: Any]] else { print("   no entries.json"); continue }
            var keys: [String: Int] = [:]
            for asset in assets { for key in asset.keys { keys[key, default: 0] += 1 } }
            print("   \(assets.count) assets, keys: \(keys.sorted { $0.key < $1.key }.map { "\($0.key)=\($0.value)" }.joined(separator: " "))")
            print("   labels: \(Set(assets.compactMap { $0["accessibilityLabel"] as? String }).sorted().prefix(60).joined(separator: ", "))")
            for category in root["categories"] as? [[String: Any]] ?? [] { print("   category \(category["localizedNameKey"] ?? "?")") }
            if let sample = assets.first(where: { $0["previewImage"] != nil }) ?? assets.first {
                for (key, value) in sample.sorted(by: { $0.key < $1.key }) {
                    if let text = value as? String, let url = URL(string: text), url.scheme == "https" {
                        print("   \(key): \(await reach(url)) \(url.lastPathComponent)")
                    }
                }
            }
        } catch {
            print("— \(path): \(error.localizedDescription)")
        }
    }
}
exit(failed ? 1 : 0)
