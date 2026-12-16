# CaseMatch design system

Judicial Navy & Gold applies to every public and authenticated CaseMatch screen. The case lifecycle, role-specific entry actions and persistent synthetic-prototype notice organize the workspace.

| Role | Light | Dark |
| --- | --- | --- |
| Application background | #F7F9FC | #0A0E1A |
| Sidebar and header | #FFFFFF | #111827 |
| Card | #FFFFFF | #151D2D |
| Primary text | #172338 | #F8FAFC |
| Secondary text | #64748B | #AAB4C5 |
| Primary action | #2563EB | #60A5FA |
| Gold accent | #A98532 | #D6B45A |
| Border | #E2E8F0 | #293548 |

## Appearance

Use the semantic variables in frontend/src/index.css. Use white text on the light theme action and navy text on the dark theme action. Reserve gold for the court mark, lifecycle and accent rules. For small gold text use --gold2, which darkens gold to #785C1E in light mode. Pair status colors with explicit text. The public and workspace headers share ThemeToggle. First visits use light mode. The cm_theme localStorage preference is restored in the document head before React renders.

## Typography and spacing

Use DM Sans with system fallbacks for controls, tables and body copy. Playfair Display with Georgia fallback distinguishes workspace and section headings. Use 12px for metadata, 14–16px for body copy, 19–22px for panel headings and fluid 30–48px dashboard titles. Space related controls by 8–12px, groups by 16–24px. Use 8px control corners, 14px panel corners and a subtle shared shadow on elevated surfaces.

## Components and layout

Use the shared Panel, Modal, Badge, Spinner and StatCard components in frontend/src/components/UI.js. Use .btn and the primary or outline variants, labeled native inputs and .data-table inside a horizontally scrollable container. Dialogs have an accessible title, keyboard focus containment and a cancel action. Use consistent outline icons beside labels and accessible names for icon-only controls.

Keep the desktop navigation at the left, the route name and utility controls in the header, and main content within 1400px. Collapse content columns on tablet and place navigation above the workspace on phones. Keep actions reachable at 375px and with enlarged text. Respect reduced motion, preserve visible keyboard focus and test both themes. Preserve backend-derived content, human approval steps, access restrictions and prototype disclosures.
## Compact layout

Single-task sign-in uses a narrow column. Registration can use two columns and demo accounts form a directory with one action per row. Keep panel headers at 10px vertical padding, table cells at 8px and consecutive fields 10–12px apart. Reserve larger gaps for distinct tasks. Keep touch controls comfortable and preserve the existing type scale.
