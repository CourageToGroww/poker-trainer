# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Beginners to Texas Hold'em: people who barely know the rules and want to learn the game from scratch, then practice without risking money. They come back to play with friends once they feel confident.

## Product Purpose

Teach Texas Hold'em by playing it. Success is a beginner who can explain why they folded, called or raised a hand: position, hand strength and pot odds, in their own words.

## Positioning

Coaching while you play. Every decision in Practice is explained in plain language at the moment it is made, inside a real hand, not in a separate quiz. Multiplayer keeps that learning loop through a Hand Review after each Hand instead of live advice.

## Operating Context

- Used equally on phones (short sessions, often portrait) and laptops/desktops (longer study sessions). Both are first-class.
- Modes: Tutorial (reading lessons), Interactive Tutorial (guided hands), Practice (single hands or play to the last stack against bots, with live Coaching), Multiplayer (Lobby, public or private Tables, play money).
- Static frontend on GitHub Pages; Multiplayer Tables run on Cloudflare Durable Objects.

## Capabilities and Constraints

- Play money only. No real money, no purchases, no accounts in v1 (nickname plus browser token).
- Coaching (pot odds, position strategy, suggested action) is live in Practice and review-only in Multiplayer.
- Domain vocabulary is defined in CONTEXT.md (Table, Hand, Session, Street, Coaching, Hand Review, and so on).
- Must work from 320px phones up to 2560px displays.

## Evidence on Hand

- Lesson content and interactive tutorial stages exist in src/App.tsx (TUTORIAL_LESSONS, INTERACTIVE_STAGES).
- No testimonials, user counts, ratings or win-rate claims exist. Do not invent them.

## Product Principles

1. Explain the why: every suggestion names its reason (position, odds, hand strength) in beginner words.
2. Learn inside real hands; lessons serve play, not the other way round.
3. Never feel like a casino: no money, no pressure, no gambling bait.
4. Fair Multiplayer: nobody gets live help against other people.
5. Phone and desktop are equally good.

## Accessibility & Inclusion

- Suit must never be shown by color alone (red/black and four-color decks both need the suit symbol).
- Touch targets at least 44px. Readable text at 320px width.

## Brand Commitments

- Standing preference (chosen over bolder directions): the familiar poker-app arrangement, an oval felt table with seats around it and an action bar, executed at full craft with an identity of our own. Do not borrow another poker brand's look, colours, card art or assets.
- Polished but restrained: real card and chip rendering and subtle depth are welcome; no neon, gold trim, glitter or casino glamour.
