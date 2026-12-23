import Foundation

/// Apple's own aerial videos, streamed from Apple the way macOS and Apple TV
/// do. Free 4K live wallpapers of landscapes, cities, the sea and Earth from
/// space, with no key.
public struct AppleAerialsSource: WallpaperSource {
    public let id = SourceID.apple
    public static let manifestURL = URL(string: "https://sylvan.apple.com/Aerials/resources-16.tar")!

    private let maxVideoWidth: Int
    private let previewImages: [String: URL]

    /// `previewImages` maps asset ids to stills when the manifest has none
    /// (macOS keeps them in its own copy).
    public init(maxVideoWidth: Int = 3840, previewImages: [String: URL] = [:]) {
        self.maxVideoWidth = maxVideoWidth
        self.previewImages = previewImages
    }

    public func supports(_ query: SourceQuery) -> Bool {
        guard query.kind == .video, query.page == 1 else { return false }
        switch query.scope {
        case .general: return true
        case .search(let text): return !text.isEmpty
        case .interest(let interest): return Self.topics.contains { $0.interestIDs.contains(interest.id) }
        }
    }

    public func makeRequest(for query: SourceQuery) throws -> URLRequest {
        var request = RequestBuilder.request(Self.manifestURL)
        // The list changes a few times a year.
        request.cachePolicy = .returnCacheDataElseLoad
        request.timeoutInterval = 40
        return request
    }

    public func parse(_ data: Data, for query: SourceQuery) throws -> [Wallpaper] {
        guard let json = Self.manifestJSON(in: data) else { throw CocoaError(.fileReadCorruptFile) }
        let manifest = try JSONDecoder().decode(Manifest.self, from: json)
        let topicByCategory = Dictionary(
            (manifest.categories ?? []).map { ($0.id, Self.topic(forKey: $0.localizedNameKey ?? "")) },
            uniquingKeysWith: { first, _ in first })

        var seenLabels: [String: Int] = [:]
        var result: [Wallpaper] = []
        for asset in manifest.assets {
            guard let media = asset.video(maxWidth: maxVideoWidth) else { continue }
            let topic = (asset.categories ?? []).compactMap { topicByCategory[$0] ?? nil }.first
                ?? Self.topic(forLabel: asset.label)
            seenLabels[asset.label, default: 0] += 1
            let number = seenLabels[asset.label] ?? 1
            let wallpaper = Wallpaper(
                id: "apple:\(asset.id)", source: .apple, kind: .video,
                title: number > 1 ? "\(asset.label) \(number)" : asset.label, author: "Apple",
                thumbnailURL: asset.previewImage ?? previewImages[asset.id] ?? asset.video(maxWidth: 1920)?.url ?? media.url,
                mediaURL: media.url, width: media.width, height: media.width * 9 / 16,
                interestIDs: topic.interestIDs, previewURL: asset.video(maxWidth: 1920)?.url)
            if wallpaper.matches(query.scope) { result.append(wallpaper) }
        }
        // The list is long; an interest gets a fresh handful so it blends in.
        if case .interest = query.scope { return Array(result.seededShuffle(seed: query.seed).prefix(24)) }
        return result
    }

    /// Apple ships the list as a tar archive, or as plain JSON in older feeds.
    public static func manifestJSON(in data: Data) -> Data? {
        data.first == UInt8(ascii: "{") ? data : TarReader.file(named: "entries.json", in: data)
    }

    // MARK: - Topics

    struct Topic: Sendable { let words: [String]; let interestIDs: [String] }

    static let landscapes = Topic(words: ["landscape"], interestIDs: ["nature"])
    static let topics: [Topic] = [
        Topic(words: ["space", "earth", "orbit", "station"], interestIDs: ["space"]),
        Topic(words: ["underwater", "sea", "ocean"], interestIDs: ["nature", "surfing"]),
        Topic(words: ["cit", "los angeles", "new york", "san francisco", "london", "dubai", "hong kong"], interestIDs: ["cities"]),
        landscapes,
    ]

    static func topic(forKey key: String) -> Topic? {
        topics.first { $0.words.contains { key.lowercased().contains($0) } }
    }

    static func topic(forLabel label: String) -> Topic { topic(forKey: label) ?? landscapes }

    // MARK: - Manifest

    struct Manifest: Decodable {
        var assets: [Asset]
        var categories: [Category]?
    }

    struct Category: Decodable {
        var id: String
        var localizedNameKey: String?
    }

    /// Keys differ between Apple's manifests, so everything but the id is optional.
    struct Asset: Decodable {
        var id: String
        var label: String
        var categories: [String]?
        var previewImage: URL?
        var urls: [String: URL]

        struct Key: CodingKey {
            var stringValue: String
            var intValue: Int? { nil }
            init(stringValue: String) { self.stringValue = stringValue }
            init?(intValue: Int) { nil }
        }

        init(from decoder: Decoder) throws {
            let container = try decoder.container(keyedBy: Key.self)
            func text(_ key: String) -> String? { try? container.decode(String.self, forKey: Key(stringValue: key)) }
            id = try container.decode(String.self, forKey: Key(stringValue: "id"))
            label = text("accessibilityLabel") ?? "Aerial"
            categories = try? container.decode([String].self, forKey: Key(stringValue: "categories"))
            previewImage = text("previewImage").flatMap(URL.init(string:))
            urls = [:]
            for key in container.allKeys where key.stringValue.hasPrefix("url-") {
                if let url = text(key.stringValue).flatMap(URL.init(string:)), url.scheme == "https" { urls[key.stringValue] = url }
            }
        }

        /// SDR only: HDR video behind the desktop would dim or blow out the
        /// rest of the screen. High-frame-rate files are huge, so they come last.
        func video(maxWidth: Int) -> (url: URL, width: Int)? {
            let hd: [(String, Int)] = [("url-1080-SDR", 1920), ("url-1080-H264", 1920)]
            let uhd: [(String, Int)] = [("url-4K-SDR", 3840), ("url-4K-SDR-120FPS", 3840), ("url-4K-SDR-240FPS", 3840)]
            for (key, width) in maxWidth >= 2560 ? uhd + hd : hd + uhd {
                if let url = urls[key] { return (url, width) }
            }
            return nil
        }
    }
}
