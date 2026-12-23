import AppKit
import SwiftUI
import WallpaperCore

/// First launch: welcome → interests → photos/live (+ optional Pexels key).
struct OnboardingView: View {
    @Environment(AppModel.self) var model
    @Environment(AppRouter.self) var router
    @State var step: Step = .welcome
    @State var wantsPhotos = true
    @State var wantsLive = true
    @State var pexelsKey = ""

    enum Step: String { case welcome, interests, types, first }

    var body: some View {
        Group {
            switch step {
            case .welcome: welcome
            case .interests: interests
            case .types: types
            case .first: first
            }
        }
        .frame(width: 760, height: 640)
        .onAppear { if let requested = router.onboardingStep.flatMap(Step.init(rawValue:)) { step = requested } }
        .onChange(of: router.onboardingStep) { _, requested in
            if let requested = requested.flatMap(Step.init(rawValue:)) { step = requested }
        }
    }

    // MARK: - Welcome

    private var welcome: some View {
        ZStack(alignment: .bottomLeading) {
            Group {
                if let hero = model.originals.wallpapers.first {
                    ThumbnailView(url: hero.thumbnailURL, maxPixel: 1600)
                        .overlay { LoopingVideoView(url: hero.mediaURL) }
                } else {
                    LinearGradient(colors: [.indigo, .cyan], startPoint: .topLeading, endPoint: .bottomTrailing)
                }
            }
            .frame(width: 760, height: 640)
            .clipped()
            LinearGradient(colors: [.clear, .black.opacity(0.75)], startPoint: .center, endPoint: .bottom)
            VStack(alignment: .leading, spacing: 14) {
                Text("Wallpapers for what you love")
                    .font(.system(size: 40, weight: .bold, design: .rounded))
                    .foregroundStyle(.white)
                Text("Pick your interests and get photos and live wallpapers for them, one click away in your menu bar.")
                    .font(.title3)
                    .foregroundStyle(.white.opacity(0.9))
                    .frame(maxWidth: 520, alignment: .leading)
                Button("Get Started") {
                    withAnimation(.easeInOut(duration: 0.2)) { step = .interests }
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
                .keyboardShortcut(.defaultAction)
                .padding(.top, 6)
            }
            .padding(40)
        }
    }

    // MARK: - Interests

    private var interests: some View {
        VStack(alignment: .leading, spacing: 18) {
            VStack(alignment: .leading, spacing: 6) {
                Text("What are you into?")
                    .font(.system(size: 28, weight: .bold, design: .rounded))
                Text("Pick as many as you like. You can change them anytime in Settings or the Library.")
                    .foregroundStyle(.secondary)
            }
            ScrollView {
                InterestPicker().padding(.vertical, 2)
            }
            HStack {
                Button("Back") { step = .welcome }
                Spacer()
                let count = model.settings.selectedInterestIDs.count
                Text(count == 0 ? "Pick at least one" : "\(count) selected")
                    .foregroundStyle(.secondary)
                Button("Continue") { step = .types }
                    .buttonStyle(.borderedProminent)
                    .keyboardShortcut(.defaultAction)
                    .disabled(count == 0)
            }
        }
        .padding(32)
    }

    // MARK: - Photos / Live

    private var types: some View {
        VStack(alignment: .leading, spacing: 18) {
            VStack(alignment: .leading, spacing: 6) {
                Text("What should we show?")
                    .font(.system(size: 28, weight: .bold, design: .rounded))
                Text("Photos work right away. Live wallpapers are looping videos that play behind your desktop icons.")
                    .foregroundStyle(.secondary)
            }
            HStack(spacing: 14) {
                TypeCard(
                    symbol: "photo.on.rectangle.angled", title: "Photos",
                    detail: "From Wallhaven, Reddit and Bing. No setup.", isOn: $wantsPhotos)
                TypeCard(
                    symbol: "play.rectangle.on.rectangle", title: "Live wallpapers",
                    detail: "Ready to use: originals and Apple's 4K aerials.", isOn: $wantsLive)
            }
            if wantsLive {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Want thousands more? Add a Pexels key (optional)").font(.headline)
                    Text("Free and instant: sign in at Pexels, open the API page and copy your key. You can also add it later in Settings → Sources.")
                        .font(.callout)
                        .foregroundStyle(.secondary)
                    HStack {
                        TextField("Paste your key", text: $pexelsKey)
                            .textFieldStyle(.roundedBorder)
                        Link("Get a free key", destination: URL(string: "https://www.pexels.com/api/")!)
                    }
                }
                .padding(16)
                .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color.primary.opacity(0.04)))
            }
            Spacer()
            HStack {
                Button("Back") { step = .interests }
                Spacer()
                Button("Continue") { saveTypes(); step = .first }
                    .buttonStyle(.borderedProminent)
                    .keyboardShortcut(.defaultAction)
                    .disabled(!wantsPhotos && !wantsLive)
            }
        }
        .padding(32)
    }

    // MARK: - First wallpaper

    /// Originals for the chosen interests first, so the desktop changes in one click.
    private var starters: [Wallpaper] {
        let all = model.originals.wallpapers.filter { $0.kind == (wantsLive ? .video : .photo) }
        let picked = Set(model.settings.selectedInterestIDs)
        let matching = all.filter { !picked.isDisjoint(with: $0.interestIDs) }
        return Array((matching + all.filter { !matching.contains($0) }).prefix(6))
    }

    private var first: some View {
        VStack(alignment: .leading, spacing: 18) {
            VStack(alignment: .leading, spacing: 6) {
                Text("Pick your first wallpaper")
                    .font(.system(size: 28, weight: .bold, design: .rounded))
                Text(wantsLive ? "Click one and it starts moving on your desktop." : "Click one to put it on your desktop.")
                    .foregroundStyle(.secondary)
            }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: 3), spacing: 12) {
                ForEach(starters) { StarterCard(wallpaper: $0) }
            }
            if let message = model.lastError {
                NoticeBanner(message: message, dismiss: { model.lastError = nil })
            }
            Spacer(minLength: 0)
            HStack {
                Button("Back") { step = .types }
                Spacer()
                Button(model.activeWallpaper == nil ? "Skip and Browse" : "Browse More") { router.finishOnboarding() }
                    .buttonStyle(.borderedProminent)
                    .keyboardShortcut(.defaultAction)
            }
        }
        .padding(32)
    }

    private func saveTypes() {
        model.settings.kindPreference = switch (wantsPhotos, wantsLive) {
        case (true, true): .both
        case (false, true): .live
        default: .photos
        }
        if !pexelsKey.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            model.setPexelsKey(pexelsKey)
        }
    }
}

