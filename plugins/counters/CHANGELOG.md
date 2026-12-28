# Changelog

## [Unreleased]

## [3.0.0]

Built for Initiative 0.86.0 and plug-in API 13.0.

### Changed

- Built on initiative-plugin-sdk 13.0.0, and needs plug-in API 13.0 (Initiative 0.86.0).

## [2.0.0]

Built for Initiative 0.85.0 and plug-in API 12.0.

### Changed

- Built on initiative-plugin-sdk 12.0.0, and needs plug-in API 12.0 (Initiative 0.85.0).

## [1.2.0]

### Changed

- A group's counters are listed as the built-in tool did: one under another,
  or as a grid, each card in the counter's color with its name centered over
  its count. The table of counters is gone, as the built-in tool had none.
  Reset and Reset All show their icon, and the Counters tab lists groups as
  cards or in Initiative's own list, as before.
- Built on initiative-plugin-sdk 11.4.1, and needs plug-in API 11.3 (Initiative 0.81.0).

## [1.1.0]

### Added

- The Counter board, a dashboard of one counter as the headline, its progress
  toward the goal, and the rest of its group charted alongside. Each tile is a
  query over Counters' own counters, run as whoever views it. Built on
  initiative-plugin-sdk 11.2, and needs plug-in API 11.2.

## [1.0.0]

### Added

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
