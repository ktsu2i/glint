import XCTest

/// Drives the app through reading a PDF and an EPUB. Each test has its own library.
final class ReaderUITests: XCTestCase {
    private var app: XCUIApplication!

    override func setUpWithError() throws {
        continueAfterFailure = false
        executionTimeAllowance = 120
        let data = try XCTUnwrap(
            Bundle(for: Self.self).url(forResource: "testdata", withExtension: nil))
        app = XCUIApplication()
        app.launchEnvironment["GLINT_TEST_LIBRARY"] = UUID().uuidString
        app.launchEnvironment["GLINT_TEST_BOOKS"] = ["generated-reader.pdf", "generated-reader.epub"]
            .map { data.appending(path: $0).path }.joined(separator: ":")
        app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()
    }

    private func capture(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }

    private var position: String { app.staticTexts["position"].label }

    private func waitForPosition(_ matches: @escaping (String) -> Bool, line: UInt = #line) {
        let reached = expectation(
            for: NSPredicate { _, _ in
                self.app.staticTexts["position"].exists && matches(self.position)
            }, evaluatedWith: nil)
        XCTAssertEqual(XCTWaiter().wait(for: [reached], timeout: 15), .completed, position, line: line)
    }

    private func open(_ format: String) {
        app.buttons["Filter books"].firstMatch.tap()
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Format'")).firstMatch.tap()
        app.buttons[format].firstMatch.tap()
        let book = app.buttons["Open generated-reader"].firstMatch
        XCTAssertTrue(book.waitForExistence(timeout: 15))
        book.tap()
    }

    /// Taps the right side of the page. An iPhone Duo keeps the status bar in a column
    /// beside the page, so this stays well inside the screen.
    private func tapNextPage() { point(0.78, 0.6).tap() }

