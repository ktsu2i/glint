Feature: Page layout
  Books show one page or a spread; each book keeps its own layout until the default changes.

  Scenario: Keep the page layout a PDF was switched to after a restart
    Given "generated-reader.pdf" is imported and open
    Then the PDF shows 1 page at a time
    When I switch the layout to "Spread"
    Then the PDF shows 2 pages at a time
    And the saved layouts are:
      | format | layout |
      | pdf    | spread |
    When I restart the app and continue reading
    Then the text of page 2 is shown
    And the PDF shows 2 pages at a time

  Scenario: Keep the page layout an EPUB was switched to after a restart
    Given "generated-reader.epub" is imported and open
    And the EPUB is shown
    Then the layout is "Single page"
    When I switch the layout to "Spread"
    Then the saved layouts are:
      | format | layout |
      | epub   | spread |
    And no default layout is saved
    When I restart the app and continue reading
    Then the EPUB is shown
    And the layout is "Spread"

  Scenario: Open PDFs and EPUBs in the default layout chosen in the settings
    When I choose "Spread" as the default layout in the settings
    Then the setting "reader.pageLayout" is saved as "spread"
    When I leave the settings
    And "generated-reader.pdf" is imported and open
    Then the text of page 2 is shown
    And the PDF shows 2 pages at a time
    When I go back to the library
    And "generated-reader.epub" is imported and open
    Then the EPUB is shown
    And the layout is "Spread"
    And no book has its own layout saved

  Scenario: Changing the default overrides the layout of every book
    Given "generated-reader.pdf" is imported and open
    And I switch the layout to "Spread"
    And I go back to the library
    And "generated-reader.epub" is imported and open
    And the EPUB is shown
    And I switch the layout to "Spread"
    Then the saved layouts are:
      | format | layout |
      | epub   | spread |
      | pdf    | spread |
    When I choose "Spread" as the default layout in the settings
    Then the saved layouts are:
      | format | layout |
      | epub   |        |
      | pdf    |        |
    When I choose "Single page" as the default layout in the settings
    Then the setting "reader.pageLayout" is saved as "single"
    When I leave the settings
    And I continue reading the last book
    Then the EPUB is shown
    And the layout is "Single page"
