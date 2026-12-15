Feature: Library
  Books are added from the file dialog, listed on the shelf, filtered, and removed.

  Scenario: Import a PDF, open it, and keep the reading position after a restart
    Given "generated-reader.pdf" is imported and open
    Then the file dialog was titled "Add books to the library"
    And the library has the book "generated-reader" as a PDF with 3 pages
    When I press "ArrowRight"
    Then page 2 is shown
    And the reading position is saved as page 2
    When I restart the app and continue reading
    Then page 2 is shown

  Scenario: Add several books at once, stay in the library, and name the files that could not be added
    When I add these files from the file dialog:
      | generated-reader.pdf      |
      | generated-reader.epub     |
      | generated-reader-drm.epub |
    Then the shelf shows 2 books
    And an alert says "Some files could not be added. generated-reader-drm.epub: This EPUB is DRM-protected and cannot be opened."
    And no book is open
    And no book has been opened yet
    And the sidebar shows "All Books (2)"
    And the PDF gets its cover and search index without being opened

  Scenario: Add nothing when the file dialog is cancelled
    When I cancel the file dialog for adding books
    Then the shelf shows 0 books
    And the library has 0 books

  Scenario: Remove a book only after the confirmation is accepted
    Given "generated-reader.pdf" is imported and open
    And I go back to the library
    When I remove the book from the library and cancel the confirmation
    Then the shelf shows 1 book
    And the library has 1 book
    When I remove the book from the library and accept the confirmation
    Then the shelf shows 0 books
    And the library has 0 books

  Scenario: Filter the shelf from the top bar and keep the filter after reading
    Given "generated-reader.pdf" is imported and open
    And I go back to the library
    When I filter the shelf by "Unread (0)"
    Then the shelf is titled "All Books"
    And the text "0 books · Unread" is shown
    And the text "No books match this filter." is shown
    When I filter the shelf by "Reading (1)"
    Then the shelf shows 1 book
    When I continue reading "generated-reader"
    Then the text of page 1 is shown
    When I go back to the library
    Then the text "1 book · Reading" is shown
    And the shelf filter "Reading (1)" is checked

  Scenario: Hide the sidebar and keep it hidden after reading
    Given "generated-reader.pdf" is imported and open
    And I go back to the library
    Then the sidebar is shown
    When I hide the sidebar
    Then the sidebar is hidden
    And the shelf shows 1 book
    When I open "generated-reader" from the shelf
    Then the text of page 1 is shown
    When I go back to the library
    Then the sidebar is hidden
    When I press "Meta+B"
    Then the sidebar is shown
