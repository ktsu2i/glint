Feature: Settings
  The theme, the app icon, and the reader's keys are chosen in the settings and kept after a restart.

  Scenario: Start on Evergreen and keep the theme picked in settings after a restart
    Then the app uses the "evergreen" theme
    When I open the settings on the "Appearance" tab
    Then the theme "Evergreen" is selected
    When I pick the theme "Ember"
    Then the theme "Ember" is selected
    And the app uses the "ember" theme
    And the setting "appearance.accent" is saved as "ember"
    When I restart the app
    And I leave the settings
    Then the app uses the "ember" theme
    And the accent color is "#c2410c" on the ambient base "#edeae6"

  Scenario: Keep an icon picked apart from the theme after a restart
    When I open the settings on the "Appearance" tab
    Then the icon "Evergreen" is selected
    When I pick the icon "Coral on white"
    Then the icon "Coral on white" is selected
    And the icon "Coral" is not selected
    When I pick the theme "Cobalt"
    Then the setting "appearance.accent" is saved as "cobalt"
    And the setting "appearance.icon" is saved as "coral-light"
    When I restart the app
    And I open the settings on the "Appearance" tab
    Then the icon "Coral on white" is selected
    And the theme "Cobalt" is selected

  Scenario: Use an icon from the gallery and keep it after a restart
    When I open the icon gallery
    Then the text "54 icons" is shown
    And the gallery marks "Evergreen" as the current icon
    When I select "Gold foil" in the gallery
    Then the gallery shows "Gold foil" as the selected icon
    When I use the selected icon
    Then the selected icon is in use
    And the gallery marks "Gold foil" as the current icon
    And the setting "appearance.icon" is saved as "gold-foil"
    When I restart the app
    And I open the icon gallery
    Then the gallery marks "Gold foil" as the current icon
    And the gallery shows "Gold foil" as the selected icon
    And the gallery does not mark "Evergreen" as the current icon
    When I open the settings on the "Appearance" tab
    Then the text "In use: Gold foil" is shown
    And the icon "Evergreen" is not selected

  Scenario: Turn PDF pages with keys chosen in the settings, also after a restart
    When I open the settings on the "Shortcuts" tab
    And I change the key for "Next page" to "j"
    And I remove the key for "Right page"
    Then the key for "Next page" is "J"
    And the setting "shortcuts" is saved as '{"reader.nextPage":"J","reader.pageRight":""}'
    When I leave the settings
    And "generated-reader.pdf" is imported and open
    Then page 1 is shown
    # Right arrow and Page Down no longer turn the page; J does.
    When I press "ArrowRight"
    And I press "PageDown"
    And I press "j"
    Then page 2 is shown
    And the reading position is saved as page 2
    When I restart the app and continue reading
    Then page 2 is shown
    When I press "j"
    Then page 3 is shown
