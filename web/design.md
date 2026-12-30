# SANTRACK Design System

Standard visual rules for SANTRACK's web UI (`web/`). Follow these guidelines for all new and refactored pages and components.

---

## 1. Surfaces & Layout Chrome

| Surface | Class / Value | Notes |
| --- | --- | --- |
| **Header (`TopBar`)** | `bg-white border-b border-gray-200` | Sticky `h-[52px]` top bar; no tinted green backgrounds. |
| **Main content** | `bg-white` | Clean white canvas inside `AppShell` and `body`. |
| **Sidebar** | `bg-gray-50/80 border-r border-gray-200 w-[248px]` | Fixed `248px` desktop width (`md:ml-[248px]` offset in `AppShell`). Matches the outer frame gray. |
| **Frame outer container** | `bg-gray-50/80 border border-gray-200 rounded-xl p-1.5 shadow-2xs` | Required concentric outer frame for `StatCards`, grouped settings sections, accordions, and other multi-panel surfaces. |
| **Frame inner panel** | `bg-white border border-gray-200 rounded-[8px]` | Sits snugly inside the outer frame with tight `6px` spacing. Keep the inner panel visibly distinct; do not flatten framed surfaces into a single border or an unframed white block. |
| **All borders & dividers** | `border-gray-200` / `divide-gray-200` (`#e5e7eb`) | Mapped globally to `--color-outline-variant` and `--color-surface-container-highest` in `web/src/app/globals.css`. |

**Surface token rule:** `--color-background`, `--color-surface`, and `--color-surface-bright` are white (`#ffffff`). Container surfaces use neutral grays (`#f9fafb`, `#f3f4f6`, `#e5e7eb`). Do not use green-tinted surface values; green is reserved for brand and semantic accent colors.

**Frame rule:** When a page groups multiple sections or controls into one surface, wrap the content in the outer frame and place the sections inside a rounded, bordered white inner panel. Apply the outer shell and inner panel as a pair. Internal section separators stay gray and do not replace the two-layer frame.

> **Important:** Do **not** rely on undefined semantic tokens like `bg-accent`, `text-foreground`, `bg-popover`, or `ring-foreground/10` — in Tailwind v4 they fall back to `currentColor` (solid dark text color) or produce missing hover states. Use explicit theme tokens from `globals.css` or standard Tailwind utilities (`gray-*`, `white`, `emerald-*`, `rose-*`, `amber-*`, `red-*`).

---

## 2. Universal Typography Scale

Aligned globally in `web/src/app/globals.css` to match `StatCards` across the entire system (`Inter`, base `body` `14px / 20px`).

| Token | Size / Line-Height | Weight | Usage |
| --- | --- | --- | --- |
| `--text-display-lg` | `28px / 32px` | `700` | KPI & hero metric values (`tabular-nums`, tight tracking) |
| `--text-headline-xl` | `24px / 32px` | `600` | Page titles |
| `--text-headline-xl-mobile` | `20px / 28px` | `600` | Mobile page titles |
| `--text-headline-lg` | `16px / 24px` | `600` | Card & section titles (`text-base`) |
| `--text-body-md` | `14px / 20px` | `400–500` | Default body copy, metric labels, sidebar links (`text-sm`) |
| `--text-body-sm` | `13px / 18px` | `400` | Compact table & secondary copy |
| `--text-label-md` | `12px / 16px` | `500` | Captions, descriptions, trend badges, footers (`text-xs`) |

---

## 3. Sidebar Navigation (`Sidebar.tsx`)

- **Width:** `w-[248px]`, header `h-[52px] px-5`, brand title `text-xl font-semibold text-primary`, subtitle `text-xs text-gray-500`.
- **Scroll area:** `px-4 py-3 flex flex-col gap-[10px]`, item lists `gap-1`.
- **Group titles:** `px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-500` (left-aligned with icon left edges).
- **Nav items:** `flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-sm`.
  - **Icons:** Material Symbols `size={16} shrink-0`.
  - **Active:** `bg-white text-primary font-semibold shadow-xs ring-1 ring-gray-200/80`, icon `text-primary` filled.
  - **Idle:** `font-medium text-gray-700 hover:bg-gray-200/70 hover:text-gray-900`, icon `text-gray-500`.
- **Footer:** `mt-auto border-t border-gray-200 p-3`, matching item sizing for `Log Out`.

---

## 4. Concentric Frame Stat Cards (`StatCards.tsx`)

Use `StatCards` (`web/src/components/StatCards.tsx`) for KPI snapshots and grouped metric rows:

- **Outer shell:** `rounded-xl border border-gray-200 bg-gray-50/80 p-1.5 shadow-2xs` (dark mode: `dark:border-zinc-800 dark:bg-zinc-950`).
- **Header row:** `flex flex-wrap items-center justify-between gap-3 px-3 pt-2 pb-2.5`.
  - `title`: `text-base font-semibold tracking-tight`
  - `description`: `text-xs text-on-surface-variant`
  - `action`: right-aligned outline `Button` (e.g. `Generate report` with `RefreshCw`)
