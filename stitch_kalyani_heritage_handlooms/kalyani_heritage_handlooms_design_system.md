---
name: "Royal Heritage & Festive — Kalyani Heritage Handlooms"
description: "Warm, editorial Indian heritage luxury design system for 1-of-1 handwoven sarees and master-weaver atelier operations."
---

## Overview

**Kalyani Heritage Handlooms** embodies a "Royal Heritage & Festive" aesthetic inspired by Sabyasachi, Raw Mango, and museum textile archives. Every surface, border, and typographic pairing is calibrated to keep handwoven silk photography true-to-color while honoring centuries-old Indian weaving craft.

- **Brand Personality:** Archival, reverent, tactile, and quietly opulent.
- **Target Audience:** Discerning saree collectors, bridal patrons, and internal atelier merchandisers and master weavers.
- **Design Style:** Warm Editorial Minimalism with architectural Indian textile accents—crisp `2px–4px` corners, `1px` antique-gold hairline borders, and zero cold white (`#FFFFFF`) or SaaS drop-shadow clutter.

### Do's and Don'ts

- **Do** use Ivory Silk (`#FAF6F0`) as the primary canvas so silk photography renders true-to-color, and Sandstone Card (`#F3ECE1`) for elevated cards and filter strips.
- **Do** frame featured 3:4 saree portraits with Korvai temple-spire (`gopuram`) hairline borders, use Jharokha arch brackets in hero/product viewports, and separate editorial sections with symmetrical Mayura (peacock) or Padma (lotus) `1px` antique-gold dividers.
- **Do** apply `tabular-nums` on all `₹` INR pricing, GST breakdowns, and live `04:59` reservation countdown timers.
- **Don't** use cold stark-white (`#FFFFFF`) backgrounds, generic SaaS drop shadows, or bubbly pill buttons (`rounded-full` is restricted strictly to tiny status indicator dots).
- **Don't** render heavy clipart—keep Pulli Kolam / Rangoli watermarks at `4%–6%` opacity in `#C59B27` tucked into canvas corners.

## Colors

The palette pairs warm silk-ivory and sandstone neutrals with deep Kanjeevaram Maroon for primary actions, Temple Emerald for scarcity timers and WhatsApp concierge touchpoints, and Antique Zari Gold for hairline borders and heritage badges.

- **Primary (`kanjeevaram-maroon`):** Deep Kanjeevaram Maroon (`#5B1422`, hover `#3E0B15`) for primary CTAs, announcement ribbons, and the atelier sidebar.
- **Secondary (`temple-emerald`):** Temple Emerald (`#134E3A`) for live 5-minute reservation banners and WhatsApp bespoke concierge actions.
- **Accent (`antique-zari-gold`):** Antique Zari Gold (`#C59B27`) for `1px` hairline borders, filigree dividers, and luxury badges, with Gold Shimmer (`#DFBE6F`) for dark maroon surfaces.
- **Surfaces & Ink:** Ivory Silk (`#FAF6F0`) primary canvas, Sandstone Card (`#F3ECE1`) surface fill, Parchment Hover (`#EAE0D0`) interactive hover, Charcoal Ink (`#1F1A18`) primary text, Muted Bronze (`#6B5E55`) secondary metadata, and Archived Charcoal (`#3A322D`) for sold-archive overlays.

```yaml
colors:
  primary: "#5B1422"
  on-primary: "#FAF6F0"
  primary-hover: "#3E0B15"
  secondary: "#134E3A"
  on-secondary: "#FAF6F0"
  accent: "#C59B27"
  on-accent: "#1F1A18"
  gold-shimmer: "#DFBE6F"
  surface: "#FAF6F0"
  on-surface: "#1F1A18"
  surface-container: "#F3ECE1"
  surface-hover: "#EAE0D0"
  on-surface-variant: "#6B5E55"
  outline: "#C59B27"
  outline-subtle: "#D9CCB8"
  ivory-silk: "#FAF6F0"
  sandstone-card: "#F3ECE1"
  parchment-hover: "#EAE0D0"
  kanjeevaram-maroon: "#5B1422"
  deep-maroon: "#3E0B15"
  temple-emerald: "#134E3A"
  antique-zari-gold: "#C59B27"
  charcoal-ink: "#1F1A18"
  muted-bronze: "#6B5E55"
  archived-charcoal: "#3A322D"
  error: "#93000A"
  on-error: "#FAF6F0"
```

