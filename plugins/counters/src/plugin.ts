/**
 * Counters, as a tool plug-in: the tool Initiative has built in today, declared
 * so Initiative can build it from this manifest instead. `pnpm run manifest`
 * builds `manifest.json` from it, and `pnpm run listing` the registry source.
 *
 * Nothing of the plug-in runs anywhere. It declares a counter group's rows and
 * the counters under them, with the columns Initiative's own `counter_groups`
 * and `counters` tables hold, what each one draws, and what a reader can run on
 * them. Initiative creates the tables in each community that installs it.
 */

import {
  definePlugin,
  type LayoutCard,
  type LayoutCardField,
  type LayoutDetailField,
  type LayoutDetailPart,
  type LayoutPreset,
  type Tool,
  type ToolDisplayFrom,
} from "initiative-plugin-sdk/manifest";
// The plug-in's version is its package.json's, the one place a release moves it.
import pkg from "../package.json" with { type: "json" };

/** A layout's part drawing one field. */
const field = (key: string): LayoutCardField => ({ type: "field", props: { field: key } });

/** A field a person fills in to add a row, and cannot empty: one of the
 *  counter's numbers or its look, which today's table holds as not null. */
const required = (key: string): LayoutDetailField => ({ type: "field", props: { field: key, required: true } });

/** A row's name with the menu of what else can be done with it, across the top
 *  of its page. */
const titleBar: LayoutDetailPart = { type: "stack", props: { direction: "row", gap: "sm", align: "start" }, children: [field("name"), { type: "actions" }] };

/** A counter as Initiative drew it before it was a plug-in: a card in its
 *  colour, its name centered over its count. */
const counterCard: LayoutCard = {
  type: "card",
  props: { tint: "color" },
  children: [{ type: "stack", props: { align: "center" }, children: [field("name")] }, field("count")],
};

/** A counter's count, drawn in the look its own view mode names. */
const countLook: Record<string, ToolDisplayFrom> = { count: { from: "view_mode" } };

/** The sorts a group's counters offer, as Initiative's own Sort menu does
 *  today. A sort changes what a person sees; the order people drag stays. */
const counterSorts: LayoutPreset[] = [
  { slug: "name-asc", name: { en: "Name (A→Z)", de: "Name (A→Z)", es: "Nombre (A→Z)", fr: "Nom (A→Z)" }, sort: [{ field: "name" }] },
  { slug: "name-desc", name: { en: "Name (Z→A)", de: "Name (Z→A)", es: "Nombre (Z→A)", fr: "Nom (Z→A)" }, sort: [{ field: "name", dir: "desc" }] },
  {
    slug: "count-asc",
    name: { en: "Count (low→high)", de: "Stand (niedrig→hoch)", es: "Valor (menor→mayor)", fr: "Valeur (croissant)" },
    sort: [{ field: "count" }, { field: "name" }],
  },
  {
    slug: "count-desc",
    name: { en: "Count (high→low)", de: "Stand (hoch→niedrig)", es: "Valor (mayor→menor)", fr: "Valeur (décroissant)" },
    sort: [{ field: "count", dir: "desc" }, { field: "name" }],
  },
];

/** The value a reset puts a counter back to: its starting count, held within
 *  its bounds, as Initiative's own reset does. JSONata, run on one counter. */
const STARTING_COUNT =
  "($start := initial_count; (min != null and $start < min) ? min : (max != null and $start > max) ? max : $start)";

