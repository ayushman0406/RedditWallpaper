import Foundation

/// Where the app keeps its files and settings. The screenshot tour uses a
/// scratch folder instead, so it never touches real ones.
enum AppFolders {
    static let root: URL = {
        #if DEBUG
        if let tour = Tour.directory { return tour.appendingPathComponent("AppData", isDirectory: true) }
        #endif
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        // The app's first name; changing it would lose everyone's library.
        return base.appendingPathComponent("RedditWallpaper", isDirectory: true)
    }()

    static let defaults: UserDefaults = {
        #if DEBUG
        if Tour.directory != nil, let scratch = UserDefaults(suiteName: "RedditWallpaperTour") {
            scratch.removePersistentDomain(forName: "RedditWallpaperTour")
            return scratch
        }
        #endif
        return .standard
    }()

    /// The wallpapers that ship inside the app.
    static let originals: URL? = Bundle.main.resourceURL
}
