---
name: Hold'em Trainer
description: A quiet private card room at night, with a calm coach beside the Table.
colors:
  room: "#0D1311"
  room-2: "#131B18"
  room-3: "#1A2420"
  room-4: "#233029"
  felt: "#1C4434"
  felt-deep: "#12301F"
  felt-light: "#2A5C47"
  rail: "#17110D"
  rail-edge: "#3A2C22"
  ivory: "#ECE7DC"
  card-paper: "#FBF9F4"
  mute: "#A3ADA7"
  faint: "#6F7A74"
  sage: "#9BCDB4"
  sage-deep: "#2C4A3D"
  clay: "#E39B7B"
  suit-hearts: "#C8352B"
  suit-diamonds: "#2F63C6"
  suit-clubs: "#23824A"
  suit-spades: "#16191A"
typography:
  display:
    fontFamily: "Manrope Variable, Manrope, system-ui, sans-serif"
    fontSize: "clamp(40px, 7vw, 76px)"
    fontWeight: 800
    lineHeight: 0.95
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Manrope Variable, Manrope, system-ui, sans-serif"
    fontSize: "clamp(32px, 5vw, 48px)"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Manrope Variable, Manrope, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 800
    letterSpacing: "-0.01em"
  lead:
    fontFamily: "Manrope Variable, Manrope, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.625
  body:
    fontFamily: "Manrope Variable, Manrope, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.625
  figure:
    fontFamily: "Manrope Variable, Manrope, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 700
    fontFeature: "'tnum' 1, 'cv11' 1"
  label:
    fontFamily: "Manrope Variable, Manrope, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
rounded:
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  full: "9999px"
spacing:
  hairline-gap: "6px"
  control-gap: "8px"
  gutter: "20px"
  gutter-wide: "32px"
  section: "24px"
components:
  button-primary:
    backgroundColor: "{colors.ivory}"
    textColor: "{colors.room}"
    typography: "{typography.figure}"
    rounded: "{rounded.xl}"
    padding: "0 20px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "#FFFFFF"
    textColor: "{colors.room}"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.ivory}"
    rounded: "{rounded.xl}"
    padding: "0 20px"
    height: "48px"
  button-raise:
    backgroundColor: "transparent"
    textColor: "{colors.sage}"
    rounded: "{rounded.xl}"
    padding: "0 20px"
    height: "48px"
  button-raise-hover:
    backgroundColor: "{colors.sage}"
    textColor: "{colors.room}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.mute}"
    rounded: "{rounded.xl}"
    padding: "0 12px"
    height: "48px"
  button-ghost-hover:
    textColor: "{colors.ivory}"
  sizing-preset:
    backgroundColor: "transparent"
    textColor: "{colors.mute}"
    rounded: "{rounded.lg}"
    height: "36px"
  seat-pill:
    backgroundColor: "{colors.room}"
    textColor: "{colors.ivory}"
    rounded: "{rounded.full}"
    padding: "4px 12px 4px 4px"
  seat-pill-active:
    backgroundColor: "{colors.ivory}"
    textColor: "{colors.room}"
    rounded: "{rounded.full}"
  dealer-button:
    backgroundColor: "{colors.ivory}"
    textColor: "{colors.room}"
    rounded: "{rounded.full}"
    size: "24px"
  playing-card-face:
    backgroundColor: "{colors.card-paper}"
    rounded: "7% / 5%"
  playing-card-back:
    backgroundColor: "{colors.felt-deep}"
    rounded: "7% / 5%"
  coach-column:
    backgroundColor: "{colors.room-2}"
    textColor: "{colors.ivory}"
    padding: "24px"
    width: "340px"
  inset-panel:
    backgroundColor: "{colors.room-3}"
    rounded: "{rounded.xl}"
    padding: "16px 20px"
  dialog:
    backgroundColor: "{colors.room-2}"
    rounded: "{rounded.2xl}"
    padding: "28px"
---

# Design System: Hold'em Trainer

## Overview

**Creative North Star: "The Private Card Room at Night"**

A small, well-made card room after dark: near-black green walls, one table lit by a soft pool of light overhead, a leather rail with a single fine highlight, and a calm coach sitting beside you. The arrangement is the familiar one every poker player knows (oval felt, seats around it, an action bar under it), executed with its own materials instead of borrowed casino trappings. Nothing on screen raises its voice except the seat whose turn it is.

Depth belongs to real objects: playing cards, chip stacks, the rail, the dealer button. Everything that is interface rather than object (headers, the Coaching column, the action bar, lesson pages) is flat, divided by ivory hairlines at low opacity, and set in one typeface. Ivory is the one bright material in the room; sage is the coach's calm second voice. Density is moderate: the Table gets all the height it can, and Coaching is read in the margin, not over the felt.

