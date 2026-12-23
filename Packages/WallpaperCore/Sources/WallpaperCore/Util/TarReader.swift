import Foundation

/// Reads one file out of an uncompressed tar archive (how Apple ships its
/// aerial manifest). Handles ustar prefixes, GNU long names and pax headers.
enum TarReader {
    private static let block = 512

    /// The first regular file whose path ends in `name`, or nil.
    static func file(named name: String, in archive: Data) -> Data? {
        let bytes = [UInt8](archive)
        var offset = 0
        var longName: String?
        while offset + block <= bytes.count {
            let header = bytes[offset..<(offset + block)]
            if header.allSatisfy({ $0 == 0 }) { return nil }
            guard let size = octal(header.dropFirst(124).prefix(12)), size >= 0 else { return nil }
            let start = offset + block
            guard size <= bytes.count - start else { return nil }
            let body = bytes[start..<(start + size)]

            switch header[offset + 156] {
            case UInt8(ascii: "L"):
                longName = string(body)
            case UInt8(ascii: "x"), UInt8(ascii: "g"):
                break
            default:
                let prefix = string(header.dropFirst(345).prefix(155))
                let short = string(header.dropFirst(0).prefix(100))
                let path = longName ?? (prefix.isEmpty ? short : "\(prefix)/\(short)")
                longName = nil
                let last = path.split(separator: "/").last.map(String.init) ?? path
                // "._name" twins are Finder metadata, not the file.
                if size > 0, last == name { return Data(body) }
            }
            offset = start + (size + block - 1) / block * block
        }
        return nil
    }

    private static func string(_ bytes: ArraySlice<UInt8>) -> String {
        String(decoding: bytes.prefix { $0 != 0 }, as: UTF8.self)
    }

    private static func octal(_ bytes: ArraySlice<UInt8>) -> Int? {
        let text = string(bytes).trimmingCharacters(in: .whitespaces)
        return text.isEmpty ? 0 : Int(text, radix: 8)
    }
}
