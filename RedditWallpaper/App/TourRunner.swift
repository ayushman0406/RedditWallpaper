#if DEBUG
import AppKit
import Foundation
import WallpaperCore

/// Development only: `WallpapersForMac -tour <folder>` walks through every
/// screen, saves a picture of each and checks that wallpapers really change.
/// CI runs it, so a broken screen shows up before anyone installs the app.
/// Add `-tour-live` to use the real online sources.
enum Tour {
    static let directory: URL? = {
        let arguments = ProcessInfo.processInfo.arguments
        guard let index = arguments.firstIndex(of: "-tour"), index + 1 < arguments.count else { return nil }
        return URL(fileURLWithPath: arguments[index + 1], isDirectory: true)
    }()
    static let isLive = ProcessInfo.processInfo.arguments.contains("-tour-live")
}

final class TourRunner {
    private let model: AppModel
    private let coordinator: WindowCoordinator
    private weak var delegate: AppDelegate?
    private let output: URL
    private var failures = 0

    init(model: AppModel, coordinator: WindowCoordinator, delegate: AppDelegate, output: URL) {
        self.model = model
        self.coordinator = coordinator
        self.delegate = delegate
        self.output = output
    }

    func run() async {
        try? FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
        // Nothing may pause for reasons a CI machine makes up.
        model.settings.pauseVideoOnBattery = false
        model.settings.pauseVideoWhenCovered = false
        if !Tour.isLive { model.settings.enabledSources = [.originals] }
        check("originals are in the app", model.originals.wallpapers.count == OriginalsCatalog.entries.count * 2)
        check("the app has its name", Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String == "Wallpapers for Mac")
        // The id keeps everyone's settings; it must survive a rename.
        check("the app kept its id", Bundle.main.bundleIdentifier == "com.kayushman.RedditWallpaper")
        let router = coordinator.router

        coordinator.showOnboarding()
        await shoot("onboarding", "01-welcome", settle: 2)
        for id in ["football", "cars", "surfing", "motorbikes", "superheroes", "onePiece"] {
            if let interest = InterestCatalog.preset(id: id) { model.settings.toggleInterest(interest) }
        }
        for (step, name) in [("interests", "02-interests"), ("types", "03-types"), ("first", "04-first-wallpaper")] {
            router.onboardingStep = step
            await shoot("onboarding", name, settle: step == "first" ? 2 : 1)
        }
        router.finishOnboarding()

        router.libraryKind = .photo
        await shoot("library", "05-library-photos", settle: Tour.isLive ? 12 : 2)
        router.libraryKind = .video
        await shoot("library", "06-library-live", settle: Tour.isLive ? 12 : 2)
        NSApp.appearance = NSAppearance(named: .darkAqua)
        await shoot("library", "06-library-live-dark", settle: 1.5)
        for (collection, name) in collections() {
            router.librarySelection = collection
            await shoot("library", name, settle: Tour.isLive ? 9 : 1.5)
        }
        if let first = model.originals.wallpapers.first(where: { $0.kind == .video }) {
            model.toggleFavorite(first)
            router.librarySelection = .favorites
            router.libraryDetail = first
            await shoot("library", "14-detail", settle: 2.5, sheet: true)
            router.libraryDetail = nil
        }
        NSApp.appearance = NSAppearance(named: .aqua)
        for tab in SettingsTab.allCases {
            coordinator.showSettings(tab: tab)
            await shoot("settings", "20-settings-\(tab.rawValue)", settle: 1)
        }
        coordinator.closeAllWindows()

        for (kind, name, look) in [
            (MediaKind.photo, "30-popover-photos", NSAppearance.Name.aqua), (.video, "31-popover-live", .darkAqua),
        ] {
            NSApp.appearance = NSAppearance(named: look)
            router.popoverKind = kind
            // macOS dismisses the popover when another app takes over, so ask
            // for the front first, as a real click would.
            NSApp.activate(ignoringOtherApps: true)
            await pause(0.6)
            delegate?.togglePopover(nil)
            await pause(Tour.isLive ? 12 : 2)
            check("popover is open", delegate?.isPopoverShown == true)
            await capture(delegate?.popoverWindow, name)
            coordinator.router.closePopover()
            await pause(0.1)
            // A click that dismissed the popover must not open it again.
            delegate?.togglePopover(nil)
            await pause(0.6)
            check("popover closes and stays closed", delegate?.isPopoverShown == false)
        }

        await desktop()
        report("\(failures) failed")
        exit(failures == 0 ? 0 : 1)
    }

