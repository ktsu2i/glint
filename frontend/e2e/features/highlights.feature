Feature: Highlights
  Selected text is highlighted in a color, can carry a note, and is kept after a restart.

  Scenario: Highlight PDF text, change its color, and keep it after a restart
    Given "generated-reader.pdf" is imported and open
    When I highlight text on page 1 in yellow
    Then a yellow highlight is shown
    And a yellow highlight on page 1 is saved with its text and rectangles
    When I change the yellow highlight to pink
    Then a pink highlight is shown
    And the saved highlight is pink
    When I restart the app and continue reading
    Then a pink highlight is shown
    When I remove the highlight on page 1 from the highlight list
    Then no highlights are shown
    And no highlights are saved

  Scenario: Write a note on a PDF highlight and keep it after a restart
    Given "generated-reader.pdf" is imported and open
    And I highlight text on page 1 in yellow
    When I open the yellow highlight
    And I write the note "  Compare with page 2.\nRevisit later.  " and save it with Command-Enter
    Then the note editor shows "Compare with page 2.\nRevisit later." and is no longer focused
    And the saved note is "Compare with page 2.\nRevisit later."
    When I restart the app and continue reading
    And I open the highlight list
    Then the highlight list shows the note "Compare with page 2."
    When I open the yellow highlight
    And I click into the note
    Then the note is being edited
    When I clear the note and press Escape
    Then the highlight offers "Add note"
    And the saved note is ""

  Scenario: Keep a half-written note when a click on the page closes it
    Given "generated-reader.pdf" is imported and open
    And I highlight text on page 1 in yellow
    When I open the yellow highlight
    And I start the note "Half written"
    And I click on page 1
    Then the highlight toolbar is closed
    And the saved note is "Half written"

  Scenario: Highlight EPUB text by CFI and keep it after a restart
    Given "generated-reader.epub" is imported and open
    When I highlight the heading "Chapter 1: Context Budgets" in green
    Then a green highlight is saved with its text and CFI
    When I restart the app and continue reading
    Then the chapter "Chapter 1: Context Budgets" is shown
    When I remove the highlight in "Chapter 1: Context Budgets" from the highlight list
    Then no highlights are saved
