import Compression
import Foundation

/// Reads files from a ZIP archive: what an EPUB needs, without ZIP64 or encryption.
nonisolated struct ZipArchive {
    private struct Entry {
        let method: UInt16
        let compressedSize: Int
        let size: Int
        let headerOffset: Int
    }

    private let data: Data
    private var entries: [String: Entry] = [:]

    init?(url: URL) {
        guard let data = try? Data(contentsOf: url, options: .mappedIfSafe) else { return nil }
        self.init(data: data)
    }

    init?(data: Data) {
        self.data = data
        guard let end = Self.endOfDirectory(data) else { return nil }
        let count = Self.integer16(data, end + 10)
        var offset = Self.integer32(data, end + 16)
        for _ in 0..<Int(count) {
            guard offset + 46 <= data.count, Self.integer32(data, offset) == 0x0201_4b50 else {
                return nil
            }
            let nameLength = Int(Self.integer16(data, offset + 28))
            let extra = Int(Self.integer16(data, offset + 30))
            let comment = Int(Self.integer16(data, offset + 32))
            guard offset + 46 + nameLength <= data.count else { return nil }
            let start = data.startIndex + offset + 46
            let name = String(decoding: data[start..<start + nameLength], as: UTF8.self)
            entries[name] = Entry(
                method: Self.integer16(data, offset + 10),
                compressedSize: Self.integer32(data, offset + 20),
                size: Self.integer32(data, offset + 24),
                headerOffset: Self.integer32(data, offset + 42))
            offset += 46 + nameLength + extra + comment
        }
    }

    func contains(_ name: String) -> Bool { entries[name] != nil }

    /// The content of a file, or nil when it is missing, damaged, or larger than the limit.
    func read(_ name: String, limit: Int) -> Data? {
        guard let entry = entries[name], entry.size <= limit,
            entry.headerOffset + 30 <= data.count,
            Self.integer32(data, entry.headerOffset) == 0x0403_4b50
        else { return nil }
        let start =
            entry.headerOffset + 30 + Int(Self.integer16(data, entry.headerOffset + 26))
            + Int(Self.integer16(data, entry.headerOffset + 28))
        guard start + entry.compressedSize <= data.count else { return nil }
        let first = data.startIndex + start
        let raw = data[first..<first + entry.compressedSize]
        switch entry.method {
        case 0: return Data(raw)
        case 8: return Self.inflate(raw, size: entry.size)
        default: return nil
        }
    }

    private static func inflate(_ raw: Data, size: Int) -> Data? {
        guard size > 0 else { return Data() }
        var output = Data(count: size)
        let written = output.withUnsafeMutableBytes { destination in
            raw.withUnsafeBytes { source in
                compression_decode_buffer(
                    destination.bindMemory(to: UInt8.self).baseAddress!, size,
                    source.bindMemory(to: UInt8.self).baseAddress!, raw.count, nil,
                    COMPRESSION_ZLIB)
            }
        }
        return written == size ? output : nil
    }

    private static func endOfDirectory(_ data: Data) -> Int? {
        guard data.count >= 22 else { return nil }
        var offset = data.count - 22
        let lowest = max(0, offset - 65_535)
        while offset >= lowest {
            if integer32(data, offset) == 0x0605_4b50 { return offset }
            offset -= 1
        }
        return nil
    }

    private static func integer16(_ data: Data, _ offset: Int) -> UInt16 {
        let start = data.startIndex + offset
        return UInt16(data[start]) | UInt16(data[start + 1]) << 8
    }

    private static func integer32(_ data: Data, _ offset: Int) -> Int {
        Int(integer16(data, offset)) | Int(integer16(data, offset + 2)) << 16
    }
}
