import Foundation

/// The parts of an EPUB the library needs: its reading order and cover.
nonisolated struct EPUBPackage {
    let archive: ZipArchive
    /// Archive paths of the sections in reading order.
    private(set) var spine: [String] = []
    private(set) var coverPath: String?

    init(url: URL) throws {
        guard let archive = ZipArchive(url: url) else { throw LibraryError.damagedEPUB }
        if archive.contains("META-INF/encryption.xml") { throw LibraryError.protectedBook }
        self.archive = archive
        guard let container = archive.read("META-INF/container.xml", limit: 4 << 20),
            let rootfile = XMLElements.parse(container).first(where: {
                $0.name == "rootfile" && !($0.attributes["full-path"] ?? "").isEmpty
                    && ["", "application/oebps-package+xml"].contains(
                        $0.attributes["media-type"] ?? "")
            }),
            let path = rootfile.attributes["full-path"],
            let source = archive.read(path, limit: 4 << 20)
        else { throw LibraryError.damagedEPUB }

        let elements = XMLElements.parse(source)
        let directory = (path as NSString).deletingLastPathComponent
        let items = elements.filter { $0.name == "item" }
        var paths: [String: String] = [:]
        for item in items {
            if let id = item.attributes["id"], let href = item.attributes["href"] {
                paths[id] = Self.resolve(href, in: directory)
            }
        }
        spine = elements.filter { $0.name == "itemref" }.compactMap {
            $0.attributes["idref"].flatMap { paths[$0] }
        }
        guard !spine.isEmpty else { throw LibraryError.damagedEPUB }

        let coverID = elements.first {
            $0.name == "meta" && $0.attributes["name"]?.lowercased() == "cover"
        }?.attributes["content"]
        let cover =
            items.first {
                $0.attributes["id"] == coverID && coverID != nil
                    && $0.attributes["media-type"]?.hasPrefix("image/") == true
            } ?? items.first { $0.attributes["properties"]?.contains("cover-image") == true }
        coverPath = cover?.attributes["id"].flatMap { paths[$0] }
    }

    var cover: Data? { coverPath.flatMap { archive.read($0, limit: 8 << 20) } }

    func section(_ index: Int) -> HTMLText? {
        archive.read(spine[index], limit: 16 << 20).map {
            HTMLText(String(decoding: $0, as: UTF8.self))
        }
    }

    static func resolve(_ href: String, in directory: String) -> String {
        let decoded = href.removingPercentEncoding ?? href
        var parts: [Substring] = []
        for part in "\(directory)/\(decoded)".split(separator: "/") where part != "." {
            if part == ".." { _ = parts.popLast() } else { parts.append(part) }
        }
        return parts.joined(separator: "/")
    }
}

/// A flat list of the elements in an XML file, with local names.
nonisolated private final class XMLElements: NSObject, XMLParserDelegate {
    struct Element {
        let name: String
        let attributes: [String: String]
    }

    private var elements: [Element] = []

    static func parse(_ data: Data) -> [Element] {
        let collector = XMLElements()
        let parser = XMLParser(data: data)
        parser.shouldProcessNamespaces = true
        parser.delegate = collector
        parser.parse()
        return collector.elements
    }

    func parser(
        _ parser: XMLParser, didStartElement name: String, namespaceURI: String?,
        qualifiedName: String?, attributes: [String: String]
    ) {
        elements.append(Element(name: name, attributes: attributes))
    }
}