export const tool: Tool = {
  key: "counter_group",
  name: { en: "Counters", de: "Zähler", es: "Contadores", fr: "Compteurs" },
  instance_name: { en: "Counter Group", de: "Zählergruppe", es: "Grupo de contadores", fr: "Groupe de compteurs" },
  icon: "gauge",
  fields: [{ key: "description", name: { en: "Description", de: "Beschreibung", es: "Descripción", fr: "Description" }, kind: "text" }],
  layouts: {
    lists: [
      // An initiative's counter groups, as cards: each its first four counters
      // in their colours, each its name and count, over its name, its
      // description and its tags. Its list and its tags are Initiative's own,
      // as the built-in tool's were.
      {
        kind: "grid",
        card: {
          type: "card",
          children: [
            { type: "items", props: { item: "counter", fields: ["name", "count"], limit: 4, tint: "color" } },
            field("name"),
            { type: "stack", props: { tone: "muted" }, children: [field("description")] },
            field("tags"),
          ],
        },
      },
      // Or as a table.
    ],
    // A group's page: its name and menu, its description, then its tags and
    // properties, across the top; Initiative lists its counters, and what it
    // links to and its comments follow.
    detail: {
      header: [
        titleBar,
        { type: "stack", props: { tone: "muted" }, children: [field("description")] },
        { type: "stack", props: { direction: "row", gap: "sm", wrap: true }, children: [field("tags"), { type: "properties" }] },
      ],
      main: [{ type: "relations" }, { type: "comments" }],
    },
  },
  items: [
    {
      key: "counter",
      name: { en: "Counter", de: "Zähler", es: "Contador", fr: "Compteur" },
      fields: [
        {
          key: "count",
          name: { en: "Count", de: "Stand", es: "Valor", fr: "Valeur" },
          kind: "counter",
          counter: { min: "min", max: "max", step: "step", initial: "initial_count" },
        },
        { key: "min", name: { en: "Min", de: "Min.", es: "Mínimo", fr: "Min" }, kind: "number" },
        { key: "max", name: { en: "Max", de: "Max.", es: "Máximo", fr: "Max" }, kind: "number" },
        { key: "step", name: { en: "Step", de: "Schrittweite", es: "Incremento", fr: "Pas" }, kind: "number", default: 1, required: true },
        {
          key: "initial_count",
          name: { en: "Initial value", de: "Anfangswert", es: "Valor inicial", fr: "Valeur initiale" },
          kind: "number",
          default: 0,
          required: true,
        },
        // A new counter takes a colour from Initiative's palette.
        { key: "color", name: { en: "Color", de: "Farbe", es: "Color", fr: "Couleur" }, kind: "color", default: "random" },
        {
          key: "view_mode",
          name: { en: "View mode", de: "Ansichtsmodus", es: "Modo de visualización", fr: "Mode d’affichage" },
          kind: "select",
          default: "number",
          required: true,
          // Each option is the look a counter is drawn in.
          options: [
            { value: "number", label: { en: "Number", de: "Zahl", es: "Número", fr: "Nombre" } },
            {
              value: "bar",
              label: { en: "Progress bar", de: "Fortschrittsbalken", es: "Barra de progreso", fr: "Barre de progression" },
            },
            {
              value: "clock",
              label: { en: "Segmented clock", de: "Kreis (Uhr)", es: "Reloj segmentado", fr: "Horloge segmentée" },
            },
          ],
        },
      ],
      // A counter's bounds stay in order and its step moves it.
      checks: [
        { field: "min", at_most: { field: "max" } },
        { field: "step", above: 0 },
      ],
      layouts: {
        lists: [
          // A group's counters one under another, each in its colour with its
          // name centered over its count, drawn in the counter's own look; or
          // the same cards as a grid. The two the built-in tool offered.
          { kind: "rows", card: counterCard, displays: countLook, presets: counterSorts },
          { kind: "grid", card: counterCard, displays: countLook, presets: counterSorts },
        ],
        // A counter's page, as Initiative ships it today: its name and menu
        // across the top, its count and what it links to in the middle, and
        // how it counts and its properties beside them.
        detail: {
          header: [titleBar],
          main: [field("count"), { type: "relations" }],
          side: [
            {
              type: "section",
              children: [field("color"), field("min"), field("max"), required("step"), required("initial_count"), required("view_mode")],
            },
            { type: "section", children: [{ type: "properties" }] },
          ],
        },
      },
      // A counter holds up what it is linked to until it reaches its max. One
      // with no max never finishes, so it holds nothing up.
      open_while: { field: "count", below: { field: "max" } },
    },
  ],
  actions: [
    {
      id: "reset",
      name: { en: "Reset", de: "Zurücksetzen", es: "Restablecer", fr: "Réinitialiser" },
      on: "counter",
      icon: "rotate-ccw",
      write: `{"set": {"count": item.${STARTING_COUNT}}}`,
    },
    {
      id: "reset_all",
      name: { en: "Reset All", de: "Alle zurücksetzen", es: "Restablecer todo", fr: "Tout réinitialiser" },
      on: "counter_group",
      icon: "rotate-ccw",
      confirm: {
        en: "Reset every counter in this group to its initial value?",
        de: "Jeden Zähler in dieser Gruppe auf seinen Anfangswert zurücksetzen?",
        es: "¿Restablecer cada contador de este grupo a su valor inicial?",
        fr: "Réinitialiser chaque compteur de ce groupe à sa valeur initiale ?",
      },
      write: `{"items": {"counter": [items.counter.{"id": id, "set": {"count": ${STARTING_COUNT}}}]}}`,
    },
  ],
};