    private func collections() -> [(LibraryCollection, String)] {
        var list: [(LibraryCollection, String)] = [
            (.originals, "07-originals"), (.search("car"), "08-search"), (.history, "09-history"), (.myVideos, "10-my-videos"),
        ]
        if Tour.isLive { list += [(.aerials, "11-aerials"), (.redditPicks, "12-reddit"), (.today, "13-bing")] }
        return list
    }

    /// Sets real wallpapers and checks the desktop through public API.
    private func desktop() async {
        NSWorkspace.shared.runningApplications.filter { $0 != .current }.forEach { $0.hide() }
        let live = model.originals.wallpapers.filter { $0.kind == .video }
        for (index, wallpaper) in live.prefix(3).enumerated() {
            let applied = await model.apply(wallpaper)
            check("apply live \(wallpaper.title)", applied && model.lastError == nil)
            await pause(3)
            check("  is playing", model.isLivePlaying && model.video.playbackAdvances)
            await captureScreen("40-desktop-live-\(index)a")
            await pause(1)
            await captureScreen("40-desktop-live-\(index)b")
        }
        check("the still under the video is set", desktopFile()?.hasSuffix(".poster.jpg") == true)
        model.toggleLivePause()
        await pause(0.5)
        check("pause works", !model.isLivePlaying)
        model.toggleLivePause()

        if let photo = model.originals.wallpapers.first(where: { $0.kind == .photo }) {
            let applied = await model.apply(photo)
            await pause(2)
            check("apply photo", applied && desktopFile() == photo.mediaURL.lastPathComponent)
            check("live stops for a photo", !model.isLivePlaying && model.settings.activeLiveWallpaper == nil)
            await captureScreen("42-desktop-photo")
        }
        for kind in MediaKind.allCases {
            let picked = await model.applyRandom(kind: kind)
            check("random \(kind.rawValue): \(picked.map { "\($0.title) from \($0.source.displayName)" } ?? model.lastError ?? "nothing")", picked != nil)
        }
        let favorite = await model.applyRandomFavorite(kind: .video)
        check("favorite", favorite != nil)
        model.stopLiveWallpaper()
        await pause(1)
        check("stop works", !model.isLivePlaying)
    }

    private func desktopFile() -> String? {
        NSScreen.main.flatMap { NSWorkspace.shared.desktopImageURL(for: $0) }?.lastPathComponent
    }

    // MARK: - Pictures

    private func shoot(_ windowName: String, _ name: String, settle: Double, sheet: Bool = false) async {
        // Active windows have colored buttons and full-strength text.
        NSApp.activate(ignoringOtherApps: true)
        let window = coordinator.window(for: windowName)
        window?.makeKeyAndOrderFront(nil)
        await pause(settle)
        await capture(sheet ? window?.attachedSheet ?? window : window, name)
    }

    private func capture(_ window: NSWindow?, _ name: String) async {
        guard let window else { return check("\(name): window exists", false) }
        await screencapture(["-x", "-o", "-l", String(window.windowNumber)], name)
    }

    private func captureScreen(_ name: String) async {
        await screencapture(["-x"], name)
    }

    private func screencapture(_ arguments: [String], _ name: String) async {
        let file = output.appendingPathComponent("\(name).png")
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
        process.arguments = arguments + [file.path]
        await withCheckedContinuation { continuation in
            process.terminationHandler = { _ in continuation.resume() }
            do { try process.run() } catch { process.terminationHandler = nil; continuation.resume() }
        }
        check("picture \(name)", FileManager.default.fileExists(atPath: file.path))
    }

    private func pause(_ seconds: Double) async {
        try? await Task.sleep(for: .seconds(seconds))
    }

    private func check(_ what: String, _ passed: Bool) {
        if !passed { failures += 1 }
        report("\(passed ? "✔" : "✘") \(what)")
    }

    private func report(_ line: String) {
        FileHandle.standardError.write(Data("TOUR \(line)\n".utf8))
    }
}
#endif
