# Poker Trainer

A Texas Hold'em training app: lessons, single-player practice against bots with coaching, and multiplayer play between people.

## Language

### Play

**Table**:
A set of seats with fixed stakes (blinds and buy-in) where Hands are dealt. Listed in the Lobby unless private.
_Avoid_: Game, room, match

**Hand**:
One deal, from posting blinds to awarding the pot.
_Avoid_: Game, round

**Session**:
One player's stretch of time seated at a Table, from buy-in to leaving.
_Avoid_: Game, visit

**Lobby**:
The list of open public Tables, plus the way to create or join one. Each listed Table shows its Host's nickname.
_Avoid_: Matchmaking, home

**Host**:
The player who created a Table. Only the Host can Start a Waiting Table. Hosting is a role at the Table, not who runs it: the server still deals every Hand.
_Avoid_: Owner, admin, dealer

**Waiting**:
A Table whose Host has not yet pressed Start. Players can sit and leave, but no Hands are dealt.
_Avoid_: Pending, lobby, pre-game

**Street**:
A betting phase within a Hand: preflop, flop, turn, river.
_Avoid_: Round, stage

**Showdown**:
The end of a Hand where remaining players' cards are compared by exact hand rank.

### Modes

**Practice**:
Single-player play at a Table against bots, with live coaching.
_Avoid_: Full game, offline mode

**Multiplayer**:
Play between people at a shared Table. No live coaching during a Hand.
_Avoid_: Online mode, PvP

**Coaching**:
Advice on a decision (pot odds, suggested action, position strategy). Live in Practice, review-only after the Hand in Multiplayer.
_Avoid_: Hints, GTO helper

**Private Table**:
A Table hidden from the Lobby, joined only through its invite link.

**Play Money**:
Chips with no real-world value. Given out by each Table's buy-in, never carried between Sessions.

### Seating

**Sit Out**:
A seated player who keeps their seat and chips but is not dealt into Hands.
_Avoid_: Away, idle

**Rebuy**:
Restoring a broke player's stack to the Table buy-in between Hands.
_Avoid_: Top-up, reload

**Action Clock**:
The time a player has to act before the Table checks or folds for them.
_Avoid_: Timer, shot clock

**Quick Reaction**:
A fixed, preset message a player can send at a Table. The only chat in Multiplayer.
_Avoid_: Chat, emote

**Hand Review**:
A post-Hand summary of a player's own decisions next to Coaching's suggestions.
_Avoid_: Replay, recap
