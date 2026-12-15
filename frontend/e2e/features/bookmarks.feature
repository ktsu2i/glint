Feature: Bookmarks
  A bookmarked page can be reopened from the bookmark list, and bookmarks are kept after a restart.

  Scenario: Bookmark a PDF page, return to it from the list, and keep it after a restart
    Given "generated-reader.pdf" is imported and open
    When I bookmark page 2
    Then a bookmark for page 2 is saved
    When I go back to page 1
    And I open page 2 from the bookmark list
    Then page 2 is shown
    And the reading position is saved as page 2
    When I restart the app and continue reading
    Then page 2 is shown
    When I remove the bookmark from page 2
    Then no bookmarks are saved

  Scenario: Bookmark an EPUB page and return to it from the list after a restart
    Given "generated-reader.epub" is imported and open
    And the chapter "Chapter 1: Context Budgets" is shown
    When I bookmark this page
    Then the bookmark is saved with the page's CFI and its position in the book
    When I open the chapter "Chapter 3: Evidence" from the table of contents
    Then the chapter "Chapter 3: Evidence" is shown
    And the reading position is saved as section 3
    When I restart the app and continue reading
    Then the chapter "Chapter 3: Evidence" is shown
    When I open the bookmark in "Chapter 1: Context Budgets" from the bookmark list
    Then the chapter "Chapter 1: Context Budgets" is shown
    When I remove the bookmark in "Chapter 1: Context Budgets"
    Then no bookmarks are saved
