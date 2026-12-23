import XCTest

/// Drives the main card flows and keeps a screenshot of each step, so the
/// native card can be compared with the web one (and regressions show up).
@MainActor
final class CardTourUITests: XCTestCase {
    private var app: XCUIApplication!

    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    private var isPad: Bool { UIDevice.current.userInterfaceIdiom == .pad }

    /// Starts from a known state: English, empty body profile, default preferences,
    /// without the guided tour that covers the screen on a first launch.
    private func launch(disabling features: String? = nil) {
        app = XCUIApplication()
        if let features { app.launchArguments += ["-psy.cards:disabledFeatures", features] }
        app.launchArguments += [
            "-psy.cards:locale", "en",
            "-psy.cards:body", "<>",
            "-psy.cards:browseMode", "list",
            "-psy.cards:showUnreviewed", "YES",
            "-psy.cards:comboMode", "mostCommon",
            "-psy.cards:skipTour", "YES",
        ]
        app.launch()
        // The splash screen covers the app for a moment and swallows taps.
        let splash = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'psy.cards. '")).firstMatch
        XCTAssertTrue(splash.waitForNonExistence(timeout: 10))
    }

    func testSubstanceCardTour() throws {
        try XCTSkipIf(isPad, "Phone flow: iPad shows both card sides side by side")
        launch()
        snapshot("01-list")
        openCard(named: "MDMA")
        XCTAssertTrue(app.otherElements["card-deck"].waitForExistence(timeout: 5))
        sleep(1)
        snapshot("02-floating-card")

        app.buttons["dose-body-button"].tap()
        sleep(1)
        snapshot("03-body-modal")
        app.swipeDown(velocity: .fast)
        sleep(1)

        app.buttons["side-safety"].tap()
        sleep(1)
        snapshot("04-back")

        app.buttons["side-dose"].tap()
        sleep(1)
        app.buttons["other-routes"].tap()
        sleep(1)
        let compare = app.buttons["margin-compare"]
        for _ in 0..<4 where !compare.isHittable { app.swipeUp() }
        compare.tap()
        sleep(1)
        snapshot("05-margin-compare")
        app.navigationBars.buttons["Close"].tap()
        sleep(1)

        app.buttons["tile-timeline"].tap()
        sleep(1)
        snapshot("06-timeline-modal")
        app.swipeDown(velocity: .fast)
        sleep(1)

        app.buttons["card-close"].tap()
        XCTAssertTrue(app.textFields["search"].waitForExistence(timeout: 5))
    }

    /// The App Store build: no body profile, no cart, no unreviewed content.
    func testAppStoreFeatureSet() throws {
        try XCTSkipIf(isPad, "Phone flow")
        launch(disabling: "personalDose streetPrices tripReports synthesisBooks unreviewedContent")
        XCTAssertTrue(app.textFields["search"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["toggle-unreviewed"].exists)
        openCard(named: "MDMA")
        XCTAssertTrue(app.otherElements["card-deck"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["dose-body-button"].exists)
        XCTAssertFalse(app.buttons["tile-personal"].exists)
        app.buttons["side-safety"].tap()
        XCTAssertTrue(app.links["emergency-call"].waitForExistence(timeout: 5) || app.buttons["emergency-call"].exists)
        snapshot("30-app-store-back")
    }

    func testSubjectiveExperienceStack() throws {
        try XCTSkipIf(isPad, "Phone flow")
        launch()
        openCard(named: "LSD")
        XCTAssertTrue(app.otherElements["card-deck"].waitForExistence(timeout: 5))
        let effectsTile = app.buttons["tile-effects"]
        XCTAssertTrue(effectsTile.waitForExistence(timeout: 5))
        effectsTile.tap()
        sleep(1)
        snapshot("07-effects-list")
        let firstEffect = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH 'effect-pill-'")).firstMatch
        XCTAssertTrue(firstEffect.waitForExistence(timeout: 5))
        firstEffect.tap()
        sleep(1)
        snapshot("07b-subjective-experience")
    }

    func testCombosMatrix() throws {
        try XCTSkipIf(isPad, "Phone flow")
        launch()
        app.tabBars.buttons.element(boundBy: 1).tap()
        sleep(1)
        snapshot("16-combos-common")
        let cell = app.buttons.matching(NSPredicate(format: "label CONTAINS ' + '")).allElementsBoundByIndex.first { $0.isHittable }
        XCTAssertNotNil(cell)
        cell?.tap()
        sleep(1)
        snapshot("19c-combo-sheet")
    }

    func testSwipeFlipsCard() throws {
        try XCTSkipIf(isPad, "Phone flow: iPad shows both card sides side by side")
        launch()
        openCard(named: "Alcohol")
        let deck = app.otherElements["card-deck"]
        XCTAssertTrue(deck.waitForExistence(timeout: 5))
        deck.swipeLeft()
        sleep(1)
        XCTAssertTrue(app.buttons["side-safety"].isSelected)
        snapshot("08-alcohol-back")
        deck.swipeRight()
        sleep(1)
        XCTAssertTrue(app.buttons["side-dose"].isSelected)
    }

    func testWheelMode() throws {
        try XCTSkipIf(isPad, "Phone flow")
        launch()
        let wheelToggle = app.buttons["browse-mode-wheel"]
        XCTAssertTrue(wheelToggle.waitForExistence(timeout: 5))
        wheelToggle.tap()
        sleep(1)
        snapshot("13-wheel-tab")
    }

    func testIPadLayouts() throws {
        try XCTSkipUnless(isPad, "iPad layout")
        XCUIDevice.shared.orientation = .landscapeLeft
        launch()
        openCard(named: "MDMA")
        sleep(2)
        snapshot("20-ipad-card")
    }

    // MARK: Helpers

    private func openCard(named name: String, query: String? = nil) {
        let search = app.textFields["search"]
        XCTAssertTrue(search.waitForExistence(timeout: 5))
        search.tap()
        let clear = app.buttons["search-clear"]
        if clear.exists { clear.tap() }
        search.typeText(query ?? name)
        let row = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH 'row-' AND label BEGINSWITH[c] %@", name)).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 5))
        row.tap()
    }

    private func snapshot(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
