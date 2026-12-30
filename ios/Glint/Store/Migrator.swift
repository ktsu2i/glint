import Foundation

/// Applies the goose migrations the desktop app uses, so both apps share one schema.
nonisolated enum Migrator {
    static func migrate(_ database: Database, directory: URL) throws {
        try database.execute(
            "CREATE TABLE IF NOT EXISTS schema_versions (version INTEGER PRIMARY KEY)")
        let applied = Set(
            try database.query("SELECT version FROM schema_versions") { $0.int(0) })
        let files = try FileManager.default
            .contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
            .filter { $0.pathExtension == "sql" }
            .sorted { $0.lastPathComponent < $1.lastPathComponent }
        guard !files.isEmpty else {
            throw DatabaseError(description: "no migrations in \(directory.path)")
        }
        for file in files {
            guard let version = Int(file.lastPathComponent.prefix { $0.isNumber }) else { continue }
            if applied.contains(version) { continue }
            let script = upScript(try String(contentsOf: file, encoding: .utf8))
            try database.transaction {
                try database.execute(script)
                try database.run("INSERT INTO schema_versions (version) VALUES (?)", [version])
            }
        }
    }

    /// The part of a goose file between its Up and Down marks. SQLite reads the
    /// remaining goose annotations as comments.
    static func upScript(_ file: String) -> String {
        var lines: [Substring] = []
        var isUp = false
        for line in file.split(separator: "\n", omittingEmptySubsequences: false) {
            switch line.trimmingCharacters(in: .whitespaces) {
            case "-- +goose Up": isUp = true
            case "-- +goose Down": isUp = false
            default: if isUp { lines.append(line) }
            }
        }
        return lines.joined(separator: "\n")
    }
}
