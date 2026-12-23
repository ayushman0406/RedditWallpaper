import AppKit
import AVFoundation
import CoreMedia
import Foundation
import QuartzCore
import WallpaperCore

/// Plays a looping, muted video behind the desktop icons on every screen.
/// One player feeds every screen, so the video is decoded once. Playback
/// follows `PlaybackPolicy`: it pauses when screens sleep or lock, when the
/// user switches away, on battery and when the desktop is covered (both
/// optional), so a live wallpaper costs nothing when nobody can see it.
final class VideoWallpaperController {
    private(set) var current: Wallpaper?
    private(set) var currentFile: URL?
    private(set) var isPlaying = false
    var preferences = PlaybackPreferences() {
        didSet { updatePlayback() }
    }
    var onStateChange: (() -> Void)?

    private let applier: WallpaperApplier
    private let power = PowerSourceMonitor()
    private var player: AVQueuePlayer?
    private var looper: AVPlayerLooper?
    private var windows: [VideoWallpaperWindow] = []
    /// The previous wallpaper's windows, kept until the new ones have faded in.
    private var outgoing: [VideoWallpaperWindow] = []
    private var outgoingPlayer: AVQueuePlayer?
    private var outgoingLooper: AVPlayerLooper?
    private var conditions = PlaybackConditions()
    private var observers: [(NotificationCenter, NSObjectProtocol)] = []

    init(applier: WallpaperApplier) {
        self.applier = applier
        conditions.onBattery = power.onBattery
        conditions.lowPowerMode = ProcessInfo.processInfo.isLowPowerModeEnabled
        power.onChange = { [weak self] onBattery in
            self?.conditions.onBattery = onBattery
            self?.updatePlayback()
        }
        power.start()
        installObservers()
    }

    func play(fileURL: URL, wallpaper: Wallpaper) {
        // The old video stays on screen underneath while the new one fades in.
        dropOutgoing()
        outgoing = windows
        outgoingPlayer = player
        outgoingLooper = looper
        windows = []
        let queuePlayer = AVQueuePlayer()
        queuePlayer.isMuted = true
        queuePlayer.preventsDisplaySleepDuringVideoPlayback = false
        looper = AVPlayerLooper(player: queuePlayer, templateItem: AVPlayerItem(url: fileURL))
        player = queuePlayer
        current = wallpaper
        currentFile = fileURL
        conditions.userPaused = false
        rebuildWindows()
        Task { await self.setPosterStill(for: fileURL) }
    }

    func stop() {
        dropOutgoing()
        for window in windows { window.fadeOut() }
        windows = []
        tearDownPlayer()
        current = nil
        currentFile = nil
        updatePlayback()
    }

    func setUserPaused(_ paused: Bool) {
        conditions.userPaused = paused
        updatePlayback()
    }

    var isUserPaused: Bool { conditions.userPaused }

    /// Whether the video is really moving, not just asked to play.
    var playbackAdvances: Bool {
        guard let player, player.timeControlStatus == .playing else { return false }
        return player.currentTime().seconds > 0
    }

    // MARK: - Windows

    private func rebuildWindows() {
        closeWindows()
        guard let player else {
            updatePlayback()
            return
        }
        for screen in NSScreen.screens {
            let window = VideoWallpaperWindow(screen: screen, player: player)
            window.orderFrontRegardless()
            window.fadeInWhenReady { [weak self] in self?.dropOutgoing() }
            windows.append(window)
        }
        updateVisibility()
    }

    private func closeWindows() {
        for window in windows { window.orderOut(nil) }
        windows.removeAll()
    }

    private func dropOutgoing() {
        for window in outgoing { window.orderOut(nil) }
        outgoing = []
        outgoingPlayer?.pause()
        outgoingLooper?.disableLooping()
        outgoingPlayer = nil
        outgoingLooper = nil
    }

    private func updateVisibility() {
        conditions.desktopVisible = windows.isEmpty || windows.contains { $0.occlusionState.contains(.visible) }
        updatePlayback()
    }

    // MARK: - Playback

    private func tearDownPlayer() {
        player?.pause()
        looper?.disableLooping()
        looper = nil
        player = nil
    }

    private func updatePlayback() {
        let shouldPlay = player != nil && PlaybackPolicy.shouldPlay(conditions, preferences)
        if shouldPlay {
            player?.play()
        } else {
            player?.pause()
        }
        isPlaying = shouldPlay
        onStateChange?()
    }

