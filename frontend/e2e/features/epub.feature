Feature: EPUB
  EPUBs open at their chapters, run none of their own scripts, and reopen where reading stopped.

  Scenario: Import an EPUB and open it at the first chapter
    Given "generated-reader.epub" is imported and open
    Then the chapter "Chapter 1: Context Budgets" is shown
    And the library has the book "generated-reader" as an EPUB with 3 pages
    And the book is indexed as 3 sections

  Scenario: Strip active content from the book and never run it
    Given "generated-reader.epub" is imported and open
    When I open the chapter "Chapter 2: Active Content" from the table of contents
    And I click the active content in the chapter "Chapter 2: Active Content"
    Then the chapter "Chapter 2: Active Content" has no active content and none of it ran

  Scenario: Reopen at the saved chapter after a restart
    Given "generated-reader.epub" is imported and open
    When I open the chapter "Chapter 3: Evidence" from the table of contents
    Then the chapter "Chapter 3: Evidence" is shown
    And the reading position is saved as section 3
    When I restart the app and continue reading
    Then the chapter "Chapter 3: Evidence" is shown
