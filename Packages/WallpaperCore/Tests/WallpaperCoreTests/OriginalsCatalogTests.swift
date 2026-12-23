import Foundation
import Testing
@testable import WallpaperCore

@Suite struct OriginalsCatalogTests {
    let catalog = OriginalsCatalog(directory: URL(fileURLWithPath: "/App/Originals"), fileExists: { _ in true })

    func load(_ scopes: [SourceQuery.Scope], kind: MediaKind = .video, page: Int = 1, extras: [Wallpaper] = []) async -> FeedPage {
        let service = FeedService(sources: [], client: MockHTTPClient(), bundled: catalog.wallpapers)
        return await service.load(FeedRequest(scopes: scopes, kind: kind, sort: .top, page: page, extras: extras))
    }

    @Test func everyRequestedInterestHasALiveOriginal() {
        // The interests the app was asked to cover first.
        for id in ["football", "cars", "surfing", "motorbikes", "superheroes", "onePiece"] {
            #expect(catalog.wallpapers.contains { $0.kind == .video && $0.interestIDs.contains(id) }, "\(id)")
        }
    }

    @Test func interestsAreRealPresets() {
        for entry in OriginalsCatalog.entries {
            for id in entry.interestIDs { #expect(InterestCatalog.preset(id: id) != nil, "\(id)") }
        }
    }

    @Test func missingFilesAreSkipped() {
        let partial = OriginalsCatalog(directory: URL(fileURLWithPath: "/x")) { $0.lastPathComponent == "drift.mp4" }
        #expect(partial.wallpapers.map(\.id) == ["originals:video-drift"])
        #expect(OriginalsCatalog(directory: nil).wallpapers.isEmpty)
    }

    @Test func liveFeedWorksWithNoSourcesAndNoNetwork() async {
        let cars = InterestCatalog.preset(id: "cars")!
        let page = await load([.interest(cars)])
        #expect(Set(page.items.map(\.title)) == ["Night Drive", "Sunset Run"])
        #expect(page.errors.isEmpty)
        #expect(page.isExhausted)
        #expect(await load([.interest(cars)], page: 2).items.isEmpty)
    }

    @Test func searchFindsByTopicAndTitle() async {
        #expect(await load([.search("car")]).items.count == 2)
        #expect(await load([.search("the swell")]).items.map(\.title) == ["The Swell"])
        #expect(await load([.search("zebra")]).items.isEmpty)
    }

    @Test func customInterestMatchesByName() async {
        let custom = Interest.custom(named: "Surfing")!
        #expect(await load([.interest(custom)]).items.map(\.title) == ["The Swell"])
    }

    @Test func extrasJoinTheFirstPageOnly() async {
        var mine = wallpaper("mine", source: .local)
        mine.kind = .video
        let surfing = InterestCatalog.preset(id: "surfing")!
        #expect(await load([.interest(surfing)], extras: [mine]).items.contains { $0.id == "mine" })
        #expect(await load([.interest(surfing)], kind: .photo, extras: [mine]).items.allSatisfy { $0.id != "mine" })
        #expect(await load([.interest(surfing)], page: 2, extras: [mine]).items.isEmpty)
    }

    @Test func savedOriginalsFollowTheAppWhenItMoves() {
        var state = LibraryState()
        let old = OriginalsCatalog(directory: URL(fileURLWithPath: "/Old/Originals"), fileExists: { _ in true })
        state.toggleFavorite(old.wallpapers[0])
        state.toggleFavorite(wallpaper("web"))
        state.refreshOriginals(catalog)
        #expect(state.favorites.map(\.mediaURL.path) == ["/web.jpg", "/App/Originals/night-drive.mp4"])
    }
}
