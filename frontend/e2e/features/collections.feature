Feature: Collections
  Books are grouped in named collections shown in the sidebar.

  Scenario: Group books in a collection, keep it after a restart, rename it, and delete it
    When I add these files from the file dialog:
      | generated-reader.pdf  |
      | generated-reader.epub |
    Then the shelf shows 2 books
    When I create the collection "Work"
    Then the sidebar shows "Work (0)"
    When I drag the PDF book onto "Work (0)" in the sidebar
    Then the sidebar shows "Work (1)"
    And the collection "Work" holds only the PDF book
    When I add the EPUB book to the collection "Work" from its menu
    Then the sidebar shows "Work (2)"
    When I restart the app
    And I open "Work (2)" in the sidebar
    Then the shelf is titled "Work"
    And the shelf shows 2 books
    When I rename the collection "Work" to "Projects"
    Then the shelf is titled "Projects"
    When I delete the collection "Projects" and accept the confirmation
    Then the sidebar has no collection "Projects"
    And the shelf is titled "All Books"
    And the shelf shows 2 books
    And no collections are saved
