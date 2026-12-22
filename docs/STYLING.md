# STYLING.md — The styling rule

Applies to every style change. If a need does not fit, change this file first; do not work around it.
Token values live in `packages/ui/theme/`, visual intent in `docs/DESIGN.md`. On conflict the theme
wins: fix the wrong document in the same PR.

## 1. Rules

1. **No raw color, spacing or radius.** Use a token: `"{colors.primary}"`.
2. **Spacing is a multiple of 4.** Off the scale? Take the nearest step, never a new off-grid token.
3. **No token without a consumer.** Delete a token when its last consumer goes.
4. **One API:** `styled(element, { base })`. No `css()`, `cva()`, `cx()`, `variants` or template literals.
5. **Every interactive element has a `focus-visible` state.**
6. **No border on a component at rest.** `border` is for dividers and hover, focus or error states.

## 2. Architecture

`packages/ui` (`@taxdom/ui`) is a Panda CSS preset shared by `web`, `dashboard` and `blog`, plus
shared icons and hooks. It is not a component library.

```
packages/ui/
  preset.js                 ← baseConfig, light/dark/touch conditions
  theme/tokens.ts           ← fonts, fontSizes, sizes, radii, spacing
  theme/semantic-tokens.ts  ← all colors
  theme/keyframes.ts
  theme/utilities.ts        ← CSS property → token scale
  src/Icons, src/hooks      ← @taxdom/ui/icons, @taxdom/ui/hooks
```

`styled-system/` is generated: never edit it. Regenerate with `pnpm prepare` **from the app
directory** (at the repo root, that script only runs Husky).

## 3. Writing styles

```ts
import { styled } from "@/panda/jsx"

export const Card = styled("div", {
  base: {
    background: "{colors.elevated}",
    padding: "{spacing.md}",
    border: "1px solid transparent",
    "&:hover": { borderColor: "{colors.border}" },
  },
})
```

Third-party components work too: `styled(m.div, { base })`. Nested selectors must contain `&`. Style
props are disabled: `width` or `transition` on the JSX element is forwarded to it, not turned into CSS.

| Where | Write |
|---|---|
| Style object, keyframes, `panda.config.ts` | `"{colors.border}"`, also inside a value: `"1px solid {colors.border}"` |
| JS value (inline style, third-party prop) | `token("colors.border")` from `@/panda/tokens` |
| Canvas | `getComputedStyle(el).color`: `token()` returns `var(--…)` for colors, which a canvas cannot read |
| Astro `<style>` block (blog only) | `var(--colors-border)`, `var(--spacing-s20)` |

### Silent failures

These produce broken CSS, usually with no error:

- **Short token names.** `padding: "md"` is emitted as is. Always use the curly form.
- **Panda's default shortcuts.** No base preset is loaded, so `_hover`, `bg`, `px` and breakpoints do
  not exist. Use `"&:hover"`, `background`, `paddingInline`, `@media`. Only `_light`, `_dark` and
  `_touch` are defined.
- **Hand-written token variables outside Astro.** `var(--colors-border)` resolves to nothing on `web`
  and `dashboard`, where names are hashed. A custom property you declare yourself is fine:
  `"--accent": "{colors.primary}"`, then `var(--accent)`.
- **`token()` or `{…}` in an Astro `<style>` block.** Panda does not process `.astro` files.

Keep JS `token()` out of style objects: it inlines spacing and radii as raw pixels.

### Tints

For decorative surfaces (hover fill, focus ring), derive the tint inline:
`"color-mix(in srgb, {colors.primary} 12%, transparent)"`.

`foreground` is the only text color allowed on a light tint like this one. For colored text, use a
status pair such as `infoFg` on `infoBg`: `primary` on its own tint fails contrast in light mode.

## 4. Files

Styles go in `Button.styled.tsx`, next to `Button.tsx`. The logic file holds no styling and only
passes `data-*` attributes.

## 5. Variants

