import SwiftUI

/// A remote (or local) image that fills its frame, with quiet loading and
/// failure states. Callers set the frame and clip it.
struct ThumbnailView: View {
    let url: URL
    /// Shown while `url` loads, such as the small thumbnail under a big preview.
    var placeholder: URL? = nil
    /// The longest side to decode, in pixels.
    var maxPixel = 960

    @State var image: NSImage?
    @State var failed = false

    var body: some View {
        ZStack {
            if let image = image ?? ImageLoader.shared.cached(url, maxPixel: maxPixel) {
                Image(nsImage: image).resizable().scaledToFill().transition(.opacity)
            } else if let placeholder {
                ThumbnailView(url: placeholder)
            } else {
                Rectangle().fill(.quaternary)
                if failed {
                    Image(systemName: "photo").font(.title2).foregroundStyle(.tertiary)
                } else {
                    ProgressView().controlSize(.small)
                }
            }
        }
        .task(id: url) {
            failed = false
            let loaded = await ImageLoader.shared.image(for: url, maxPixel: maxPixel)
            guard !Task.isCancelled else { return }
            withAnimation(.easeOut(duration: 0.2)) {
                image = loaded
                failed = loaded == nil
            }
        }
    }
}