## Typography

**Cormorant Garamond** anchors editorial headings, saree titles, and storytelling quotes with tight letter spacing and refined serif presence. **Plus Jakarta Sans** handles all UI controls, navigation, metadata, and `tabular-nums` INR currency and countdown numerals.

```yaml
typography:
  display-lg:
    fontFamily: "Cormorant Garamond"
    fontSize: 52px
    fontWeight: 600
    lineHeight: 58px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Cormorant Garamond"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 38px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Cormorant Garamond"
    fontSize: 36px
    fontWeight: 600
    lineHeight: 42px
    letterSpacing: -0.25px
  headline-lg-mobile:
    fontFamily: "Cormorant Garamond"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Cormorant Garamond"
    fontSize: 26px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.15px
  headline-sm:
    fontFamily: "Cormorant Garamond"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.2px
  label-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.4px
  label-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.8px
```

## Layout & Spacing

Desktop storefront pages use a centered `1280px` max-width editorial grid with generous `32px` page margins and `64px` section rhythm. Product collections use a 3-column `3:4` portrait grid (`24px` gutters) on desktop, collapsing cleanly to 1–2 columns on mobile (`16px` page margins). The internal atelier portal uses a persistent `260px` Kanjeevaram Maroon left sidebar paired with a spacious Ivory Silk workspace.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 64px
  page-margin: 32px
```

## Elevation & Depth

Hierarchy relies on tonal surface stepping (`#FAF6F0` Ivory Silk → `#F3ECE1` Sandstone Card → `#EAE0D0` Parchment Hover) and crisp `1px` antique-gold (`#C59B27` or subtle `#D9CCB8`) hairline borders rather than drop shadows. Slide-over drawers and modals use a warm charcoal backdrop scrim (`#1F1A18` at `45%` opacity) with a `1px` gold border.

## Shapes

Crisp, tailored `2px–4px` corners (`rounded-sm` / `rounded`) reflect folded silk textiles and museum archival plaques. Pill-shaped buttons are forbidden; `rounded-full` is used exclusively for small status indicator dots.

```yaml
rounded:
  none: 0px
  xs: 2px
  sm: 3px
  DEFAULT: 4px
  md: 4px
  full: 9999px
```

## Motion & Micro-interaction

Motion is unhurried and tactile, echoing the drape of heavy silk. Interactive state transitions resolve in `150ms`, while slide-over cart drawers and modals enter smoothly over `280ms` with a decelerating curve. Only `transform`, `opacity`, and color properties are animated.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 280ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of Voice:** Reverent, knowledgeable, and warm—never hype-driven or generic e-commerce. Highlight loom hours, weaver cluster provenance, and zari purity.
- **Capitalisation:** Title Case for saree names, navigation items, and section headings; uppercase tracked `label-sm` for cluster metadata (`KANCHIPURAM • 18 DAYS ON LOOM`) and scarcity badges (`ONLY 1 PIECE`).
- **Terminology:** Use *1-of-1 Weave*, *Master Weaver*, *Cluster*, *Collector*, and *Sold Archive*. Never use "SKU stock", "cheap", or "flash sale".
- **Numbers & Currency:** Always format INR with Indian comma grouping and `tabular-nums` (`₹38,500`), and live reservation timers as `MM:SS` (`04:42`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Drawer** → `@components/drawer.html` — `drawer-left`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