    /// A point on the screen. The window knows its size after the device unfolds; the
    /// application element keeps reporting the size it had before.
    private func point(_ x: Double, _ y: Double) -> XCUICoordinate {
        app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y))
    }

    func testReadsPDF() {
        XCTAssertTrue(app.buttons["Open generated-reader"].firstMatch.waitForExistence(timeout: 20))
        capture("library")
        open("PDF")
        waitForPosition { $0.hasPrefix("1 /") }
        capture("pdf")
        tapNextPage()
        waitForPosition { $0.hasPrefix("2 /") }
        app.swipeRight()
        waitForPosition { $0.hasPrefix("1 /") }

        app.buttons["Bookmark this page"].tap()
        XCTAssertTrue(app.buttons["Remove the bookmark from this page"].waitForExistence(timeout: 5))

        textLine.press(forDuration: 1.2)
        capture("pdf-selection")
        let green = app.buttons["Highlight in green"]
        XCTAssertTrue(green.waitForExistence(timeout: 5))
        green.tap()
        app.buttons["Open table of contents"].tap()
        capture("contents")
        app.buttons["Highlights"].tap()
        XCTAssertTrue(app.staticTexts["Page 1"].waitForExistence(timeout: 5))
        capture("highlights")
        app.buttons["Done"].firstMatch.tap()

        app.buttons["Search this book"].tap()
        app.textFields.firstMatch.typeText("context")
        let result = app.buttons.matching(NSPredicate(format: "label CONTAINS 'matches'")).firstMatch
        XCTAssertTrue(result.waitForExistence(timeout: 10))
        capture("search")
        app.buttons["Done"].firstMatch.tap()

        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(2)
        capture("pdf-landscape")
        XCUIDevice.shared.orientation = .portrait
        sleep(2)
        app.buttons["Library"].tap()
        XCTAssertTrue(app.buttons["Filter books"].firstMatch.waitForExistence(timeout: 5))
    }

    func testReadsEPUB() {
        XCTAssertTrue(app.buttons["Open generated-reader"].firstMatch.waitForExistence(timeout: 20))
        open("EPUB")
        waitForPosition { $0.hasSuffix("%") }
        sleep(2)
        capture("epub")
        // Tapping again while the page still slides turns once more; it does not hide the bars.
        let start = position
        tapNextPage()
        tapNextPage()
        waitForPosition { $0 != start }
        sleep(1)
        XCTAssertTrue(app.staticTexts["position"].exists)
        capture("epub-turned")
        app.buttons["Bookmark this page"].tap()
        XCTAssertTrue(app.buttons["Remove the bookmark from this page"].waitForExistence(timeout: 5))

        point(0.4, 0.4).press(forDuration: 1.2)
        let yellow = app.buttons["Highlight in yellow"]
        XCTAssertTrue(yellow.waitForExistence(timeout: 5))
        yellow.tap()
        sleep(1)
        capture("epub-highlight")

        app.buttons["View"].tap()
        capture("epub-view")
        app.buttons["Done"].firstMatch.tap()
        app.buttons["Open table of contents"].tap()
        capture("epub-contents")
        app.buttons["Done"].firstMatch.tap()

        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(3)
        capture("epub-landscape")
        XCUIDevice.shared.orientation = .portrait
    }

    /// Opens or closes an iPhone Duo and waits for the app to move to the other display.
    private func setOpen(_ open: Bool) throws {
        guard let hinge = XCUIDevice.shared.hinge else {
            throw XCTSkip("This device does not fold.")
        }
        hinge.angle = open ? .pi : 0
        sleep(3)
    }

    /// An open iPhone Duo shows two pages, and folding it keeps the page.
    func testShowsPDFSpreadsWhenOpened() throws {
        addTeardownBlock { @MainActor in XCUIDevice.shared.hinge?.angle = 0 }
        XCTAssertTrue(app.buttons["Open generated-reader"].firstMatch.waitForExistence(timeout: 20))
        open("PDF")
        waitForPosition { $0.hasPrefix("1 /") }
        try setOpen(true)
        capture("open-pdf")
        tapNextPage()
        waitForPosition { $0.hasPrefix("3 /") }
        capture("open-pdf-turned")
        try setOpen(false)
        waitForPosition { $0.hasPrefix("3 /") }
        try setOpen(true)
        app.buttons["Library"].tap()
        XCTAssertTrue(app.buttons["Filter books"].firstMatch.waitForExistence(timeout: 5))
        capture("open-library")
    }

    func testShowsEPUBSpreadsWhenOpened() throws {
        addTeardownBlock { @MainActor in
            XCUIDevice.shared.orientation = .portrait
            XCUIDevice.shared.hinge?.angle = 0
        }
        XCTAssertTrue(app.buttons["Open generated-reader"].firstMatch.waitForExistence(timeout: 20))
        open("EPUB")
        waitForPosition { $0.hasSuffix("%") }
        try setOpen(true)
        capture("open-epub")
        let start = position
        tapNextPage()
        waitForPosition { $0 != start }
        capture("open-epub-turned")
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(2)
        capture("open-epub-rotated")
    }

    /// A word on the first page of the PDF. The lines below it are links.
    private var textLine: XCUICoordinate {
        app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'A reader should'")).firstMatch
            .coordinate(withNormalizedOffset: CGVector(dx: 0.45, dy: 0.5))
    }

    private func waitForLibrary() {
        XCTAssertTrue(app.buttons["Open generated-reader"].firstMatch.waitForExistence(timeout: 20))
    }

    /// The place, a highlight, and its note are still there after the app restarts.
    func testKeepsPlaceAndNotesAfterRelaunch() {
        waitForLibrary()
        open("PDF")
        waitForPosition { $0.hasPrefix("1 /") }
        textLine.press(forDuration: 1.2)
        XCTAssertTrue(app.buttons["Highlight in pink"].waitForExistence(timeout: 5))
        app.buttons["Highlight in pink"].tap()
        textLine.tap()
        XCTAssertTrue(app.buttons["Add note"].waitForExistence(timeout: 5))
        app.buttons["Add note"].tap()
        let field = app.descendants(matching: .any).matching(
            NSPredicate(format: "placeholderValue BEGINSWITH 'Write a note'")).firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 5))
        field.tap()
        field.typeText("Remember this")
        capture("note-editor")
        app.buttons["Save"].firstMatch.tap()
        sleep(1)
        // The first tap puts the highlight's bar away.
        tapNextPage()
        tapNextPage()
        waitForPosition { $0.hasPrefix("2 /") }

        app.terminate()
        app.launch()
        let again = app.buttons["Continue generated-reader"].firstMatch
        XCTAssertTrue(again.waitForExistence(timeout: 20))
        capture("continue")
        again.tap()
        waitForPosition { $0.hasPrefix("2 /") }
        app.buttons["Open table of contents"].tap()
        app.buttons["Highlights"].tap()
        XCTAssertTrue(app.staticTexts["Remember this"].waitForExistence(timeout: 5))
        capture("note-kept")
    }

    func testKeepsPlaceInEPUBAfterRelaunch() {
        waitForLibrary()
        open("EPUB")
        waitForPosition { $0.hasSuffix("%") }
        sleep(1)
        let start = position
        point(0.78, 0.6).doubleTap()
        waitForPosition { $0 != start }
        sleep(1)
        // Two quick taps turned two pages, so going back once is not the start yet.
        let place = position
        point(0.1, 0.6).tap()
        waitForPosition { $0 != place }
        XCTAssertNotEqual(position, start)
        tapNextPage()
        waitForPosition { $0 == place }
        app.swipeRight()
        waitForPosition { $0 != place }
        app.swipeLeft()
        waitForPosition { $0 == place }
        app.terminate()
        app.launch()
        let again = app.buttons["Continue generated-reader"].firstMatch
        XCTAssertTrue(again.waitForExistence(timeout: 20))
        again.tap()
        waitForPosition { $0 == place }
        sleep(1)
        XCTAssertEqual(position, place)
    }

    /// Two quick taps turn two pages instead of zooming in.
    func testQuickTapsTurnPages() {
        waitForLibrary()
        open("PDF")
        waitForPosition { $0.hasPrefix("1 /") }
        point(0.78, 0.6).doubleTap()
        waitForPosition { $0.hasPrefix("3 /") }
        capture("quick-turn")
        point(0.1, 0.6).doubleTap()
        waitForPosition { $0.hasPrefix("1 /") }
        point(0.4, 0.5).doubleTap()
        sleep(2)
        capture("double-tap-zoom")
    }

    /// Read aloud turns the page when it reaches the end of one.
    func testReadsAloudToTheNextPage() {
        waitForLibrary()
        open("PDF")
        waitForPosition { $0.hasPrefix("1 /") }
        app.buttons["Start read aloud"].tap()
        XCTAssertTrue(app.buttons["Stop read aloud"].waitForExistence(timeout: 5))
        let turned = expectation(
            for: NSPredicate { _, _ in self.position.hasPrefix("2 /") }, evaluatedWith: nil)
        XCTAssertEqual(XCTWaiter().wait(for: [turned], timeout: 45), .completed)
        app.buttons["Stop read aloud"].tap()
        XCTAssertTrue(app.buttons["Start read aloud"].waitForExistence(timeout: 5))
    }

    func testShowsFootnotes() {
        waitForLibrary()
        open("EPUB")
        waitForPosition { $0.hasSuffix("%") }
        let link = app.webViews.links["1"].firstMatch
        XCTAssertTrue(link.waitForExistence(timeout: 10))
        link.tap()
        XCTAssertTrue(app.buttons["Go to note"].waitForExistence(timeout: 5))
        capture("footnote")
    }

    func testCollectionsAndLibrarySearch() {
        waitForLibrary()
        app.buttons["Open generated-reader"].firstMatch.press(forDuration: 1)
        app.buttons["Add to Collection"].firstMatch.tap()
        app.buttons["New Collection"].firstMatch.tap()
        let name = app.alerts.textFields.firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        name.typeText("Work")
        app.alerts.buttons["Save"].tap()
        let chip = app.buttons["Work"].firstMatch
        XCTAssertTrue(chip.waitForExistence(timeout: 5))
        chip.tap()
        sleep(1)
        XCTAssertEqual(app.buttons.matching(identifier: "Open generated-reader").count, 1)
        capture("collection")

        let field = app.searchFields.firstMatch
        if !field.exists { app.buttons["Search"].firstMatch.tap() }
        XCTAssertTrue(field.waitForExistence(timeout: 5))
        field.tap()
        field.typeText("evidence")
        let found = app.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] 'evidence'"))
        XCTAssertTrue(found.firstMatch.waitForExistence(timeout: 10))
        sleep(1)
        capture("library-search")
    }

    /// Changing the language and the mode applies at once.
    func testJapaneseAndDarkMode() {
        app.buttons["Settings"].firstMatch.tap()
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Mode'")).firstMatch.tap()
        app.buttons["Dark"].firstMatch.tap()
        let language = app.buttons.matching(NSPredicate(format: "label CONTAINS 'English'")).firstMatch
        for _ in 0..<4 where !language.isHittable { app.swipeUp() }
        language.tap()
        app.buttons["日本語"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["言語"].waitForExistence(timeout: 5) || app.buttons["完了"].exists)
        capture("settings-japanese-dark")
        app.buttons["完了"].firstMatch.tap()
        let book = app.buttons["generated-readerを開く"].firstMatch
        XCTAssertTrue(book.waitForExistence(timeout: 10))
        capture("library-dark")
        book.tap()
        XCTAssertTrue(app.staticTexts["position"].waitForExistence(timeout: 15))
        sleep(2)
        capture("reader-dark")
    }

    func testSettings() {
        app.buttons["Settings"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["Theme"].waitForExistence(timeout: 5))
        app.buttons.matching(NSPredicate(format: "label ENDSWITH 'Cobalt'")).firstMatch.tap()
        capture("settings")
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Icon'")).firstMatch.tap()
        XCTAssertTrue(app.staticTexts["Neon"].waitForExistence(timeout: 5))
        capture("icons")
        app.buttons["Violet"].firstMatch.tap()
        let confirm = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["OK"].firstMatch
        // The system tells about the change; the test runner may have answered it already.
        if confirm.waitForExistence(timeout: 3) { confirm.tap() }
        let selected = expectation(
            for: NSPredicate(format: "isSelected == true"),
            evaluatedWith: app.buttons["Violet"].firstMatch)
        XCTAssertEqual(XCTWaiter().wait(for: [selected], timeout: 5), .completed)
    }
}
