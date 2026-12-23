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

exit(failed ? 1 : 0)