private struct StarterCard: View {
    @Environment(AppModel.self) var model
    let wallpaper: Wallpaper
    @State var isHovering = false

    var body: some View {
        let isActive = model.isActive(wallpaper)
        Button {
            Task { await model.apply(wallpaper) }
        } label: {
            Color.clear
                .aspectRatio(16.0 / 10.0, contentMode: .fit)
                .overlay { WallpaperArtwork(wallpaper: wallpaper, isHovering: isHovering) }
                .overlay(alignment: .bottomLeading) {
                    Label(wallpaper.title, systemImage: isActive ? "checkmark.circle.fill" : "play.fill")
                        .labelStyle(.titleAndIcon)
                        .font(.callout.weight(.semibold))
                        .foregroundStyle(.white)
                        .padding(10)
                        .shadow(color: .black.opacity(0.6), radius: 4, y: 1)
                }
                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .strokeBorder(isActive ? Color.accentColor : Color.clear, lineWidth: 3)
                }
                .contentShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
        .buttonStyle(.plain)
        .disabled(model.busyID != nil)
        .onHover { isHovering = $0 }
        .accessibilityAddTraits(isActive ? .isSelected : [])
    }
}

private struct TypeCard: View {
    let symbol: String
    let title: String
    let detail: String
    @Binding var isOn: Bool

    var body: some View {
        Button {
            isOn.toggle()
        } label: {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Image(systemName: symbol)
                        .font(.system(size: 26, weight: .regular))
                        .foregroundStyle(isOn ? Color.accentColor : Color.secondary)
                    Spacer()
                    Image(systemName: isOn ? "checkmark.circle.fill" : "circle")
                        .font(.title3)
                        .foregroundStyle(isOn ? Color.accentColor : Color.secondary)
                }
                Text(title).font(.headline)
                Text(detail).font(.callout).foregroundStyle(.secondary)
            }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .fill(isOn ? Color.accentColor.opacity(0.1) : Color.primary.opacity(0.04)))
            .overlay(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .strokeBorder(isOn ? Color.accentColor.opacity(0.6) : Color.clear, lineWidth: 1))
            .contentShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isOn ? .isSelected : [])
    }
}
