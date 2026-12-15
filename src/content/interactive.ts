import type { ActionType, Card, Position, Street } from '../engine/types';

export interface TutorialStage {
  id: string;
  title: string;
  description: string;
  setupHand: { playerCards: [Card, Card]; communityCards: Card[]; position: Position; pot: number; currentBet: number; street: Street };
  steps: TutorialStep[];
}

export interface TutorialStep {
  message: string;
  highlightArea?: 'cards' | 'position' | 'pot' | 'actions' | 'community' | 'odds';
  waitForAction?: ActionType;
  correctAction?: ActionType;
  explanation?: string;
  showPotOdds?: boolean;
  showHandStrength?: boolean;
}

export const INTERACTIVE_STAGES: TutorialStage[] = [
  {
    id: 'welcome',
    title: 'Welcome to Poker!',
    description: 'Let\'s learn the basics by playing actual hands.',
    setupHand: {
      playerCards: [{ rank: 'A', suit: 'spades' }, { rank: 'A', suit: 'hearts' }],
      communityCards: [],
      position: 'BTN',
      pot: 75,
      currentBet: 50,
      street: 'preflop'
    },
    steps: [
      { message: 'Welcome! This interactive tutorial will teach you Texas Hold\'em by playing real hands. Let\'s start!', highlightArea: 'cards' },
      { message: 'You\'ve been dealt two cards - these are your HOLE CARDS. Only you can see them!', highlightArea: 'cards', showHandStrength: true },
      { message: 'You have Pocket Aces (AA) - the BEST starting hand in poker! This happens about once every 221 hands.', highlightArea: 'cards' },
      { message: 'You\'re on the BUTTON (BTN) - the best position! You act last after the flop, giving you maximum information.', highlightArea: 'position' },
      { message: 'Someone has raised to $50. The pot is $75. With AA, you should RAISE to build the pot!', highlightArea: 'actions', waitForAction: 'raise', correctAction: 'raise' },
      { message: 'Excellent! Raising with premium hands builds the pot and puts pressure on opponents. Let\'s continue!' }
    ]
  },
  {
    id: 'position',
    title: 'Position Matters',
    description: 'Learn why where you sit changes everything.',
    setupHand: {
      playerCards: [{ rank: 'K', suit: 'spades' }, { rank: 'Q', suit: 'spades' }],
      communityCards: [],
      position: 'UTG',
      pot: 75,
      currentBet: 50,
      street: 'preflop'
    },
    steps: [
      { message: 'Now you\'re Under The Gun (UTG) - the FIRST to act preflop. This is the toughest position!', highlightArea: 'position' },
      { message: 'You have King-Queen suited (KQs) - a good hand, but NOT in early position with a raise to call.', highlightArea: 'cards', showHandStrength: true },
      { message: 'In UTG, you need STRONGER hands because 7 players act after you. Any of them could have a monster!', highlightArea: 'position' },
      { message: 'The correct play here is to FOLD. KQs isn\'t strong enough vs a raise from early position.', highlightArea: 'actions', waitForAction: 'fold', correctAction: 'fold' },
      { message: 'Great discipline! Position awareness separates winners from losers. The same hand plays differently based on where you sit.' }
    ]
  },
  {
    id: 'pot-odds',
    title: 'Pot Odds',
    description: 'The math that makes poker profitable.',
    setupHand: {
      playerCards: [{ rank: '8', suit: 'hearts' }, { rank: '7', suit: 'hearts' }],
      communityCards: [{ rank: 'A', suit: 'hearts' }, { rank: '3', suit: 'hearts' }, { rank: 'K', suit: 'clubs' }],
      position: 'CO',
      pot: 200,
      currentBet: 100,
      street: 'flop'
    },
    steps: [
      { message: 'Now let\'s learn POT ODDS - the most important math concept in poker!', highlightArea: 'pot' },
      { message: 'You have 8♥7♥ and the board shows A♥3♥K♣. You have a FLUSH DRAW - 4 hearts, need 1 more!', highlightArea: 'community', showHandStrength: true },
      { message: 'With 9 hearts left in the deck, you have 9 OUTS. Using the Rule of 4, you have roughly 36% equity (9 × 4).', highlightArea: 'cards', showPotOdds: true },
      { message: 'The pot is $200 and you need to call $100. Your POT ODDS are $100 / $300 = 33%.', highlightArea: 'pot', showPotOdds: true },
      { message: 'Your equity (36%) > pot odds needed (33%). This is a PROFITABLE call! Math says CALL.', highlightArea: 'actions', waitForAction: 'call', correctAction: 'call' },
      { message: 'Perfect! When your chance to win exceeds the price you\'re paying, CALL. This is how pros make money long-term.' }
    ]
  },
  {
    id: 'value-betting',
    title: 'Value Betting',
    description: 'Getting paid with strong hands.',
    setupHand: {
      playerCards: [{ rank: 'A', suit: 'diamonds' }, { rank: 'K', suit: 'diamonds' }],
      communityCards: [{ rank: 'A', suit: 'clubs' }, { rank: '7', suit: 'hearts' }, { rank: '2', suit: 'spades' }, { rank: '9', suit: 'clubs' }],
      position: 'BTN',
      pot: 150,
      currentBet: 0,
      street: 'turn'
    },
    steps: [
      { message: 'Time to learn VALUE BETTING - extracting money from worse hands!', highlightArea: 'pot' },
      { message: 'You have AK on a board of A-7-2-9. You have TOP PAIR with TOP KICKER - a very strong hand!', highlightArea: 'cards', showHandStrength: true },
      { message: 'Your opponent checked. This is your chance to bet for VALUE - to get called by worse hands like A-Q, A-J, or smaller pairs.', highlightArea: 'community' },
      { message: 'If you check, you win nothing extra. If you bet, worse hands might call. RAISE to bet for value!', highlightArea: 'actions', waitForAction: 'raise', correctAction: 'raise' },
      { message: 'Excellent! Betting 50-75% of the pot is standard for value. You want calls from worse hands, not folds!' }
    ]
  },
  {
    id: 'bluffing',
    title: 'Bluffing',
    description: 'Making opponents fold better hands.',
    setupHand: {
      playerCards: [{ rank: '6', suit: 'spades' }, { rank: '5', suit: 'spades' }],
      communityCards: [{ rank: 'A', suit: 'hearts' }, { rank: 'K', suit: 'hearts' }, { rank: '3', suit: 'clubs' }, { rank: '9', suit: 'diamonds' }, { rank: '2', suit: 'hearts' }],
      position: 'BTN',
      pot: 300,
      currentBet: 0,
      street: 'river'
    },
    steps: [
      { message: 'Now for the exciting part - BLUFFING! Making your opponent fold a better hand.', highlightArea: 'cards' },
      { message: 'You have 6-5 suited - complete air (nothing). But you\'ve been betting this hand aggressively...', highlightArea: 'cards', showHandStrength: true },
      { message: 'The board is A♥K♥3♣9♦2♥. Three hearts on board means the flush completed. You DON\'T have it, but you can REPRESENT it!', highlightArea: 'community' },
      { message: 'Your opponent checked. A big bet here tells a story: "I have the flush." If they believe you, they\'ll fold!', highlightArea: 'actions' },
      { message: 'RAISE (bluff)! Bet big like you have the flush. About 75-100% of the pot sells the story.', highlightArea: 'actions', waitForAction: 'raise', correctAction: 'raise' },
      { message: 'Bold! Bluffing is essential - if you never bluff, opponents will only call when they beat you. Balance is key!' }
    ]
  },
  {
    id: 'folding',
    title: 'Knowing When to Fold',
    description: 'Saving money is making money.',
    setupHand: {
      playerCards: [{ rank: 'Q', suit: 'clubs' }, { rank: 'Q', suit: 'diamonds' }],
      communityCards: [{ rank: 'A', suit: 'spades' }, { rank: 'A', suit: 'hearts' }, { rank: 'K', suit: 'clubs' }, { rank: '7', suit: 'diamonds' }],
      position: 'MP',
      pot: 500,
      currentBet: 400,
      street: 'turn'
    },
    steps: [
      { message: 'Perhaps the hardest lesson: knowing when to FOLD a good hand.', highlightArea: 'cards' },
      { message: 'You have Queens (QQ) - normally a great hand! But look at this board...', highlightArea: 'cards', showHandStrength: true },
      { message: 'The board shows A♠A♥K♣7♦. Your opponent just bet $400 into a $500 pot (80% pot bet).', highlightArea: 'community' },
      { message: 'They\'re representing at least an Ace or a King. Your Queens are now just a bluff-catcher.', highlightArea: 'pot' },
      { message: 'The math doesn\'t work. You need 44% equity but likely have much less. FOLD and save $400!', highlightArea: 'actions', waitForAction: 'fold', correctAction: 'fold' },
      { message: 'Wise decision! Folding strong hands when beat is what separates winning players from losers. Your QQ was simply second-best here.' }
    ]
  },
  {
    id: 'c-betting',
    title: 'Continuation Betting',
    description: 'Following up preflop aggression.',
    setupHand: {
      playerCards: [{ rank: 'A', suit: 'clubs' }, { rank: 'J', suit: 'clubs' }],
      communityCards: [{ rank: '8', suit: 'hearts' }, { rank: '4', suit: 'diamonds' }, { rank: '2', suit: 'spades' }],
      position: 'CO',
      pot: 120,
      currentBet: 0,
      street: 'flop'
    },
    steps: [
      { message: 'Let\'s learn the C-BET (Continuation Bet) - one of the most common plays in poker.', highlightArea: 'pot' },
      { message: 'You raised preflop with AJ suited. You were the aggressor and your opponent called.', highlightArea: 'cards', showHandStrength: true },
      { message: 'The flop is 8♥4♦2♠. You MISSED completely - no pair, no draw. But your opponent doesn\'t know that!', highlightArea: 'community' },
      { message: 'This dry board (no draws) is PERFECT for a c-bet. It likely missed your opponent too!', highlightArea: 'community' },
      { message: 'By betting, you represent strength and can win the pot right here. RAISE to c-bet!', highlightArea: 'actions', waitForAction: 'raise', correctAction: 'raise' },
      { message: 'Great c-bet! On dry boards, c-betting works ~60%+ of the time. When opponents fold, you win without a showdown!' }
    ]
  },
  {
    id: 'check-raise',
    title: 'The Check-Raise',
    description: 'A powerful trapping play.',
    setupHand: {
      playerCards: [{ rank: 'J', suit: 'spades' }, { rank: 'J', suit: 'hearts' }],
      communityCards: [{ rank: 'J', suit: 'diamonds' }, { rank: '6', suit: 'clubs' }, { rank: '2', suit: 'hearts' }],
      position: 'BB',
      pot: 80,
      currentBet: 0,
      street: 'flop'
    },
    steps: [
      { message: 'Time for a tricky play - the CHECK-RAISE!', highlightArea: 'cards' },
      { message: 'You have JJ and flopped a SET (three of a kind)! This is a monster hand.', highlightArea: 'cards', showHandStrength: true },
      { message: 'You\'re in the Big Blind. If you bet out, aggressive opponents might fold. But if you CHECK...', highlightArea: 'position' },
      { message: 'Your opponent will likely c-bet, thinking you\'re weak. Then you can RAISE and trap them!', highlightArea: 'actions' },
      { message: 'For now, CHECK to set the trap. (In the full game, you\'d then raise their bet!)', highlightArea: 'actions', waitForAction: 'check', correctAction: 'check' },
      { message: 'Perfect trap! Check-raising with monsters extracts maximum value. They\'ve put money in, now they\'re pot-committed!' }
    ]
  }
];