- **Inner grid panel:** `overflow-hidden rounded-[8px] border border-gray-200 bg-gray-200`, responsive columns that follow the number of metrics (up to four): one metric uses one column, two use two, three use three on wide screens, and four or more use four. On small screens, use one column; on medium screens, use up to two. Use 1px `gray-200` hairline dividers (no empty placeholder cells or stray outer edges).
- **Metric cells:** every populated and loading cell uses an explicit `bg-white` surface; the gray grid background is visible only in the 1px dividers. Empty state is also white with a gray border.
- **Each metric cell:** `px-4 py-3.5 flex flex-col gap-2.5`.
  - Top: `label` (`text-sm font-semibold`) + optional `description` (`text-xs text-on-surface-variant`)
  - Middle: `value` (`text-[28px] leading-none font-bold tracking-tight tabular-nums`) + optional ReUI `Badge` trend pill (`radius="full"`, `ArrowUp`/`ArrowDown`/`Minus`)
  - Bottom: optional `comparison` (`{ label: "Last month", value: "$806K" }`) or custom `footer`
- **Trend pill tones:** `direction` (`up`/`down`/`flat`) is **independent** of `tone` (`positive`/`negative`/`warning`/`neutral`):
  - `positive`: emerald tint (`border-emerald-500/30 bg-emerald-500/10 text-emerald-700`)
  - `negative`: rose tint (`border-rose-500/30 bg-rose-500/10 text-rose-700`)
  - `warning`: amber tint (`border-amber-500/30 bg-amber-500/10 text-amber-700`)
  - `neutral`: muted gray (`border-outline-variant bg-surface-container-low text-on-surface-variant`)

---

## 5. Dropdown Menus (`ui/dropdown-menu.tsx` & `TopBar.tsx`)

- **Container:** `bg-white text-on-surface rounded-lg shadow-md border border-gray-200` (`ring-1 ring-gray-200` default, no black border ring).
- **Separators:** `bg-gray-200`.
- **Labels:** `px-2.5 py-1.5 text-xs font-medium text-gray-500`.
- **Items:** `cursor-pointer gap-2 rounded-md px-2.5 py-1.5 text-sm text-gray-700 transition-colors hover:bg-gray-100 hover:text-gray-900 focus:bg-gray-100 focus:text-gray-900`.
- **Destructive items (e.g. Sign out):** `text-red-600 hover:bg-red-50 hover:text-red-700 focus:bg-red-50 focus:text-red-700` with matching red icon.
- **TopBar user menu:** Avatar-only dropdown trigger (no `+ New` button or extra divider).

### Select controls (`ui/select.tsx`)

- Select triggers respond to hover and open state with primary-colored border/surface feedback; rotate the chevron while open.
- Select options respond to pointer hover and keyboard highlight with primary-colored text/surface feedback and a subtle horizontal shift. Keep selected options identifiable and honor reduced-motion preferences.
- Keep the popup opaque white with a gray border and shadow so options remain readable over page content.

### Required fields

- Mark required fields with a red `*` using the semantic `text-error` token. Keep the marker in the field label and do not color the full label red.

---

## 6. Tables

- Prefer the installed ReUI `Table` primitives (`web/src/components/ui/table.tsx`) and the `c-table-11` pattern (`web/src/components/examples/c-table-11.tsx`) with shared `StatusBadge` pills and row action `DropdownMenu`.
- Use `gray-200` row dividers and `13px–14px` body sizing matching the universal typography scale.
- Shared data tables use a rounded outer frame and a distinct inner table surface: `overflow-hidden rounded-lg border border-gray-200 bg-white`. Keep the header, rows, empty state, and pagination inside this bordered surface.
- Every row action must show clear hover and keyboard-focus feedback. Icon-only actions need a visible hover surface and icon-color change, plus a visible focus ring; a cursor change or tooltip alone is not enough. Use `transition-colors` for the color feedback and keep destructive actions on destructive semantic tokens.
- Route destructive actions through the shared `HoldToDelete` component. Its `AlertDialog` explains the consequence, then requires a 1.2-second hold; early release cancels. A red fill travels left to right beneath the `Hold to {action}` label and drains back on early release. Keyboard and assistive-technology activation is supported after the dialog opens. Do not use `window.confirm` or add page-specific delete dialogs.
- Reveal the label in white only as the fill reaches each part of the text. Keep the confirm control's frame and focus treatment on destructive semantic tokens.

### Status badges

- Use the shared `StatusBadge` for persisted status, priority, and severity values.
- Height `22px`, `6px` radius, `7px` left and `8px` right padding.
- Use a `6px` semantic dot and a `6px` gap before the label. Keep status meaning in the semantic badge variant.

## 7. Notifications

- Use the shared Sonner toaster from the root layout, positioned at the top right.
- All toast event types use a white surface, on-surface text, and a gray border. Keep semantic icons and accents, but do not tint the toast background by event type.

## 8. Immediate UI Feedback for Mutations

- Every user-triggered mutation should produce an immediate visible response. Do not leave the interface unchanged while waiting for the server round trip.
- Use optimistic UI for predictable writes: update the affected control, row, count, or panel immediately, then reconcile with the server response.
- With TanStack Query, cancel relevant in-flight queries, snapshot the previous cache value, apply the optimistic value, roll back on failure, and invalidate or refresh on settlement. For server-rendered data without a query cache, use local optimistic state with the same rollback behavior.
- Keep the rest of the page interactive. Show pending state on the affected control or item; disable only actions that could submit duplicates or create conflicting writes.
- On success, keep the optimistic value and show the normal success feedback when the action needs confirmation. On failure, restore the prior value and show a clear error with Sonner or inline form feedback.
- Optimistic state is presentation only; authorization and final persisted state always come from the server. For outcomes that cannot be predicted safely, show an immediate pending state and reconcile as soon as the response arrives instead of implying success.
- Apply this rule across the product, including platform administration, workspace settings, forms, tables, module access, and business workflows. Do not implement it only for one page or feature.