```tsx
'&[data-variant="danger"]': { background: "{colors.errorBg}", color: "{colors.errorFg}" }

<ButtonStyled data-variant={variant} />
```

Reuse an existing attribute name (`data-variant`, `data-active`, `data-selected`, `data-status`…)
before adding one. When two attribute selectors of equal specificity both match, source order does not
decide which wins: nest one inside the other.

## 6. Tokens

### Colors (22, all light/dark aware)

| Token | Use |
|---|---|
| `foreground` | Default text |
| `textMuted` | Secondary text, placeholders. Never use `border` or `elevated` as text |
| `background` | Page |
| `elevated` | Cards, sidebars, inputs |
| `border` | Dividers, interaction outlines |
| `shadow`, `overlay` | Box shadows, modal scrims |
| `primary` | Actions, links, focus |
| `primaryHover` | Emphasized figures in simulator results, VAT in the dashboard tax bar |
| `successFg/Bg`, `warningFg/Bg`, `errorFg/Bg`, `infoFg/Bg` | Status. Never mix two statuses in a pair |
| `accentGreen`, `accentCyan`, `accentViolet`, `accentPink`, `accentOrange` | Categories: diagram nodes, tool icons, chart series. Never a status |

- `elevated` barely stands out from `background` in either mode: separate cards with spacing.
- Never convey a status by its tint alone; add an icon or a label.
- There is no blue accent, because it would be confused with `primary`.

Changing a color means re-checking these contrasts in both modes:

| Pair | Minimum |
|---|---|
| `foreground`, `textMuted`, `primary`, `primaryHover` on `background` and `elevated` | 4.5:1 |
| `background` on `primary`, each `<status>Fg` on its `<status>Bg` | 4.5:1 |
| accents, `border` on `background` and `elevated` | 3:1 |

### Scales

| Scale | Tokens |
|---|---|
| `spacing` | `xs` 4, `sm` 8, `s12` 12, `md` 16, `s20` 20, `lg` 24, `xl` 32 (px) |
| `radii` | `sm` 4px skeletons, `md` 8px buttons and inputs, `lg` 12px cards and modals, `full` pills and avatars |
| `fontSizes` | `headline-lg` 24px, `headline-md` 18px, `body-md` 16px, `body-sm` 14px, `label-md` 12px (defined in rem) |
| `fonts` | `nativeFont` for all text; `rowdies` only for the wordmark, blog search and simulator headline figures |
| `sizes` | `navbarHeight` 95px, `maxWidth` 2400px, `toolIcon` 48px |
| keyframes | `fadeIn`, `popIn`, `rotate`, `spin`, `pulse`, `highlightPulse`, `skeleton`, `skeleton-shimmer` |

## 7. Dark mode

Automatic through color tokens. Needing `_dark` usually means a token is missing or misused.

## 8. Responsive

Use `"@media (width < 768px)"` keys inside `base`, and `clamp()` for fluid sizes. For anything tied to
the floating mobile tab bar, use `_touch` (narrow viewports and touch devices) instead of a query.

## 9. Before merging

Check light **and** dark mode, then run `typecheck` and `lint` for the affected apps. Nothing enforces
the rules above automatically, so grep the diff for hex values and run:

```bash
# color tokens used in code: each must exist in semantic-tokens.ts
grep -rhoE '(\{|token(\.var)?\(["'"'"']?)colors\.[a-zA-Z0-9]+' apps/*/src \
  | sed -E 's/.*colors\.//' | sort -u

# raw spacing and radii (known backlog: 173)
grep -rnE '^\s*(gap|padding|margin|borderRadius): "[^"]*[0-9]+px' apps/*/src \
  --include='*.tsx' | grep -v '{'
```

Existing code still breaks some of these rules: do not copy it as a precedent.

`pnpm design:lint` validates `docs/DESIGN.md`. The Panda MCP server shows the resolved theme, but it
runs in `apps/web`: a token it reports as unused may still be used by `dashboard` or `blog`.
