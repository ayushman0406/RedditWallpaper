import AppKit
import Foundation
import SwiftUI
import WallpaperCore

final class AppDelegate: NSObject, NSApplicationDelegate, NSPopoverDelegate {
    let model = AppModel()
    private(set) lazy var coordinator = WindowCoordinator(model: model)
    private var statusItem: NSStatusItem?
    private let popover = NSPopover()
    private var popoverClosedAt = Date.distantPast

    func applicationDidFinishLaunching(_ notification: Notification) {
        // Read before anything else: the launch event is only current now.
        let launchedAtLogin = LaunchAtLogin.wasLaunchedAtLogin
        NSApp.setActivationPolicy(.accessory)
        model.start()
        setUpStatusItem()
        #if DEBUG
        if let directory = Tour.directory {
            Task { await TourRunner(model: model, coordinator: coordinator, delegate: self, output: directory).run() }
            return
        }
        #endif

        if !model.settings.hasCompletedOnboarding {
            coordinator.showOnboarding()
        } else if model.settings.showLibraryOnLaunch, !launchedAtLogin {
            coordinator.showLibrary()
        }
    }

    /// Opening the app again (Finder, Spotlight, Launchpad) shows the Library.
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if model.settings.hasCompletedOnboarding {
            coordinator.showLibrary()
        } else {
            coordinator.showOnboarding()
        }
        return true
    }

    private func setUpStatusItem() {
        popover.behavior = .transient
        popover.delegate = self
        popover.contentSize = NSSize(width: 360, height: 600)
        popover.contentViewController = NSHostingController(
            rootView: MenuBarView().environment(model).environment(coordinator.router))

        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let button = item.button {
            button.image = NSImage(systemSymbolName: "photo.on.rectangle.angled", accessibilityDescription: "Wallpapers")
            button.action = #selector(togglePopover(_:))
            button.target = self
            button.sendAction(on: [.leftMouseUp, .rightMouseUp])
            button.toolTip = "Wallpapers (right-click for quick actions)"
        }
        statusItem = item
        coordinator.router.closePopover = { [weak self] in
            self?.popover.close()
        }
    }

    // MARK: - Right-click menu

    private func showQuickMenu(from button: NSStatusBarButton) {
        popover.close()
        let menu = NSMenu()
        func add(_ title: String, _ symbol: String, _ action: Selector, enabled: Bool = true) {
            let item = NSMenuItem(title: title, action: enabled ? action : nil, keyEquivalent: "")
            item.target = self
            item.image = NSImage(systemSymbolName: symbol, accessibilityDescription: nil)
            menu.addItem(item)
        }
        let idle = model.busyID == nil
        add("Next Photo", "photo", #selector(nextPhoto), enabled: idle)
        add("Next Live Wallpaper", "play.rectangle", #selector(nextLive), enabled: idle)
        if model.settings.activeLiveWallpaper != nil {
            add(model.video.isUserPaused ? "Play Live Wallpaper" : "Pause Live Wallpaper",
                model.video.isUserPaused ? "play.fill" : "pause.fill", #selector(togglePause))
        }
        if let active = model.activeWallpaper {
            add(model.isFavorite(active) ? "Remove from Favorites" : "Add to Favorites",
                model.isFavorite(active) ? "heart.slash" : "heart", #selector(toggleFavorite))
        }
        menu.addItem(.separator())
        add("Wallpaper Library", "square.grid.2x2", #selector(openLibrary))
        add("Settings…", "gearshape", #selector(openSettings))
        menu.addItem(.separator())
        add("Quit Wallpapers for Mac", "power", #selector(quit))
        menu.popUp(positioning: nil, at: NSPoint(x: 0, y: button.bounds.maxY + 6), in: button)
    }

    @objc private func nextPhoto() { Task { await model.applyRandom(kind: .photo) } }
    @objc private func nextLive() { Task { await model.applyRandom(kind: .video) } }
    @objc private func togglePause() { model.toggleLivePause() }
    @objc private func toggleFavorite() { if let active = model.activeWallpaper { model.toggleFavorite(active) } }
    @objc private func openLibrary() { coordinator.showLibrary() }
    @objc private func openSettings() { coordinator.showSettings() }
    @objc private func quit() { NSApp.terminate(nil) }

    var isPopoverShown: Bool { popover.isShown }
    var popoverWindow: NSWindow? { popover.contentViewController?.view.window }

    @objc func togglePopover(_ sender: Any?) {
        guard let button = statusItem?.button else { return }
        if NSApp.currentEvent?.type == .rightMouseUp || NSApp.currentEvent?.modifierFlags.contains(.control) == true {
            showQuickMenu(from: button)
            return
        }
        if popover.isShown {
            popover.close()
        } else if Date().timeIntervalSince(popoverClosedAt) > 0.35 {
            showPopover(from: button)
        }
        // Otherwise this same click just dismissed it: pressing the icon counts
        // as clicking outside, so opening here would bring it straight back.
    }

    func showPopover(from button: NSView) {
        popover.show(relativeTo: button.bounds, of: button, preferredEdge: .minY)
        popover.contentViewController?.view.window?.makeKey()
    }

    func popoverDidClose(_ notification: Notification) {
        popoverClosedAt = Date()
    }
}