The system refuses casino glamour (gold trim, neon, glitter, chip-shower celebrations) and the generic dark-navy app with gradient buttons. The interface is polished and restrained so that a beginner's attention goes to the Hand.

**Key Characteristics:**
- Near-black green room, felt lit from one overhead pool, dark leather rail with a fine ivory highlight line; no gold anywhere.
- Ivory is reserved for the bright objects: card faces, the primary action, the dealer button, the active seat.
- Sage speaks for Coaching and guidance; clay is the only warm warning tone.
- Manrope throughout, heavy weights for numbers and names, tabular figures for every amount.
- Objects cast shadows; chrome is flat with hairlines.
- Motion follows physical paths: cards deal from the button and flip, chips glide into the pot, the active seat's ring drains.

## Colors

A dark, low-chroma green world where one warm ivory and one cool sage carry all emphasis.

### Primary
- **Card-Room Ivory** (ivory): the bright material. Fill of the primary button, the active seat pill, the dealer button, chip inlays, and the hairline color at 10 to 25 percent opacity everywhere in the chrome. Text color on the room.
- **Card Paper** (card-paper): the face of a playing card only; a touch warmer and lighter than ivory so cards read as paper, not UI.

### Secondary
- **Coach Sage** (sage): the coach's voice. Suggested actions in Coaching, the Raise/Bet button outline, your own seat badge, progress bars, completed-lesson marks, Tip callouts, tutorial highlight rings, focus outlines and text selection.
- **Deep Sage** (sage-deep): scrollbar thumbs; a quiet surface version of sage.

### Tertiary
- **Clay** (clay): the single warm alert. Warning callouts in lessons and a wrong answer in the Interactive Tutorial. Never used for decoration.

