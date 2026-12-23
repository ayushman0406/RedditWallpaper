import AppKit
import AVFoundation
import SwiftUI
import WallpaperCore

/// A muted, looping, control-free video that fills its frame.
struct LoopingVideoView: NSViewRepresentable {
    let url: URL

    func makeNSView(context: Context) -> LoopingPlayerView {
        let view = LoopingPlayerView()
        view.play(url)
        return view
    }

    func updateNSView(_ view: LoopingPlayerView, context: Context) {
        view.play(url)
    }

    static func dismantleNSView(_ view: LoopingPlayerView, coordinator: ()) {
        view.stop()
    }
}

final class LoopingPlayerView: NSView {
    private let player = AVQueuePlayer()
    private let playerLayer = AVPlayerLayer()
    private var looper: AVPlayerLooper?
    private var url: URL?

    override init(frame: NSRect) {
        super.init(frame: frame)
        wantsLayer = true
        player.isMuted = true
        player.preventsDisplaySleepDuringVideoPlayback = false
        playerLayer.player = player
        playerLayer.videoGravity = .resizeAspectFill
        layer?.addSublayer(playerLayer)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) is not supported") }

    override func layout() {
        super.layout()
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        playerLayer.frame = bounds
        CATransaction.commit()
    }

    // Clicks belong to the SwiftUI card underneath.
    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    func play(_ url: URL) {
        guard url != self.url else { return }
        self.url = url
        looper?.disableLooping()
        player.removeAllItems()
        looper = AVPlayerLooper(player: player, templateItem: AVPlayerItem(url: url))
        player.play()
    }

    func stop() {
        player.pause()
        looper?.disableLooping()
        looper = nil
        player.removeAllItems()
        url = nil
    }
}

/// A card's picture. Live wallpapers start moving when the pointer rests on them.
struct WallpaperArtwork: View {
    let wallpaper: Wallpaper
    let isHovering: Bool
    @State var isPlaying = false

    var body: some View {
        ThumbnailView(url: wallpaper.thumbnailURL)
            .overlay {
                if isPlaying {
                    LoopingVideoView(url: wallpaper.previewURL ?? wallpaper.mediaURL).transition(.opacity)
                }
            }
            .task(id: isHovering) {
                guard wallpaper.kind == .video, isHovering else {
                    isPlaying = false
                    return
                }
                // Moving across the grid shouldn't start every video on the way.
                try? await Task.sleep(for: .milliseconds(280))
                guard !Task.isCancelled else { return }
                withAnimation(.easeIn(duration: 0.25)) { isPlaying = true }
            }
    }
}
