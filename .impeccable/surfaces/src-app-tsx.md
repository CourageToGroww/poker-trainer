---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: []
---

# Surface brief: Poker Trainer app (all screens)

Scope: whole app (menu, Tutorial, Interactive Tutorial, Practice and Full Game table, Multiplayer Lobby and table to follow). Mode: Operate (table), Read (lessons).

Audience and job: beginners learning Hold'em by playing; phone and desktop equal. Coaching lives as margin notes beside the table (bottom sheet on phones). Must keep: lesson and tutorial text word for word, four-color deck, bot behavior and timing, menu structure (plus Multiplayer). Must avoid: casino glitz, generic SaaS dashboard, childish or gamified devices.

## Direction contract

THESIS: A poker table that feels like a quiet, well-made private card room at night, where a calm coach sits beside you. The familiar arrangement (oval felt, seats around it, action bar) executed with our own identity; refuses casino glamour and the generic dark-navy app with gradient buttons.

OWN-WORLD: Near-black green room (#0D1311), deep felt (#1C4434) lit by one soft overhead pool of light, a dark leather rail with a single fine highlight line, no gold. Ivory (#ECE7DC) is the one bright material: cards, the primary action, the dealer button. Coaching speaks in one calm sage voice (#9BCDB4). Manrope throughout with tabular figures for every amount. Four-color deck kept. Depth from real objects only: card edges, chip stacks, rail; flat UI chrome with hairlines.

STORY: The beginner sees the table, acts with large thumb-friendly controls, and reads why in the coach panel beside the table (bottom sheet on phones). Nothing shouts except whose turn it is.

FIRST VIEWPORT: Desktop: table centred and filling the height left of a 340px coach column; action bar spans under the table with Fold / Call / Raise and sizing presets; pot and board in the table centre. Phone portrait: table becomes a tall oval filling the screen above a pinned action bar; the coach collapses to a one-line note above the buttons that expands to a sheet.

FORM: Category standard (canon), taken by the user; seed key cfd4deea.

SIGNATURE INTERACTION: the active seat carries an ivory ring that drains as an action-clock arc; dealt cards slide from the dealer button and flip; chips glide into the pot at the end of each Street.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