    private func installObservers() {
        let workspace = NSWorkspace.shared.notificationCenter
        observe(workspace, NSWorkspace.screensDidSleepNotification) { $0.conditions.screensAsleep = true }
        observe(workspace, NSWorkspace.screensDidWakeNotification) { $0.conditions.screensAsleep = false }
        observe(workspace, NSWorkspace.sessionDidResignActiveNotification) { $0.conditions.sessionActive = false }
        observe(workspace, NSWorkspace.sessionDidBecomeActiveNotification) { $0.conditions.sessionActive = true }
        let distributed = DistributedNotificationCenter.default()
        observe(distributed, Notification.Name("com.apple.screenIsLocked")) { $0.conditions.screenLocked = true }
        observe(distributed, Notification.Name("com.apple.screenIsUnlocked")) { $0.conditions.screenLocked = false }
        observe(NotificationCenter.default, NSApplication.didChangeScreenParametersNotification) { controller in
            guard let file = controller.currentFile, controller.player != nil else { return }
            controller.dropOutgoing()
            controller.rebuildWindows()
            // A display that was just plugged in needs the matching still too.
            Task { await controller.setPosterStill(for: file) }
        }
        observe(NotificationCenter.default, Notification.Name.NSProcessInfoPowerStateDidChange) {
            $0.conditions.lowPowerMode = ProcessInfo.processInfo.isLowPowerModeEnabled
        }
        observe(NotificationCenter.default, NSWindow.didChangeOcclusionStateNotification) { $0.updateVisibility() }
    }

    private func observe(
        _ center: NotificationCenter, _ name: Notification.Name,
        _ handler: @escaping (VideoWallpaperController) -> Void
    ) {
        let token = center.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self else { return }
                handler(self)
                self.updatePlayback()
            }
        }
        observers.append((center, token))
    }

    // MARK: - Poster still

    /// Where a video's still lives: next to downloads and imports, and in the
    /// cache for videos inside the app, which can't be written to.
    static func posterURL(for fileURL: URL) -> URL {
        let name = fileURL.deletingPathExtension().lastPathComponent + ".poster.jpg"
        let isBundled = fileURL.path.hasPrefix(Bundle.main.bundlePath)
        let folder = isBundled
            ? AppFolders.root.appendingPathComponent("Cache/Posters", isDirectory: true)
            : fileURL.deletingLastPathComponent()
        return folder.appendingPathComponent(name)
    }

    /// Uses a frame of the video as the desktop picture, so the lock screen,
    /// Mission Control and the moment before the video starts all match it.
    private func setPosterStill(for fileURL: URL) async {
        let posterURL = Self.posterURL(for: fileURL)
        do {
            try FileManager.default.createDirectory(
                at: posterURL.deletingLastPathComponent(), withIntermediateDirectories: true)
            if !FileManager.default.fileExists(atPath: posterURL.path) {
                try await VideoFrames.writeFrame(of: fileURL, to: posterURL)
            }
            guard currentFile == fileURL else { return }
            try applier.setStill(fileURL: posterURL)
        } catch {
            // The video still plays; only the matching still is missing.
        }
    }
}

/// A borderless, click-through window just above the system wallpaper and
/// below the desktop icons, on every Space.
final class VideoWallpaperWindow: NSWindow {
    private let playerLayer: AVPlayerLayer
    private var readiness: NSKeyValueObservation?

    init(screen: NSScreen, player: AVPlayer) {
        playerLayer = AVPlayerLayer(player: player)
        super.init(contentRect: screen.frame, styleMask: [.borderless], backing: .buffered, defer: false)
        setFrame(screen.frame, display: false)
        level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopWindow)) + 1)
        collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle]
        ignoresMouseEvents = true
        hasShadow = false
        isReleasedWhenClosed = false
        animationBehavior = .none

        let view = NSView(frame: NSRect(origin: .zero, size: screen.frame.size))
        view.wantsLayer = true
        playerLayer.videoGravity = .resizeAspectFill
        playerLayer.frame = view.bounds
        playerLayer.autoresizingMask = [.layerWidthSizable, .layerHeightSizable]
        view.layer?.addSublayer(playerLayer)
        contentView = view
        // Clear until the first frame is up, so the desktop never flashes black.
        backgroundColor = .clear
        isOpaque = false
        view.layer?.opacity = 0
    }

    /// Fades the video in once its first frame is ready, then calls `completion`.
    func fadeInWhenReady(_ completion: @escaping () -> Void) {
        var done = false
        let show = { [weak self] in
            guard let self, !done else { return }
            done = true
            self.readiness = nil
            CATransaction.begin()
            CATransaction.setAnimationDuration(0.7)
            CATransaction.setCompletionBlock { [weak self] in
                self?.isOpaque = true
                completion()
            }
            self.contentView?.layer?.opacity = 1
            let fade = CABasicAnimation(keyPath: "opacity")
            fade.fromValue = 0
            fade.toValue = 1
            self.contentView?.layer?.add(fade, forKey: "fade")
            CATransaction.commit()
        }
        readiness = playerLayer.observe(\.isReadyForDisplay, options: [.initial, .new]) { layer, _ in
            guard layer.isReadyForDisplay else { return }
            DispatchQueue.main.async { show() }
        }
        // Never leave a window invisible because one notification went missing.
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { show() }
    }

    func fadeOut() {
        NSAnimationContext.runAnimationGroup { context in
            context.duration = 0.4
            animator().alphaValue = 0
        } completionHandler: {
            MainActor.assumeIsolated { self.orderOut(nil) }
        }
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) is not supported")
    }

    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}