### Neutral
- **Night Room** (room): the page and app background; also text on ivory and the clock stroke on the active seat.
- **Room 2** (room-2): raised chrome planes: action bar, Coaching column, Coaching sheet, dialogs.
- **Room 3** (room-3): inset panels inside chrome: the pot-odds sum, tutorial feedback, lesson step numbers.
- **Room 4** (room-4): position badge on other players' seats.
- **Felt** (felt), **Felt Deep** (felt-deep), **Felt Light** (felt-light): the three stops of the lit felt (light at the pool's centre, deep at the rail). Felt Deep is also the card back; Felt Light fills chip discs and phone bet badges.
- **Rail** (rail) with **Rail Edge** (rail-edge): the leather rail and its outer ring.
- **Mute** (mute): secondary text, labels, inactive icons, quiet buttons.
- **Faint** (faint): tertiary text (draw odds, chart notes) and resting arrows in list rows.

### Suits
- **Four-color deck** (suit-hearts, suit-diamonds, suit-clubs, suit-spades): suit colors appear only on card faces, always paired with the drawn suit symbol.

### Named Rules
**The One Bright Material Rule.** Ivory fills only the objects a player should look at: cards, the primary action, the dealer button and the active seat. Any other surface stays in the room family.

**The Coach's Voice Rule.** Sage marks guidance and your own place at the Table (Coaching, your seat, progress, focus). It is not a decorative accent and never fills large surfaces.

**The Suit-Plus-Symbol Rule.** A suit is never conveyed by color alone; the suit glyph always accompanies its color.

## Typography

**Display Font:** Manrope Variable (with Manrope, system-ui, sans-serif)
**Body Font:** Manrope Variable (same stack)

**Character:** One geometric-humanist sans used at two temperatures: extra-bold and tightly tracked for names, titles and amounts; regular with generous leading for Coaching and lessons. Tabular figures and the alternate "1" (`'tnum' 1, 'cv11' 1`) are set globally so stacks and pots never jitter.

### Hierarchy
- **Display** (800, clamp(40px, 7vw, 76px), 0.95): the menu wordmark only.
- **Headline** (800, clamp(32px, 5vw, 48px), 1.02): index page titles (Tutorial, Interactive Tutorial). Lesson titles step down to clamp(28px, 4.4vw, 42px) at 1.05; the game-over dialog uses 28px.
- **Title** (800, 19px, -0.01em): lesson section heads and menu list titles (700 there). Header titles use 15px 800.
- **Lead** (400, 17px, relaxed): intro lines and the coach's main sentence (snug leading there), capped near 34 to 56ch.
- **Body** (400, 14px, relaxed): Coaching explanations and the action log; lesson prose runs 15 to 16px at up to 1.7 leading inside a 68ch column.
- **Figure** (700 to 800, 15px, tabular): every chip amount, pot, odds and stack; 12 to 17px depending on placement.
- **Label** (600, 12px, mute, sentence case): group labels such as Play, Learn, Pot odds, Position, This hand.

### Named Rules
**The Tabular Money Rule.** Every amount, percentage and count is set with tabular figures and a bold weight. Money is never set in a light weight.

**The Sentence-Case Label Rule.** Labels are small, semibold and sentence case; they name the group that follows. No uppercase tracking, no decorative lead-ins above headings.

## Layout

The Table is the composition. On wide viewports (at least 640px and wider than 9:10) the table is a 16:10 oval sized to the larger of the available width or height; on tall viewports it becomes a 10:14 oval and seats re-place themselves (side seats move in, lower seats move up) to clear your cards and the screen edge. Seat, bet and button positions are computed on an ellipse in percent of the table box, and table children size with container query units so everything scales together.

Desktop (1024px and up): a 56px header, then the Table filling the height beside a 340px Coaching column, with the action bar spanning the full width below (content capped at 1100px; sizing presets 420px wide on the left, three decisions on the right). Phones and tablets: the Coaching column collapses into a one-line note pinned above the action bar that opens into a sheet (up to 62dvh); the raise sizing controls appear only after the first tap on Raise.

Reading surfaces use a 760px centred column for indexes and a 68ch lesson column beside a 280px sticky lesson list on desktop. Page gutters are 20px, 32px from 640px. Touch targets are at least 44px; decision buttons are 48px; list rows 64 to 72px. Safe-area insets pad the bottom of the action bar.

**The Table-First Rule.** The Table takes all remaining height; chrome is kept to a single header row and the action bar so nothing crowds the felt.

## Elevation & Depth

A hybrid: physical objects carry real shadow and the room around them is flat. Chrome planes separate by tone (room, room-2, room-3) and by ivory hairlines at 10 percent opacity. Floating layers that sit above the Table (the Coaching sheet, the hand-result note, dialogs) use the deep lift shadow; the active seat lifts the same way because it is the one thing that should stand out.

### Shadow Vocabulary
- **Card** (`0 1px 0 rgba(0,0,0,0.25), 0 6px 14px -6px rgba(0,0,0,0.55)`): playing cards and the dealer button.
- **Lift** (`0 18px 40px -18px rgba(0,0,0,0.7)`): the rail, the active seat pill, the Coaching sheet, the hand-result note and dialogs.
- **Felt well** (`inset 0 2px 18px rgba(0,0,0,0.55)`): the felt sitting inside the rail.
- **Chip** (`0 1px 2px rgba(0,0,0,0.6)`): each chip disc in a stack.

### Named Rules
**The Real Objects Rule.** Shadows belong to things you could pick up (cards, chips, button, rail) and to layers floating over the Table. Bars, columns, rows and buttons at rest are flat.

**The One Pool of Light Rule.** The felt is lit by one radial pool (felt-light at the centre through felt to felt-deep at the rail, centred slightly above middle). Gradients are reserved for materials like this and the card-back weave, never for buttons or chrome.

## Shapes

Soft but not bubbly. Interactive controls use a 12px radius; small controls (steppers, sizing presets, callout insets) use 8px; sheets and dialogs 16px. Seats, chips, bet badges, the dealer button and step numbers are full pills or circles. Cards keep a proportional 5:7 silhouette with a 7%/5% elliptical corner so they read as real cards at every size. The table and rail are true ellipses. Empty board slots are dashed ivory outlines at 15 percent.

## Components

### Buttons
Calm, large and thumb-sized; color carries meaning rather than decoration.
- **Shape:** 12px radius, 48px minimum height, 20px side padding, 15px bold label; icons 18 to 20px with an 8px gap.
- **Primary (ivory):** ivory fill, room text; hover goes to pure white. Used for the main safe action (Check / Call) and for "next" moves in lessons. One per decision group.
- **Raise (sage outline):** sage text with a sage border at 60 percent; hover fills sage with room text. The aggressive action in the action bar and the Interactive Tutorial.
- **Quiet:** transparent with an ivory border at 20 percent, ivory text; hover raises the border to 45 percent and adds a 5 percent ivory wash. Fold, New hand, Pause, Previous.
- **Ghost:** no border, mute text; hover brings ivory text and a 5 percent ivory wash. Back to menu, Restart.
- **States:** press scales to 0.98 over 150ms ease-out; disabled drops to 40 percent opacity with a not-allowed cursor; focus shows a 2px sage outline offset 2px.

### Action Bar
Room-2 at 95 percent with backdrop blur and a top hairline. Three equal decision buttons (Fold quiet, Check/Call primary, Bet/Raise sage). Raise sizing: minus and plus steppers (44px squares, mute icons), an ivory-accented range slider, and four presets (Min, half pot, Pot, All-in) as 36px hairline-ringed tiles in mute text. When it is not your turn, a polite live line in mute text says who the Table is waiting for.

### Seats
- **At rest:** a room pill at 90 percent with a 10 percent ivory ring: a circular position badge (room-4, or sage for your own seat) followed by the stack in 12 to 13px extra-bold tabular figures. Your seat adds "You" above the stack.
- **Active:** the pill turns ivory with room text and the lift shadow, and a 2.5px room-colored ring around the badge drains clockwise as the Action Clock.
- **Folded / out:** 40 and 25 percent opacity respectively.
- **Hole cards** sit above the pill, overlapping and fanned by 6 degrees for opponents, side by side and larger for you.

### Playing Cards
Card paper with a faint dark ring; rank in extra-bold at the top left with a small suit beneath, a large suit at the lower right, all in the four-color suit set. Card backs are felt-deep with an inset ivory hairline frame and a fine diagonal weave. Four sizes (seat, board, hero, show) scale fluidly by viewport.

### Chips and Bets
Chip discs are felt-light with a dashed ivory edge and an ivory inlay, stacked one to three high by amount, followed by a room pill with the amount in bold tabular figures. On phones the bet shows as a small felt-light badge hanging under the seat instead.

### Coaching
- **Column (desktop):** room-2, left hairline, 24px padding, fading out at the bottom. The coach's sentence leads at 17px with the suggested move in extra-bold sage, a mute reason below, then figure rows (label left in mute, value right bold tabular) separated by hairlines.
- **Sections:** sentence-case labels; the pot-odds sum sits in a room-3 inset panel with the result in sage.
- **Sheet (phones):** a 48px row reading "Coach" plus the suggested move in sage, expanding upward into a 16px-cornered room-2 sheet over a 50 percent black scrim.
- **Log:** Street names as small bold dividers; coach notes in sage at 90 percent under each entry.

### Lists and Navigation
Menu, lesson and tutorial indexes are hairline-divided rows (64 to 72px) with a bold title, a mute description and a faint arrow that shifts 4px right and turns sage on hover. Headers are a single 56px row: ghost back button, title and a mute sub-line, actions on the right. Progress is a 2 to 3px sage bar on an ivory 10 percent track.

### Callouts and Feedback
Lesson callouts are room-3 panels at 12px radius with a colored icon-and-label line (Tip sage, Warning clay, Example ivory). Interactive Tutorial feedback uses the same panel, headed in sage when right and clay when wrong. Tutorial highlights use a 2px sage ring offset 4px from the felt.

### Dialogs and Table Notes
Room-2 (dialog) or room at 95 percent (hand-result note on the felt), 16px radius, ivory ring at 10 to 15 percent, lift shadow, rising in. Dialogs sit over a 70 percent black scrim and stack primary, quiet and ghost buttons.

### Motion
Cards slide from the dealer button and flip edge-on at about 72 percent of a 520ms expo-out curve, staggered 45ms per card (90ms on the board). Chips glide into the pot over 480ms when a Street ends. Notes and sheets rise 8px over 360ms. The Action Clock drains linearly over its real duration. Reduced motion collapses all of it to an instant change.

## Do's and Don'ts

### Do:
- **Do** keep ivory for cards, the primary action, the dealer button and the active seat only.
- **Do** set every amount in bold tabular figures, including inside buttons (Call $150, Raise $300).
- **Do** let the active seat be the loudest thing on screen: ivory pill, lift shadow, draining clock ring.
- **Do** give real objects shadows and keep chrome flat with ivory hairlines at 10 percent.
- **Do** reuse the Table, seat, card and chip components for Multiplayer Tables; Multiplayer should look like the same room.
- **Do** drive the Action Clock from its real duration (the `--clock` duration) on every seat that has one, including your own, so the ring shows the true time left.
- **Do** show Coaching after the fact in a Hand Review using the same sage voice and figure rows, never live at a Multiplayer Table.
- **Do** keep touch targets at 44px or more and decision buttons at 48px.
- **Do** pair every suit color with its symbol.

### Don't:
- **Don't** use gold, neon, glitter, chip showers or other casino glamour.
- **Don't** use gradient buttons or gradients on chrome; gradients belong to the felt light pool and card-back weave.
- **Don't** add uppercase tracked kickers or eyebrow lines above headings; labels are sentence case and name a group.
- **Don't** spread sage across large surfaces or use it decoratively; it is the coach's voice.
- **Don't** use clay for anything but warnings and wrong answers.
- **Don't** borrow another poker brand's colors, card art or table look.
