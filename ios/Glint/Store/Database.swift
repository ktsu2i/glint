import Foundation
import SQLite3

nonisolated struct DatabaseError: Error, CustomStringConvertible {
    let description: String
}

nonisolated enum SQLValue {
    case int(Int64)
    case real(Double)
    case text(String)
}

nonisolated protocol SQLBindable {
    var sqlValue: SQLValue { get }
}

nonisolated extension Int: SQLBindable { var sqlValue: SQLValue { .int(Int64(self)) } }
nonisolated extension Int64: SQLBindable { var sqlValue: SQLValue { .int(self) } }
nonisolated extension Double: SQLBindable { var sqlValue: SQLValue { .real(self) } }
nonisolated extension String: SQLBindable { var sqlValue: SQLValue { .text(self) } }

nonisolated struct Row {
    fileprivate let statement: OpaquePointer

    func int(_ column: Int32) -> Int { Int(sqlite3_column_int64(statement, column)) }
    func int64(_ column: Int32) -> Int64 { sqlite3_column_int64(statement, column) }
    func double(_ column: Int32) -> Double { sqlite3_column_double(statement, column) }
    func text(_ column: Int32) -> String {
        sqlite3_column_text(statement, column).map { String(cString: $0) } ?? ""
    }
}

/// One SQLite connection. A recursive lock serializes its use, so background
/// indexing and the interface can share it.
nonisolated final class Database: @unchecked Sendable {
    private let handle: OpaquePointer
    private let lock = NSRecursiveLock()
    private static let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

    init(path: String) throws {
        var opened: OpaquePointer?
        guard sqlite3_open(path, &opened) == SQLITE_OK, let opened else {
            let message = opened.map { String(cString: sqlite3_errmsg($0)) } ?? "out of memory"
            sqlite3_close(opened)
            throw DatabaseError(description: "open database: \(message)")
        }
        handle = opened
        try execute("PRAGMA foreign_keys = ON")
        try execute("PRAGMA journal_mode = WAL")
        try execute("PRAGMA busy_timeout = 5000")
    }

    deinit { sqlite3_close(handle) }

    /// Runs a script of statements without parameters.
    func execute(_ script: String) throws {
        lock.lock()
        defer { lock.unlock() }
        guard sqlite3_exec(handle, script, nil, nil, nil) == SQLITE_OK else { throw lastError() }
    }

    /// Runs one statement and returns how many rows it changed.
    @discardableResult
    func run(_ sql: String, _ arguments: [any SQLBindable] = []) throws -> Int {
        lock.lock()
        defer { lock.unlock() }
        _ = try query(sql, arguments) { _ in () }
        return Int(sqlite3_changes(handle))
    }

    var lastInsertedID: Int64 {
        lock.lock()
        defer { lock.unlock() }
        return sqlite3_last_insert_rowid(handle)
    }

    func query<T>(
        _ sql: String, _ arguments: [any SQLBindable] = [], _ read: (Row) throws -> T
    ) throws -> [T] {
        lock.lock()
        defer { lock.unlock() }
        var prepared: OpaquePointer?
        guard sqlite3_prepare_v2(handle, sql, -1, &prepared, nil) == SQLITE_OK, let prepared else {
            throw lastError()
        }
        defer { sqlite3_finalize(prepared) }
        for (index, argument) in arguments.enumerated() {
            let position = Int32(index + 1)
            let status =
                switch argument.sqlValue {
                case .int(let value): sqlite3_bind_int64(prepared, position, value)
                case .real(let value): sqlite3_bind_double(prepared, position, value)
                case .text(let value):
                    sqlite3_bind_text(prepared, position, value, -1, Self.transient)
                }
            guard status == SQLITE_OK else { throw lastError() }
        }
        var rows: [T] = []
        while true {
            switch sqlite3_step(prepared) {
            case SQLITE_ROW: rows.append(try read(Row(statement: prepared)))
            case SQLITE_DONE: return rows
            default: throw lastError()
            }
        }
    }

    func transaction<T>(_ body: () throws -> T) throws -> T {
        lock.lock()
        defer { lock.unlock() }
        try execute("BEGIN IMMEDIATE")
        do {
            let result = try body()
            try execute("COMMIT")
            return result
        } catch {
            try? execute("ROLLBACK")
            throw error
        }
    }

    private func lastError() -> DatabaseError {
        DatabaseError(description: String(cString: sqlite3_errmsg(handle)))
    }
}