export default definePlugin({
  publicId: "beyonders-studio.counters",
  // The uid Initiative's design and its tests name Counters by, so the tables
  // it converts today's counters into are the ones it has documented.
  uid: "TSJVTCM0S7GV2X",
  name: "Counters",
  // The tool block is plug-in API 11.1's, a tool plug-in's dashboards 11.2's,
  // and its rows and centered stacks 11.3's.
  minPluginApi: "11.3",
  tool,
  // Its Counter board: one counter as the headline, its progress toward the
  // goal, and the rest of its group charted. Each tile is a query over the
  // plug-in's own counters, run as whoever views the dashboard. It was
  // Initiative's bundled core.counter-board, under a uid of its own.
  dashboards: [
    {
      uid: "8V57MMR212TEY5",
      public_id: "beyonders-studio.counter-board",
      name: "Counter board",
      description: "Your counters, front and center.",
      layout: { columns: 12 },
      widgets: [
        {
          id: "w1",
          type: "stat",
          title: "The headline number",
          grid: { x: 0, y: 0, w: 4, h: 3 },
          binding: { source: "query", sql: "SELECT name, count FROM p_tsjvtcm0s7gv2x_counter ORDER BY name" },
        },
        {
          id: "w2",
          type: "progress",
          title: "Toward the goal",
          grid: { x: 4, y: 0, w: 8, h: 3 },
          binding: { source: "query", sql: "SELECT name, count, max FROM p_tsjvtcm0s7gv2x_counter ORDER BY name" },
        },
        {
          id: "w3",
          type: "chart",
          title: "The whole group",
          grid: { x: 0, y: 3, w: 12, h: 4 },
          options: { mark: "bar" },
          binding: { source: "query", sql: "SELECT name, count FROM p_tsjvtcm0s7gv2x_counter ORDER BY count DESC" },
        },
      ],
    },
  ],
  listing: {
    publisher: "beyonders-studio",
    summary: "Numbers that move: tallies, totals, scores, seats left, hit points.",
    description: [
      "Groups of named numbers that people in an initiative step up and down.",
      "",
      "Each counter keeps its own step, its own floor and ceiling, its color, and the value a reset puts it back to. Counters show as a number, a progress bar or a segmented clock. Reset one counter, or the whole group at once.",
      "",
      "A counter linked to a task holds the task up until it reaches its max. Counter groups are shared, tagged, linked, commented on, archived and exported like every other tool.",
    ].join("\n"),
    avatar: "assets/avatar.png",
    images: [
      {
        path: "assets/counters-groups.png",
        alt: "An initiative's Counters tab with two counter groups as cards, each previewing its counters in their colors: hit points as progress bars, tallies as numbers and a long rest as a segmented clock.",
      },
      {
        path: "assets/counters-group.png",
        alt: "A counter group's counters one under another in their colors, each with its name over its count between large minus and plus buttons, drawn as a progress bar, a number or a segmented clock.",
      },
      {
        path: "assets/counters-full-screen.png",
        alt: "A counter full screen: its count, 38, large in the middle, with wide minus and plus buttons along the bottom.",
      },
    ],
    version: pkg.version,
    // The first Initiative that builds a tool from a tool plug-in, and a
    // tool plug-in's dashboards.
    minAppVersion: "0.80.0",
    releaseNotes: "Counters look as they did when they were built in: a group's counters one under another, or as a grid, each in its color with its name over its count. Needs an Initiative serving plug-in API 11.3.",
  },
});
