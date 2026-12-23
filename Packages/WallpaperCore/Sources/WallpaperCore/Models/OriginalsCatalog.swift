import Foundation

/// The looping wallpapers drawn for this app and shipped inside it. They need
/// no network and no key, so live wallpapers work from the first launch.
/// Each one is `<slug>.mp4` (4K loop), `<slug>.jpg` (still) and
/// `<slug>-thumb.jpg` in the app's resources.
public struct OriginalsCatalog: Sendable {
    public struct Entry: Sendable, Hashable {
        public let slug: String
        public let title: String
        public let interestIDs: [String]
    }

    public static let loopDuration = 12.0

    public static let entries: [Entry] = [
        Entry(slug: "night-drive", title: "Night Drive", interestIDs: ["cars", "cities"]),
        Entry(slug: "the-swell", title: "The Swell", interestIDs: ["surfing", "nature"]),
        Entry(slug: "floodlights", title: "Floodlights", interestIDs: ["football"]),
        Entry(slug: "night-rider", title: "Night Rider", interestIDs: ["motorbikes", "cities"]),
        Entry(slug: "rooftop-watch", title: "Rooftop Watch", interestIDs: ["superheroes", "cities"]),
        Entry(slug: "grand-voyage", title: "Grand Voyage", interestIDs: ["onePiece", "nature"]),
        Entry(slug: "sunset-run", title: "Sunset Run", interestIDs: ["cars", "nature"]),
        Entry(slug: "ringed-world", title: "Ringed World", interestIDs: ["space", "minimal"]),
        Entry(slug: "firefly-woods", title: "Firefly Woods", interestIDs: ["nature", "anime"]),
        Entry(slug: "drift", title: "Drift", interestIDs: ["minimal"]),
    ]

    /// Every original whose files are present, live versions first.
    public let wallpapers: [Wallpaper]

    public init(directory: URL?, fileExists: (URL) -> Bool = { FileManager.default.fileExists(atPath: $0.path) }) {
        guard let directory else {
            wallpapers = []
            return
        }
        func make(_ entry: Entry, _ kind: MediaKind) -> Wallpaper? {
            let media = directory.appendingPathComponent("\(entry.slug).\(kind == .video ? "mp4" : "jpg")")
            guard fileExists(media) else { return nil }
            let thumb = directory.appendingPathComponent("\(entry.slug)-thumb.jpg")
            return Wallpaper(
                id: "originals:\(kind.rawValue)-\(entry.slug)", source: .originals, kind: kind, title: entry.title,
                thumbnailURL: fileExists(thumb) ? thumb : media, mediaURL: media,
                width: 3840, height: 2160, duration: kind == .video ? Self.loopDuration : nil,
                interestIDs: entry.interestIDs)
        }
        wallpapers = Self.entries.compactMap { make($0, .video) } + Self.entries.compactMap { make($0, .photo) }
    }

    /// The same wallpaper with this launch's file paths. Saved favorites and
    /// history keep old paths, which break when the app is moved or updated.
    public func refreshed(_ wallpaper: Wallpaper) -> Wallpaper {
        guard wallpaper.source == .originals else { return wallpaper }
        return wallpapers.first { $0.id == wallpaper.id } ?? wallpaper
    }
}

extension Wallpaper {
    /// Whether something already on this Mac belongs in a feed scope.
    func matches(_ scope: SourceQuery.Scope) -> Bool {
        switch scope {
        case .general:
            return true
        case .interest(let interest):
            if interestIDs.contains(interest.id) { return true }
            return interest.isCustom && matches(text: interest.name)
        case .search(let text):
            return matches(text: text)
        }
    }

    private func matches(text: String) -> Bool {
        let interests = interestIDs.compactMap(InterestCatalog.preset(id:))
        let haystack = ([title] + interests.flatMap { [$0.name] + $0.searchTerms })
            .joined(separator: " ").lowercased().split { !$0.isLetter && !$0.isNumber }.map(String.init)
        let words = text.lowercased().split { !$0.isLetter && !$0.isNumber }.map(String.init)
        guard !words.isEmpty else { return false }
        // "car" finds "cars" and the other way round.
        return words.allSatisfy { word in
            haystack.contains { $0 == word || $0 == word + "s" || $0 + "s" == word }
        }
    }
}
