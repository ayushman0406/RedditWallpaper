import AppIntents
import WallpaperCore

enum WallpaperKindOption: String, AppEnum {
    case photo, live

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Wallpaper Type"
    static let caseDisplayRepresentations: [WallpaperKindOption: DisplayRepresentation] = [
        .photo: "Photo", .live: "Live wallpaper",
    ]
}

struct WallpaperActionError: Error, CustomLocalizedStringResourceConvertible {
    let message: String
    var localizedStringResource: LocalizedStringResource { "\(message)" }
}

/// "Next Wallpaper" in Shortcuts, Spotlight and Siri.
struct NextWallpaperIntent: AppIntent {
    static let title: LocalizedStringResource = "Next Wallpaper"
    static let description = IntentDescription("Sets a new wallpaper picked from your interests or favorites.")

    @Parameter(title: "Type", default: .photo) var kind: WallpaperKindOption
    @Parameter(title: "Only from Favorites", default: false) var fromFavorites: Bool

    static var parameterSummary: some ParameterSummary {
        Summary("Set a new \(\.$kind)") { \.$fromFavorites }
    }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        guard let model = AppModel.current else { throw WallpaperActionError(message: "The app isn't ready yet.") }
        let media: MediaKind = kind == .live ? .video : .photo
        let picked = fromFavorites ? await model.applyRandomFavorite(kind: media) : await model.applyRandom(kind: media)
        guard let picked else { throw WallpaperActionError(message: model.lastError ?? "No wallpaper was found.") }
        return .result(dialog: "Set \(picked.title).")
    }
}

/// Pauses the live wallpaper, or plays it again.
struct ToggleLiveWallpaperIntent: AppIntent {
    static let title: LocalizedStringResource = "Pause or Play Live Wallpaper"
    static let description = IntentDescription("Pauses the live wallpaper on your desktop, or starts it again.")

    @MainActor
    func perform() async throws -> some IntentResult {
        AppModel.current?.toggleLivePause()
        return .result()
    }
}

struct WallpaperShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: NextWallpaperIntent(), phrases: ["Next wallpaper in \(.applicationName)", "New wallpaper with \(.applicationName)"],
            shortTitle: "Next Wallpaper", systemImageName: "shuffle")
        AppShortcut(
            intent: ToggleLiveWallpaperIntent(), phrases: ["Pause \(.applicationName)"],
            shortTitle: "Pause or Play Live", systemImageName: "playpause")
    }
}
