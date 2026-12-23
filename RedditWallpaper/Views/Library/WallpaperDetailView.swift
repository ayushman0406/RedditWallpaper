import AppKit
import SwiftUI
import WallpaperCore

/// A large preview with credits and every action for one wallpaper.
struct WallpaperDetailView: View {
    @Environment(AppModel.self) var model
    @Environment(\.dismiss) var dismiss
    let wallpaper: Wallpaper
    @State var fullPhoto: URL?
    var onHide: (Wallpaper) -> Void = { _ in }

    var body: some View {
        VStack(spacing: 0) {
            preview
                .frame(maxWidth: .infinity)
                .frame(height: 430)
                .clipped()
                .overlay(alignment: .topTrailing) {
                    Button {
                        dismiss()
                    } label: {
                        Image(systemName: "xmark")
                            .font(.system(size: 12, weight: .bold))
                            .frame(width: 28, height: 28)
                            .background(.regularMaterial, in: Circle())
                    }
                    .buttonStyle(.plain)
                    .keyboardShortcut(.cancelAction)
                    .accessibilityLabel("Close")
                    .padding(12)
                }

            HStack(alignment: .top, spacing: 24) {
                VStack(alignment: .leading, spacing: 8) {
                    Text(wallpaper.title)
                        .font(.title2.weight(.semibold))
                        .lineLimit(2)
                    credit
                    facts
                    if !interests.isEmpty {
                        HStack(spacing: 6) {
                            ForEach(interests) { interest in
                                Label(interest.name, systemImage: SymbolImage.resolve(interest.symbol, fallback: "star.fill"))
                                    .font(.caption.weight(.medium))
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 3)
                                    .foregroundStyle(interest.tint)
                                    .background(interest.tint.opacity(0.12), in: Capsule())
                            }
                        }
                    }
                }
                Spacer(minLength: 12)
                VStack(alignment: .trailing, spacing: 10) {
                    SetWallpaperButton(wallpaper: wallpaper, large: true)
                    Text(wallpaper.kind == .photo
                         ? "Shows on your desktop and lock screen."
                         : "Plays behind your desktop icons on every screen.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    HStack(spacing: 8) {
                        Button {
                            model.toggleFavorite(wallpaper)
                        } label: {
                            Label(
                                model.isFavorite(wallpaper) ? "Favorited" : "Favorite",
                                systemImage: model.isFavorite(wallpaper) ? "heart.fill" : "heart")
                        }
                        if let page = wallpaper.pageURL {
                            Button {
                                NSWorkspace.shared.open(page)
                            } label: {
                                Label("Source", systemImage: "safari")
                            }
                        }
                        if wallpaper.source != .local, wallpaper.source != .originals {
                            Button {
                                model.hide(wallpaper)
                                onHide(wallpaper)
                                dismiss()
                            } label: {
                                Label("Hide", systemImage: "eye.slash")
                            }
                            .help("Never show this wallpaper again")
                        }
                    }
                    .controlSize(.small)
                    if wallpaper.kind == .video {
                        LockScreenVideoButton(wallpaper: wallpaper)
                    }
                }
            }
            .padding(20)

            if let message = model.lastError {
                NoticeBanner(message: message, dismiss: { model.lastError = nil })
                    .padding([.horizontal, .bottom], 20)
            }
        }
        .frame(width: 780)
    }

    private var interests: [Interest] {
        model.settings.selectedInterests.filter { wallpaper.interestIDs.contains($0.id) }
    }

    @ViewBuilder private var preview: some View {
        if wallpaper.kind == .video {
            ThumbnailView(url: wallpaper.thumbnailURL, maxPixel: 1600)
                .overlay { LoopingVideoView(url: wallpaper.previewURL ?? wallpaper.mediaURL) }
        } else {
            ThumbnailView(url: fullPhoto ?? wallpaper.thumbnailURL, placeholder: wallpaper.thumbnailURL, maxPixel: 1600)
                // The same file is used when you set it, so nothing downloads twice.
                .task { fullPhoto = await model.previewFile(for: wallpaper) }
        }
    }

    @ViewBuilder private var credit: some View {
        let author = wallpaper.author.map { "by \($0) " } ?? ""
        if let page = wallpaper.pageURL {
            Link("\(author)on \(wallpaper.source.displayName)", destination: page)
                .font(.callout)
        } else {
            Text(wallpaper.source == .originals ? "Drawn for this app" : "\(author)from \(wallpaper.source.displayName)")
                .font(.callout)
                .foregroundStyle(.secondary)
        }
    }

    private var facts: some View {
        HStack(spacing: 12) {
            if let label = wallpaper.resolutionLabel {
                Label(label, systemImage: "aspectratio")
            }
            if let badge = wallpaper.qualityBadge {
                Text(badge)
            }
            if let duration = wallpaper.duration, duration > 0 {
                Label("\(Int(duration.rounded())) s loop", systemImage: "repeat")
            }
            if let score = wallpaper.score, score > 0 {
                Label("\(score)", systemImage: wallpaper.source == .reddit ? "arrow.up" : "heart")
            }
        }
        .font(.callout)
        .foregroundStyle(.secondary)
    }
}
