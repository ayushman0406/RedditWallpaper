import Foundation
import Testing
@testable import WallpaperCore

/// Builds a minimal ustar archive.
private func tar(_ files: [(String, Data)]) -> Data {
    var archive = Data()
    for (name, body) in files {
        var header = [UInt8](repeating: 0, count: 512)
        func put(_ text: String, at offset: Int) { for (i, byte) in text.utf8.enumerated() { header[offset + i] = byte } }
        put(name, at: 0)
        put(String(format: "%011o", body.count), at: 124)
        header[156] = UInt8(ascii: "0")
        put("ustar", at: 257)
        archive.append(contentsOf: header)
        archive.append(body)
        archive.append(Data(count: (512 - body.count % 512) % 512))
    }
    archive.append(Data(count: 1024))
    return archive
}

@Suite struct AppleAerialsSourceTests {
    let manifest = Data(#"""
    {"version":1,"categories":[
      {"id":"C1","localizedNameKey":"AerialCategoryLandscapes"},
      {"id":"C2","localizedNameKey":"AerialCategoryCities"},
      {"id":"C3","localizedNameKey":"AerialCategoryUnderwater"},
      {"id":"C4","localizedNameKey":"AerialCategorySpace"}],
     "assets":[
      {"id":"A","accessibilityLabel":"Dubai","categories":["C2"],
       "url-1080-SDR":"https://sylvan.apple.com/a-1080.mov","url-4K-SDR":"https://sylvan.apple.com/a-4k.mov","url-4K-HDR":"https://sylvan.apple.com/a-hdr.mov"},
      {"id":"B","accessibilityLabel":"Dubai","categories":["C2"],"url-1080-H264":"https://sylvan.apple.com/b.mov"},
      {"id":"C","accessibilityLabel":"Jellyfish","categories":["C3"],"previewImage":"https://sylvan.apple.com/c.png",
       "url-4K-SDR-240FPS":"https://sylvan.apple.com/c-240.mov"},
      {"id":"D","accessibilityLabel":"Africa and the Middle East","categories":["C4"],"url-4K-SDR":"https://sylvan.apple.com/d.mov"},
      {"id":"E","accessibilityLabel":"HDR only","url-4K-HDR":"https://sylvan.apple.com/e.mov"}]}
    """#.utf8)

    func query(_ scope: SourceQuery.Scope, kind: MediaKind = .video, page: Int = 1) -> SourceQuery {
        SourceQuery(scope: scope, kind: kind, sort: .top, page: page)
    }

    @Test func readsTheManifestOutOfATarArchive() throws {
        let archive = tar([("TVIdleScreenStrings.bundle/Info.plist", Data(repeating: 7, count: 700)), ("./entries.json", manifest)])
        let items = try AppleAerialsSource().parse(archive, for: query(.general))
        #expect(items.map(\.title) == ["Dubai", "Dubai 2", "Jellyfish", "Africa and the Middle East"])
        #expect(items[0].mediaURL.lastPathComponent == "a-4k.mov")
        #expect(items[0].previewURL?.lastPathComponent == "a-1080.mov")
        #expect(items[2].thumbnailURL.lastPathComponent == "c.png")
        #expect(items.allSatisfy { $0.kind == .video && $0.source == .apple })
    }

    @Test func truncatedArchiveThrowsInsteadOfCrashing() {
        let archive = tar([("entries.json", manifest)])
        #expect(throws: (any Error).self) { try AppleAerialsSource().parse(archive.prefix(900), for: query(.general)) }
        #expect(throws: (any Error).self) { try AppleAerialsSource().parse(Data(), for: query(.general)) }
        #expect(throws: (any Error).self) { try AppleAerialsSource().parse(Data(repeating: 0xFF, count: 2048), for: query(.general)) }
    }

    @Test func picksTheSmallFileFor1080p() throws {
        let items = try AppleAerialsSource(maxVideoWidth: 1920).parse(manifest, for: query(.general))
        #expect(items[0].mediaURL.lastPathComponent == "a-1080.mov")
        #expect(items[0].width == 1920)
    }

    @Test func interestsMapToCategories() throws {
        let source = AppleAerialsSource()
        func titles(_ id: String) throws -> Set<String> {
            Set(try source.parse(manifest, for: query(.interest(InterestCatalog.preset(id: id)!))).map(\.title))
        }
        #expect(try titles("cities") == ["Dubai", "Dubai 2"])
        #expect(try titles("space") == ["Africa and the Middle East"])
        #expect(try titles("surfing") == ["Jellyfish"])
        #expect(!source.supports(query(.interest(InterestCatalog.preset(id: "cars")!))))
    }

    @Test func onlyAnswersForVideosOnPageOne() {
        let source = AppleAerialsSource()
        #expect(source.supports(query(.general)))
        #expect(!source.supports(query(.general, kind: .photo)))
        #expect(!source.supports(query(.general, page: 2)))
    }

    @Test func severalInterestsShareOneDownload() async {
        let client = MockHTTPClient()
        let service = FeedService(sources: [AppleAerialsSource()], client: client)
        let scopes = ["cities", "space", "nature"].map { SourceQuery.Scope.interest(InterestCatalog.preset(id: $0)!) }
        _ = await service.load(FeedRequest(scopes: scopes, kind: .video, sort: .top))
        #expect(client.requestedHosts == ["sylvan.apple.com"])
    }
}
