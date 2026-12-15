Feature: Links
  Web links open in the default browser; links inside a book are previewed in place.

  Scenario: Open a web link on a PDF page in the default browser
    Given "generated-reader.pdf" is imported and open
    When I click the link "https://example.com/glint" on the page
    Then "https://example.com/glint" opens in the default browser
    And Glint stays on its own page

  Scenario: Open a web link in an EPUB in the default browser
    Given "generated-reader.epub" is imported and open
    When I open the chapter "Chapter 2: Active Content" from the table of contents
    And I click the web link in the chapter "Chapter 2: Active Content"
    Then "https://example.com/glint" opens in the default browser
    And Glint stays on its own page

  Scenario: Preview a link to another PDF page and go there
    Given "generated-reader.pdf" is imported and open
    When I hover over the link "Go to Page 3"
    Then a preview of page 3 is shown
    When I go to page 3 from the preview
    Then the text of page 3 is shown
    And the preview is closed
    When I click the button "Back to Page 1"
    Then the text of page 1 is shown

  Scenario: Show an EPUB footnote in place of moving to it
    Given "generated-reader.epub" is imported and open
    When I open the chapter "Chapter 1: Context Budgets" from the table of contents
    And I click the footnote reference in the chapter "Chapter 1: Context Budgets"
    Then a footnote says "A context budget caps how much text one request carries."
    And the footnote reference in the chapter "Chapter 1: Context Budgets" is still in view
    When I press "Escape"
    Then the footnote is closed
