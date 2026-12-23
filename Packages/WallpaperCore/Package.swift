// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "WallpaperCore",
    platforms: [.macOS(.v14)],
    products: [
        .library(name: "WallpaperCore", targets: ["WallpaperCore"]),
    ],
    targets: [
        .target(name: "WallpaperCore"),
        // Reports whether each online source still answers.
        .executableTarget(name: "source-check", dependencies: ["WallpaperCore"]),
        .testTarget(
            name: "WallpaperCoreTests",
            dependencies: ["WallpaperCore"],
            resources: [.copy("Fixtures")]
        ),
    ],
    swiftLanguageModes: [.v5]
)
