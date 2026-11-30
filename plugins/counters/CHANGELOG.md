# Changelog

## [Unreleased]

### Changed

- 1.2.0 lists a group's counters as the built-in tool did: one under another,
  or as a grid, each card in the counter's color with its name centered over
  its count. The table of counters is gone, as the built-in tool had none.
  Reset and Reset All show their icon, and the Counters tab lists groups as
  cards or in Initiative's own list, as before. Needs plug-in API 11.3.

### Added

- 1.1.0 brings the Counter board, a dashboard of one counter as the headline,
  its progress toward the goal, and the rest of its group charted alongside.
  Each tile is a query over Counters' own counters, run as whoever views it.
  Built on initiative-plugin-sdk 11.2, and needs plug-in API 11.2.
- Counters as a tool plug-in: counter groups and their counters, with the
  count, min, max, step, initial value, color and view mode the built-in tool
  holds, its min at most its max and its step above 0, Reset and Reset All, a
  counter blocking what it is linked to until it reaches its max, and the
  built-in tool's pages as layouts: grids and tables, cards in the counters'
  colours, each count in its own view mode, and sorts by name and count. Named in
  English, German, Spanish and French. Built on initiative-plugin-sdk 11.1.0,
  and needs plug-in API 11.1 (Initiative 0.80.0).
- Its registry listing, with three pictures: a tab of counter groups, a
  group's counters in each look, and a counter full screen.
