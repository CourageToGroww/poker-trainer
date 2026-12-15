import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { type ActionLogEntry, type ActionType, type Card, type Player, type Position, type Street } from './engine/types';
import { createDeck, dealCards } from './engine/deck';
import { awardPots } from './engine/pots';
import { ChevronLeft, Pause, Play, RotateCcw } from 'lucide-react';
import { TableView } from './ui/Table';
import { ActionBar } from './ui/ActionBar';
import { CoachColumn, CoachSheet } from './ui/CoachPanel';
import { Menu } from './ui/Menu';
import { TutorialReader } from './ui/TutorialReader';
import { InteractiveTutorial } from './ui/InteractiveTutorial';
import { Lobby } from './multiplayer/Lobby';
import { MultiplayerTable } from './multiplayer/MultiplayerTable';
import { goTo, useRoute } from './multiplayer/route';
import { evaluateHand } from './engine/handEvaluator';
import { analyzeBoardTexture, calculateDrawEquity, evaluateBoardStrength, getOptimalAction, getPositionStrategy, GTO_RANGES, STREET_AGGRESSION } from './engine/coaching';

// --- Types & Interfaces ---

interface GameState {
  pot: number;
  communityCards: Card[];
  street: Street;
  currentBet: number;
  minRaise: number;
  deck: Card[];
}


// --- Opponent Tracking System ---

interface PlayerStats {
  oddsPlayedPreflop: number;  // VPIP - Voluntarily Put $ In Pot
  handsPlayed: number;
  preflopRaises: number;      // PFR - Preflop Raise %
  aggression: number;         // AF - Aggression Factor (bets+raises / calls)
  bets: number;
  raises: number;
  calls: number;
  folds: number;
  foldToCBet: number;         // Fold to continuation bet %
  cBetFaced: number;
  threeBets: number;          // 3-bet frequency
  threeBetOpportunities: number;
  showdownsWon: number;
  showdownsTotal: number;
  avgBetSize: number;         // Average bet size as % of pot
  totalBetAmount: number;
  betCount: number;
}

// Initialize empty stats for a player
const createEmptyStats = (): PlayerStats => ({
  handsPlayed: 0,
  oddsPlayedPreflop: 0,
  preflopRaises: 0,
  aggression: 1,
  bets: 0,
  raises: 0,
  calls: 0,
  folds: 0,
  foldToCBet: 0,
  cBetFaced: 0,
  threeBets: 0,
  threeBetOpportunities: 0,
  showdownsWon: 0,
  showdownsTotal: 0,
  avgBetSize: 0.6,
  totalBetAmount: 0,
  betCount: 0,
});

// Analyze board texture
// --- Tutorial System ---

// --- Interactive Tutorial ---


// --- Helper Components ---

// --- Main Component ---

const PokerTable: React.FC = () => {
  // Blind structure - increases every 5 hands in full game mode
  const blindLevels = [
    { sb: 25, bb: 50 },
    { sb: 50, bb: 100 },
    { sb: 75, bb: 150 },
    { sb: 100, bb: 200 },
    { sb: 150, bb: 300 },
    { sb: 200, bb: 400 },
    { sb: 300, bb: 600 },
    { sb: 400, bb: 800 },
    { sb: 500, bb: 1000 },
    { sb: 750, bb: 1500 },
  ];
  const handsPerLevel = 5;

  const [gameStarted, setGameStarted] = useState(false);
  const [tutorialMode, setTutorialMode] = useState(false);
  const [interactiveTutorial, setInteractiveTutorial] = useState(false);
  const [replayMode, setReplayMode] = useState(false);
  const [showAllHands, setShowAllHands] = useState(false);
  const [fullGameMode, setFullGameMode] = useState(false);
  const [dealerIndex, setDealerIndex] = useState(0);
  const [handNumber, setHandNumber] = useState(1);
  const [handWinner, setHandWinner] = useState<string | null>(null);
  const [gameWinner, setGameWinner] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [blindLevel, setBlindLevel] = useState(0);

  // Calculate current blinds based on level
  const currentBlinds = blindLevels[Math.min(blindLevel, blindLevels.length - 1)];
  const smallBlind = currentBlinds.sb;
  const bigBlind = currentBlinds.bb;

  const positionOrder: Position[] = ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO'];

  const initializeGame = useCallback((existingChips?: number[], btnIndex?: number) => {
    const deck = createDeck();
    const dealerIdx = btnIndex ?? Math.floor(Math.random() * 8);

    // Position names relative to dealer
    const getPositionName = (seatIndex: number): Position => {
      const offset = (seatIndex - dealerIdx + 8) % 8;
      return positionOrder[offset];
    };

    const baseChips = existingChips || [5000, 5000, 5000, 5000, 5000, 5000, 5000, 5000];

    // Find first-to-act (UTG or first non-eliminated player after BB)
    // Position order from dealer: BTN(0), SB(1), BB(2), UTG(3), MP(4), CO(5), HJ(6)
    // Preflop action starts at UTG (offset 3 from dealer)
    let firstToActIdx = -1;
    for (let i = 0; i < 7; i++) {
      const seatIdx = (dealerIdx + 3 + i) % 8; // Start at UTG position
      if (baseChips[seatIdx] > 0) {
        firstToActIdx = seatIdx;
        break;
      }
    }

    const initialPlayers: Player[] = baseChips.map((chips, idx) => {
      const posName = getPositionName(idx);
      const isSB = posName === 'SB';
      const isBB = posName === 'BB';
      const isDealer = posName === 'BTN';
      const isHuman = idx === 0;

      // Handle blinds
      let playerChips = chips;
      let currentBet = 0;
      if (isSB && chips >= smallBlind) {
        playerChips = chips - smallBlind;
        currentBet = smallBlind;
      } else if (isBB && chips >= bigBlind) {
        playerChips = chips - bigBlind;
        currentBet = bigBlind;
      }

      return {
        id: String(idx + 1),
        name: isHuman ? 'You' : 'AI',
        positionName: posName,
        chips: playerChips,
        position: idx,
        isActive: idx === firstToActIdx && chips > 0,
        isDealer,
        isFolded: chips <= 0, // Eliminated players are folded
        currentBet,
        hasActed: chips <= 0, // Eliminated players count as already acted
        totalBetThisHand: currentBet, // Track total contribution (starts with blinds)
        cards: chips > 0
          ? dealCards(deck, 2).map(c => isHuman ? c : { ...c, hidden: true })
          : []
      };
    });

    const sbPlayer = initialPlayers.find(p => p.positionName === 'SB');
    const bbPlayer = initialPlayers.find(p => p.positionName === 'BB');

    return {
      players: initialPlayers,
      gameState: {
        pot: (sbPlayer?.currentBet || 0) + (bbPlayer?.currentBet || 0),
        communityCards: [] as Card[],
        street: 'preflop' as Street,
        currentBet: bigBlind,
        minRaise: bigBlind * 2,
        deck
      },
      actionLog: [
        { message: `--- Hand #${handNumber} ---`, playerPosition: 'BTN' as Position, action: 'check' as ActionType },
        { message: `SB posts $${smallBlind}`, playerPosition: 'SB' as Position, action: 'raise' as ActionType, amount: smallBlind },
        { message: `BB posts $${bigBlind}`, playerPosition: 'BB' as Position, action: 'raise' as ActionType, amount: bigBlind },
      ],
      dealerIndex: dealerIdx
    };
  }, [handNumber]);

  const [players, setPlayers] = useState<Player[]>([]);
  const [gameState, setGameState] = useState<GameState>({
    pot: 0,
    communityCards: [],
    street: 'preflop',
    currentBet: bigBlind,
    minRaise: bigBlind * 2,
    deck: []
  });
  const [actionLog, setActionLog] = useState<ActionLogEntry[]>([]);
  
  // Advanced AI: Track opponent statistics for exploitative play
  const [playerStats, setPlayerStats] = useState<Record<string, PlayerStats>>({});
  

  // Update player stats based on action
  const updatePlayerStats = useCallback((playerId: string, action: ActionType, amount: number, street: Street, pot: number) => {
    setPlayerStats(prev => {
      const stats = prev[playerId] || createEmptyStats();
      const newStats = { ...stats };

      if (street === 'preflop' && (action === 'call' || action === 'raise')) {
        newStats.handsPlayed++;
        newStats.oddsPlayedPreflop = (newStats.handsPlayed / Math.max(1, handNumber)) * 100;
      }

      switch (action) {
        case 'fold':
          newStats.folds++;
          break;
        case 'call':
          newStats.calls++;
          break;
        case 'raise':
        case 'all-in':
          newStats.raises++;
          if (street === 'preflop') {
            newStats.preflopRaises++;
          }
          if (amount > 0 && pot > 0) {
            newStats.totalBetAmount += (amount / pot);
            newStats.betCount++;
            newStats.avgBetSize = newStats.totalBetAmount / newStats.betCount;
          }
          break;
      }

      // Update aggression factor
      const totalActions = newStats.bets + newStats.raises + newStats.calls;
      newStats.aggression = totalActions > 0 ? (newStats.bets + newStats.raises) / Math.max(1, newStats.calls) : 1;

      return { ...prev, [playerId]: newStats };
    });
  }, [handNumber]);

  const startNewGame = (isFullGame = false) => {
    const { players: p, gameState: g, actionLog: a, dealerIndex: d } = initializeGame();
    setPlayers(p);
    setGameState(g);
    setActionLog(a);
    setDealerIndex(d);
    setGameStarted(true);
    setReplayMode(false);
    setShowAllHands(false);
    setFullGameMode(isFullGame);
    setHandNumber(1);
    setHandWinner(null);
    setGameWinner(null);
    setBlindLevel(0); // Reset blinds for new game
    potAwardedRef.current = false; // Reset pot awarded flag
  };

  const startNextHand = useCallback(() => {
    // Get current chip counts
    const chipCounts = players.map(p => p.chips + p.currentBet);

    // Check for game winner (only one player with chips)
    const playersWithChips = chipCounts.filter(c => c > 0);
    if (playersWithChips.length <= 1) {
      const winnerIdx = chipCounts.findIndex(c => c > 0);
      const winner = players[winnerIdx];
      setGameWinner(winner?.name === 'You' ? 'You win the game!' : `${winner?.positionName} (AI) wins the game!`);
      return;
    }

    // Rotate dealer button
    let newDealerIdx = (dealerIndex + 1) % 8;
    // Skip eliminated players
    while (chipCounts[newDealerIdx] <= 0) {
      newDealerIdx = (newDealerIdx + 1) % 8;
    }

    const nextHandNumber = handNumber + 1;
    setHandNumber(nextHandNumber);
    setHandWinner(null);

    // Increase blinds every N hands
    const newBlindLevel = Math.floor((nextHandNumber - 1) / handsPerLevel);
    if (newBlindLevel !== blindLevel) {
      setBlindLevel(newBlindLevel);
    }

    const { players: p, gameState: g, actionLog: a } = initializeGame(chipCounts, newDealerIdx);
    setPlayers(p);
    setGameState(g);
    setActionLog(a);
    setDealerIndex(newDealerIdx);
    setReplayMode(false);
    setShowAllHands(false);
    potAwardedRef.current = false; // Reset for new hand
  }, [players, dealerIndex, handNumber, blindLevel, handsPerLevel, initializeGame]);

  // Auto-continue to next hand in full game mode
  useEffect(() => {
    if (fullGameMode && handWinner && !gameWinner && !isPaused) {
      const timer = setTimeout(() => {
        startNextHand();
      }, 2500); // 2.5 second delay to see the winner
      return () => clearTimeout(timer);
    }
  }, [fullGameMode, handWinner, gameWinner, isPaused, startNextHand]);

  const activePlayer = players.find(p => p.isActive);
  const userPlayer = players.find(p => p.position === 0);
  const isUserTurn = activePlayer?.position === 0;

  // Get current position tip
  const currentPositionTip = userPlayer
    ? getPositionStrategy(userPlayer.positionName, gameState.street)
    : 'Start a game to see position tips.';

  // Compute optimal play for current situation
  const currentOptimalPlay = useMemo(() => {
    if (!isUserTurn || !userPlayer || replayMode) return null;

    const handStrength = evaluateBoardStrength(userPlayer.cards, gameState.communityCards);
    const callAmount = gameState.currentBet - userPlayer.currentBet;
    const potOdds = callAmount > 0 ? (callAmount / (gameState.pot + callAmount)) * 100 : 0;
    const facingBet = callAmount > 0;

    const recommendation = getOptimalAction(
      handStrength,
      userPlayer.positionName,
      gameState.street,
      potOdds,
      facingBet,
      gameState.currentBet
    );

    return {
      recommendation,
      position: userPlayer.positionName,
      potOdds,
      handStrength,
      street: gameState.street,
      facingBet,
      callAmount,
      pot: gameState.pot
    };
  }, [isUserTurn, userPlayer, replayMode, gameState]);

  const advanceStreet = useCallback(() => {
    setGameState(prev => {
      const newCommunityCards = [...prev.communityCards];
      let newStreet = prev.street;
      let streetName = '';

      if (prev.street === 'preflop') {
        newCommunityCards.push(...dealCards(prev.deck, 3));
        newStreet = 'flop';
        streetName = 'Flop';
      } else if (prev.street === 'flop') {
        newCommunityCards.push(...dealCards(prev.deck, 1));
        newStreet = 'turn';
        streetName = 'Turn';
      } else if (prev.street === 'turn') {
        newCommunityCards.push(...dealCards(prev.deck, 1));
        newStreet = 'river';
        streetName = 'River';
      } else if (prev.street === 'river') {
        newStreet = 'showdown';
        streetName = 'Showdown';
      }

      setActionLog(log => [...log, {
        message: `--- ${streetName} ---`,
        playerPosition: 'BTN' as Position,
        action: 'check' as ActionType
      }]);

      return {
        ...prev,
        communityCards: newCommunityCards,
        street: newStreet,
        currentBet: 0,
        minRaise: bigBlind
      };
    });

    // Reset hasActed and currentBet for new street
    setPlayers(prev => {
      const activePlayers = prev.filter(p => !p.isFolded && p.chips > 0);
      if (activePlayers.length <= 1) {
        // If only 1 or 0 active players with chips, no betting needed
        return prev.map(p => ({
          ...p,
          hasActed: true,
          currentBet: 0,
          isActive: false
        }));
      }

      // Find dealer position
      const dealerIdx = prev.findIndex(p => p.isDealer);

      // First to act postflop is first non-folded, non-all-in player after dealer (SB position)
      let firstToAct = (dealerIdx + 1) % prev.length;
      let attempts = 0;
      while ((prev[firstToAct].isFolded || prev[firstToAct].chips === 0) && attempts < 7) {
        firstToAct = (firstToAct + 1) % prev.length;
        attempts++;
      }

      return prev.map((p, idx) => ({
        ...p,
        hasActed: p.isFolded || p.chips === 0, // Folded and all-in players count as acted
        currentBet: 0,
        isActive: idx === firstToAct && !p.isFolded && p.chips > 0
      }));
    });
  }, [bigBlind]);

  const processAction = useCallback((action: ActionType, amount: number = 0) => {
    const currentActive = players.find(p => p.isActive);
    if (!currentActive) return;

    // Don't process if player has no chips (already all-in or eliminated)
    if (currentActive.chips <= 0 && action !== 'fold' && action !== 'check') {
      // Auto-check if can't bet
      if (gameState.currentBet <= currentActive.currentBet) {
        // Can check - process as check
      } else {
        // Must fold or is all-in - skip to next player
        return;
      }
    }

    const playerName = `${currentActive.positionName}`;
    const handStrength = evaluateBoardStrength(
      currentActive.cards.map(c => ({ ...c, hidden: false })),
      gameState.communityCards
    );
    const potOdds = gameState.pot > 0 ? (gameState.currentBet / (gameState.pot + gameState.currentBet)) * 100 : 0;
    const facingBet = gameState.currentBet > currentActive.currentBet;

    let logMessage = '';
    let potAdd = 0;
    let actualBetTo = 0;
    let isAllIn = false;

    if (action === 'fold') {
      logMessage = `${playerName} folds`;
    } else if (action === 'check') {
      logMessage = `${playerName} checks`;
    } else if (action === 'call') {
      const neededToCall = gameState.currentBet - currentActive.currentBet;
      // Cap at player's chips (all-in)
      const callAmt = Math.min(neededToCall, currentActive.chips);
      isAllIn = callAmt >= currentActive.chips;
      potAdd = callAmt;
      actualBetTo = currentActive.currentBet + callAmt;
      logMessage = isAllIn ? `${playerName} calls ALL-IN $${callAmt}` : `${playerName} calls $${callAmt}`;
    } else if (action === 'raise') {
      // Cap raise at player's total chips + current bet
      const maxRaiseTotal = currentActive.chips + currentActive.currentBet;
      const actualRaiseTo = Math.min(amount, maxRaiseTotal);
      const toAdd = actualRaiseTo - currentActive.currentBet;
      isAllIn = toAdd >= currentActive.chips;
      potAdd = Math.max(0, toAdd);
      actualBetTo = actualRaiseTo;
      logMessage = isAllIn ? `${playerName} raises ALL-IN to $${actualRaiseTo}` : `${playerName} raises to $${actualRaiseTo}`;
    }

    const optimalAction = getOptimalAction(
      handStrength,
      currentActive.positionName,
      gameState.street,
      potOdds,
      facingBet,
      gameState.currentBet
    );

    if (potAdd > 0) {
      setGameState(g => ({
        ...g,
        pot: g.pot + potAdd,
        currentBet: action === 'raise' ? actualBetTo : g.currentBet,
        minRaise: action === 'raise' ? actualBetTo + bigBlind : g.minRaise
      }));
    }

    setPlayers(prev => {
      const newPlayers = prev.map(p => ({ ...p }));
      const playerIdx = newPlayers.findIndex(p => p.isActive);
      if (playerIdx === -1) return prev;

      const player = newPlayers[playerIdx];

      if (action === 'fold') {
        player.isFolded = true;
      } else if (action === 'call') {
        const neededToCall = gameState.currentBet - player.currentBet;
        const callAmt = Math.min(neededToCall, player.chips);
        player.chips -= callAmt;
        player.currentBet += callAmt;
        player.totalBetThisHand += callAmt; // Track total contribution
      } else if (action === 'raise') {
        const maxRaiseTotal = player.chips + player.currentBet;
        const actualRaiseTo = Math.min(amount, maxRaiseTotal);
        const toAdd = actualRaiseTo - player.currentBet;
        player.chips -= Math.max(0, toAdd);
        player.totalBetThisHand += Math.max(0, toAdd); // Track total contribution
        player.currentBet = actualRaiseTo;
        // Reset hasActed for others only if this is an actual raise (not just calling all-in)
        // But DON'T reset for all-in players (they can't act anyway)
        if (actualRaiseTo > gameState.currentBet) {
          newPlayers.forEach((p, i) => {
            if (i !== playerIdx && !p.isFolded && p.chips > 0) {
              p.hasActed = false;
            }
          });
        }
      }

      player.hasActed = true;
      player.isActive = false;

      const activePlayers = newPlayers.filter(p => !p.isFolded);
      if (activePlayers.length > 1) {
        // Find next non-folded, non-all-in player
        let nextPos = (playerIdx + 1) % newPlayers.length;
        let attempts = 0;
        while ((newPlayers[nextPos].isFolded || newPlayers[nextPos].chips === 0) && attempts < 7) {
          nextPos = (nextPos + 1) % newPlayers.length;
          attempts++;
        }

        // Determine if round is complete - use the actual new bet amount
        const newCurrentBet = action === 'raise' ? player.currentBet : gameState.currentBet;
        const roundComplete = activePlayers.every(p => {
          if (p.id === player.id) return true; // Just acted
          if (p.chips === 0) return true; // All-in players are done
          return p.hasActed && p.currentBet === newCurrentBet;
        });

        // Only mark next player active if round not complete AND they can act
        if (!roundComplete && attempts < 7 && newPlayers[nextPos].chips > 0) {
          newPlayers[nextPos].isActive = true;
        }
      }

      return newPlayers;
    });

    setActionLog(prev => [...prev, {
      message: logMessage,
      playerPosition: currentActive.positionName,
      action,
      amount: potAdd || undefined,
      optimalAction,
      handStrength
    }]);

    // Track stats for the human player (position 0)
    if (currentActive.position === 0) {
      updatePlayerStats(currentActive.id, action, potAdd || 0, gameState.street, gameState.pot);
    }
  }, [players, gameState, bigBlind, updatePlayerStats]);

  // Ref to prevent AI action clustering
  const aiProcessingRef = useRef(false);
  const lastAiPlayerRef = useRef<string | null>(null);
  const potAwardedRef = useRef(false);

  // Auto-skip user's turn if they're all-in
  useEffect(() => {
    if (!gameStarted) return;
    const currentActive = players.find(p => p.isActive);
    if (!currentActive || currentActive.position !== 0) return; // Only handle user
    if (currentActive.chips > 0) return; // User has chips, let them act normally

    // User is all-in but marked active - auto-skip their turn
    setPlayers(prev => {
      const newPlayers = prev.map(p => ({ ...p }));
      const userIdx = newPlayers.findIndex(p => p.position === 0);
      if (userIdx === -1 || !newPlayers[userIdx].isActive) return prev;

      newPlayers[userIdx].hasActed = true;
      newPlayers[userIdx].isActive = false;

      // Find next non-folded, non-all-in player
      let nextPos = (userIdx + 1) % newPlayers.length;
      let attempts = 0;
      while ((newPlayers[nextPos].isFolded || newPlayers[nextPos].chips === 0) && attempts < 7) {
        newPlayers[nextPos].hasActed = true;
        nextPos = (nextPos + 1) % newPlayers.length;
        attempts++;
      }
      if (attempts < 7 && newPlayers[nextPos].chips > 0 && !newPlayers[nextPos].isFolded && !newPlayers[nextPos].hasActed) {
        newPlayers[nextPos].isActive = true;
      }
      return newPlayers;
    });
  }, [gameStarted, players]);

  // ELITE AI Logic - GTO Crusher
  useEffect(() => {
    if (!gameStarted) return;
    const currentActive = players.find(p => p.isActive);
    if (!currentActive || currentActive.position === 0) return;

    // Prevent duplicate processing for same player
    if (aiProcessingRef.current && lastAiPlayerRef.current === currentActive.id) {
      return;
    }

    aiProcessingRef.current = true;
    lastAiPlayerRef.current = currentActive.id;

    const timer = setTimeout(() => {
      // Double-check player is still active
      const stillActive = players.find(p => p.isActive);
      if (!stillActive || stillActive.id !== currentActive.id) {
        aiProcessingRef.current = false;
        return;
      }

      // If AI is all-in, auto-check or skip
      if (currentActive.chips <= 0) {
        if (gameState.currentBet <= currentActive.currentBet) {
          processAction('check');
        } else {
          setPlayers(prev => {
            const newPlayers = prev.map(p => ({ ...p }));
            const idx = newPlayers.findIndex(p => p.isActive);
            if (idx !== -1) {
              newPlayers[idx].hasActed = true;
              newPlayers[idx].isActive = false;
              let nextPos = (idx + 1) % newPlayers.length;
              let attempts = 0;
              while ((newPlayers[nextPos].isFolded || newPlayers[nextPos].chips === 0) && attempts < 8) {
                newPlayers[nextPos].hasActed = true;
                nextPos = (nextPos + 1) % newPlayers.length;
                attempts++;
              }
              if (attempts < 8 && !newPlayers[nextPos].hasActed) {
                newPlayers[nextPos].isActive = true;
              }
            }
            return newPlayers;
          });
        }
        aiProcessingRef.current = false; // Reset ref before returning
        return;
      }

      // === ELITE AI DECISION ENGINE ===
      
      const cards = currentActive.cards.map(c => ({ ...c, hidden: false }));
      const handStrength = evaluateBoardStrength(cards, gameState.communityCards);
      const callAmount = gameState.currentBet - currentActive.currentBet;
      const pot = gameState.pot;
      const potOdds = pot > 0 ? (callAmount / (pot + callAmount)) * 100 : 0;
      
      // Board texture analysis
      const boardTexture = analyzeBoardTexture(gameState.communityCards);
      
      // Draw equity calculation
      const drawEquity = calculateDrawEquity(cards, gameState.communityCards);
      
      // Stack-to-pot ratio
      const spr = pot > 0 ? currentActive.chips / pot : 10;
      
      // Get opponent stats (the human player)
      const humanStats = playerStats['1'] || createEmptyStats();
      
      // Active players count (affects range decisions)
      const activePlayers = players.filter(p => !p.isFolded).length;
      
      // Position-based factors
      const position = currentActive.positionName;
      const gtoRange = GTO_RANGES[position];
      const streetAggression = STREET_AGGRESSION[gameState.street];
      
      // === EXPLOITATIVE ADJUSTMENTS ===
      
      // Is human playing too loose? (VPIP > 35%)
      const humanIsLoose = humanStats.oddsPlayedPreflop > 35;
      // Is human playing too passive? (AF < 1.5)
      const humanIsPassive = humanStats.aggression < 1.5;
      // Does human fold too much to c-bets?
      const humanFoldsToCBet = humanStats.cBetFaced > 3 && (humanStats.foldToCBet / humanStats.cBetFaced) > 0.6;
      // Is human aggressive? (AF > 2.5)
      const humanIsAggressive = humanStats.aggression > 2.5;
      
      // === CALCULATE EFFECTIVE STRENGTH ===
      
      let effectiveStrength = handStrength;
      
      // GTO range adjustment - tighten/loosen based on position
      const rangeWidth = gtoRange.open;
      if (handStrength < rangeWidth) {
        effectiveStrength -= 5; // Below our opening range, penalize
      }
      
      // Exploit loose players - value bet thinner
      if (humanIsLoose) {
        effectiveStrength += 5; // Our medium hands play better vs wide ranges
      }
      
      // Add draw equity on flop/turn
      if (gameState.street === 'flop' || gameState.street === 'turn') {
        effectiveStrength += drawEquity.equity * 0.7;
      }
      
      // Board texture adjustments
      if (boardTexture.wetness > 60) {
        // Wet board - need stronger hands, draws have more value
        effectiveStrength -= 5;
        if (drawEquity.totalOuts >= 8) effectiveStrength += 10;
      } else if (boardTexture.wetness < 30) {
        // Dry board - bluffs work better, medium hands hold up
        effectiveStrength += 3;
      }
      
      // Multi-way adjustment (tighten up)
      if (activePlayers > 2) {
        effectiveStrength -= (activePlayers - 2) * 5;
      }
      
      // SPR adjustment
      if (spr < 3) {
        // Short SPR - commit with strong hands, fold medium
        if (effectiveStrength >= 70) effectiveStrength += 10;
        else if (effectiveStrength < 50) effectiveStrength -= 10;
      }
      
      // GTO mixing with variance
      const variance = (Math.random() - 0.5) * 10;
      const finalStrength = effectiveStrength + variance;
      
      // === BET SIZING LOGIC ===
      
      const maxBet = currentActive.chips + currentActive.currentBet;
      const canRaise = currentActive.chips > callAmount;
      
      // Polarized vs linear sizing
      const getPolarizedBetSize = (strength: number): number => {
        if (strength >= 85) {
          // Nuts - overbet for value
          return Math.min(pot * (1.2 + Math.random() * 0.8), maxBet);
        } else if (strength >= 70) {
          // Strong - standard value bet
          return Math.min(pot * (0.6 + Math.random() * 0.3), maxBet);
        } else if (strength < 40) {
          // Bluff - same size as value to be balanced
          return Math.min(pot * (0.6 + Math.random() * 0.3), maxBet);
        } else {
          // Medium - block bet or check
          return Math.min(pot * (0.25 + Math.random() * 0.15), maxBet);
        }
      };
      
      // === DECISION MAKING ===
      
      if (callAmount === 0) {
        // === BETTING SPOT (checked to us or we're first) ===
        
        const shouldValueBet = finalStrength >= 65;
        const shouldSemiBluff = drawEquity.totalOuts >= 6 && finalStrength >= 35;
        const shouldBluff = finalStrength < 30 && Math.random() < 0.25 * streetAggression;
        
        // Exploit: Bet more vs passive/foldy opponents
        const exploitBetFreq = humanIsPassive || humanFoldsToCBet ? 0.15 : 0;
        
        if (shouldValueBet && canRaise) {
          const betSize = getPolarizedBetSize(finalStrength);
          processAction('raise', Math.max(gameState.minRaise, Math.floor(betSize)));
        } else if (shouldSemiBluff && canRaise && Math.random() < 0.7) {
          const betSize = pot * (0.5 + Math.random() * 0.25);
          processAction('raise', Math.min(Math.max(gameState.minRaise, Math.floor(betSize)), maxBet));
        } else if ((shouldBluff || Math.random() < exploitBetFreq) && canRaise) {
          const bluffSize = pot * (0.6 + Math.random() * 0.3);
          processAction('raise', Math.min(Math.max(gameState.minRaise, Math.floor(bluffSize)), maxBet));
        } else {
          // Check with intention - might check-raise
          processAction('check');
        }
        
      } else {
        // === FACING A BET ===
        
        const requiredEquity = potOdds;
        const impliedEquity = drawEquity.impliedOdds;
        
        // === VALUE RAISE ===
        if (finalStrength >= 85 && canRaise) {
          // Monster - raise big
          const raiseSize = gameState.currentBet * (2.5 + Math.random() * 1.5);
          processAction('raise', Math.min(Math.floor(raiseSize), maxBet));
        }
        // === STRONG CALL/RAISE ===
        else if (finalStrength >= 70 && canRaise) {
          // Strong hand - mix between raise and call
          if (Math.random() < 0.4) {
            const raiseSize = gameState.currentBet * (2 + Math.random());
            processAction('raise', Math.min(Math.floor(raiseSize), maxBet));
          } else {
            processAction('call');
          }
        }
        // === CALLING RANGE ===
        else if (finalStrength >= requiredEquity + 10) {
          processAction('call');
        }
        // === DRAW WITH ODDS ===
        else if (drawEquity.totalOuts >= 8 && impliedEquity >= requiredEquity) {
          // Good draw with implied odds - call or semi-bluff raise
          if (Math.random() < 0.3 && canRaise) {
            processAction('raise', Math.min(gameState.currentBet * 2.5, maxBet));
          } else {
            processAction('call');
          }
        }
        // === MARGINAL SPOTS ===
        else if (finalStrength >= requiredEquity - 5 && Math.random() < 0.5) {
          // Close decision - sometimes call to not be exploitable
          processAction('call');
        }
        // === BLUFF CATCH ===
        else if (humanIsAggressive && finalStrength >= 40 && Math.random() < 0.35) {
          // Exploit: Call down aggressive players lighter
          processAction('call');
        }
        // === BLUFF RAISE ===
        else if (finalStrength < 25 && canRaise && Math.random() < 0.12 * streetAggression) {
          // Balanced bluff raise (polarized)
          processAction('raise', Math.min(gameState.currentBet * 3, maxBet));
        }
        // === FOLD ===
        else {
          processAction('fold');
        }
      }
      
      aiProcessingRef.current = false;
    }, 600 + Math.random() * 500);

    return () => {
      clearTimeout(timer);
      aiProcessingRef.current = false;
    };
  }, [players, gameState, gameStarted, processAction, playerStats]);

  // Check for street advancement
  useEffect(() => {
    if (!gameStarted || replayMode) return; // Don't process if already in replay mode
    const activePlayers = players.filter(p => !p.isFolded);

    // Check if all remaining players are all-in (runout scenario)
    const allPlayersAllIn = activePlayers.length > 1 &&
      activePlayers.filter(p => p.chips > 0).length <= 1 &&
      gameState.street !== 'showdown';

    // If everyone is all-in and we're not at showdown, fast-track to showdown
    if (allPlayersAllIn) {
      setTimeout(() => advanceStreet(), 150);
      return;
    }

    if (activePlayers.length <= 1) {
      // Hand is over - winner by fold
      if (activePlayers.length === 1 && gameState.pot > 0 && !potAwardedRef.current) {
        potAwardedRef.current = true; // Prevent double-awarding
        const winner = activePlayers[0];
        const potWon = gameState.pot;
        const winnerName = winner.name === 'You' ? 'You' : `${winner.positionName} (AI)`;

        // Award pot to winner and reset ALL players' bets
        setPlayers(prev => prev.map(p =>
          p.id === winner.id
            ? { ...p, chips: p.chips + potWon, currentBet: 0, totalBetThisHand: 0 }
            : { ...p, currentBet: 0, totalBetThisHand: 0 }
        ));

        setActionLog(prev => [...prev, {
          message: `${winnerName} wins $${potWon}!`,
          playerPosition: winner.positionName,
          action: 'check'
        }]);

        // Set hand winner and reset pot
        setHandWinner(`${winnerName} wins $${potWon}!`);
        setGameState(prev => ({ ...prev, pot: 0 }));
        setReplayMode(true);
      }
      return;
    }

    // Handle showdown - compare hands with proper side pot logic
    if (gameState.street === 'showdown' && gameState.pot > 0 && !potAwardedRef.current) {
      potAwardedRef.current = true; // Prevent double-awarding
      
      // Exact hand ranking; entries ordered from the first seat left of the button for odd chips.
      const dealerIdx = players.findIndex(p => p.isDealer);
      const seatOrder = players.map((_, k) => players[(dealerIdx + 1 + k) % players.length]);
      const potShares = awardPots(
        seatOrder
          .filter(p => p.totalBetThisHand > 0 || !p.isFolded)
          .map(p => ({
            id: p.id,
            contributed: p.totalBetThisHand,
            folded: p.isFolded,
            hand: p.isFolded
              ? undefined
              : evaluateHand([...p.cards.map(c => ({ ...c, hidden: false })), ...gameState.communityCards])
          }))
      );

      const awards = seatOrder
        .filter(p => potShares[p.id])
        .map(p => ({
          playerId: p.id,
          amount: potShares[p.id],
          playerName: p.name === 'You' ? 'You' : `${p.positionName} (AI)`
        }));

      // Apply awards and reset currentBet for all players
      setPlayers(prev => prev.map(p => {
        const award = awards.find(a => a.playerId === p.id);
        return {
          ...p,
          chips: p.chips + (award?.amount || 0),
          currentBet: 0,
          totalBetThisHand: 0
        };
      }));

      // Create result message
      const resultMessages = awards.map(a => `${a.playerName} wins $${a.amount}`);
      const resultMessage = resultMessages.join(', ') + ' at showdown!';
      
      setActionLog(prev => [...prev, {
        message: resultMessage,
        playerPosition: awards[0]?.playerName.includes('(AI)') 
          ? awards[0].playerName.replace(' (AI)', '') as Position 
          : 'BTN' as Position,
        action: 'check'
      }]);

      // Set hand winner
      setHandWinner(resultMessage);

      // Reset pot and enter replay mode
      setGameState(prev => ({ ...prev, pot: 0 }));
      setReplayMode(true);
      return;
    }

    // Round is complete when all active players have acted AND either:
    // - matched the current bet, OR
    // - are all-in (chips === 0)
    const roundComplete = activePlayers.every(p =>
      p.hasActed && (p.currentBet === gameState.currentBet || p.chips === 0)
    );
    const noOneActive = !players.some(p => p.isActive);

    if (roundComplete && noOneActive) {
      // Check if this is an "all-in runout" scenario (no players with chips can act)
      const playersWithChips = activePlayers.filter(p => p.chips > 0);
      const isAllInRunout = playersWithChips.length <= 1;

      // Use faster timing for all-in runouts so the board runs out smoothly
      const delay = isAllInRunout ? 150 : 400;
      setTimeout(() => advanceStreet(), delay);
    }

    // Failsafe: If no one is active but game should continue, find next player
    if (noOneActive && !roundComplete && gameState.street !== 'showdown') {
      const playersWhoCanAct = activePlayers.filter(p => p.chips > 0 && !p.hasActed);
      if (playersWhoCanAct.length > 0) {
        // Find dealer to determine action order
        const dealerIdx = players.findIndex(p => p.isDealer);
        let nextPos = (dealerIdx + 1) % players.length;
        let attempts = 0;
        while (attempts < 7) {
          const player = players[nextPos];
          if (!player.isFolded && player.chips > 0 && !player.hasActed) {
            setPlayers(prev => prev.map((p, i) => ({
              ...p,
              isActive: i === nextPos
            })));
            break;
          }
          nextPos = (nextPos + 1) % players.length;
          attempts++;
        }
      } else {
        // Edge case: No one can act but round marked incomplete
        // This can happen due to state inconsistency - force advance street
        // Check if all players with chips have actually matched the bet or are all-in
        const playersWithChips = activePlayers.filter(p => p.chips > 0);
        const allMatched = playersWithChips.every(p => 
          p.currentBet === gameState.currentBet || p.hasActed
        );
        if (allMatched || playersWithChips.length <= 1) {
          // Safe to advance street
          setTimeout(() => advanceStreet(), 100);
        }
      }
    }
  }, [players, gameState, gameStarted, replayMode, advanceStreet]);

  const handleFold = () => {
    if (!userPlayer || userPlayer.chips <= 0) return; // Can't act if all-in
    processAction('fold');
  };
  const handleCheck = () => {
    if (!userPlayer || userPlayer.chips <= 0) return; // Can't act if all-in
    processAction('check');
  };
  const handleCall = () => {
    if (!userPlayer || userPlayer.chips <= 0) return; // Can't act if all-in
    processAction('call');
  };
  const handleRaise = (amount: number) => {
    if (!userPlayer || userPlayer.chips <= 0) return; // Can't act if all-in
    processAction('raise', amount);
  };


  const callAmount = userPlayer ? gameState.currentBet - userPlayer.currentBet : 0;
  const canCheck = callAmount === 0;

  // Show interactive tutorial if active
  if (interactiveTutorial) {
    return <InteractiveTutorial onExit={() => setInteractiveTutorial(false)} />;
  }

  // Show tutorial if in tutorial mode
  if (tutorialMode) {
    return <TutorialReader onExit={() => setTutorialMode(false)} />;
  }

  // Only this Hand's entries belong in the coach's record.
  const lastHandStart = actionLog.map(e => e.message.startsWith('--- Hand')).lastIndexOf(true);
  const handLog = actionLog.slice(Math.max(0, lastHandStart + 1));
  const waitingFor = !gameStarted
    ? undefined
    : handWinner
      ? 'Hand complete.'
      : activePlayer && activePlayer.position !== 0
        ? `Waiting for ${activePlayer.positionName}...`
        : userPlayer?.isFolded
          ? 'You folded. Watch how the hand plays out.'
          : undefined;

  if (!gameStarted) {
    return (
      <Menu
        play={[
          { title: 'Practice Mode', desc: 'Play individual hands with fresh chips each time', onClick: () => startNewGame(false) },
          { title: 'Full Game', desc: 'Play until one player has all the chips', onClick: () => startNewGame(true) },
          { title: 'Play with Friends', desc: 'Sit at a table with other people, or invite friends with a link', onClick: () => goTo({ kind: 'lobby' }) },
        ]}
        learn={[
          { title: 'Tutorial', desc: "Learn Texas Hold'em from scratch", onClick: () => setTutorialMode(true) },
          { title: 'Interactive Tutorial', desc: 'Learn by playing guided hands', onClick: () => setInteractiveTutorial(true) },
        ]}
      />
    );
  }

  const exitToMenu = () => { setIsPaused(false); setGameStarted(false); setGameWinner(null); };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-room text-ivory">
      {/* Header */}
      <header className="flex min-h-[56px] items-center gap-2 border-b border-ivory/10 px-2 sm:gap-4 sm:px-4">
        <button type="button" onClick={exitToMenu} className="btn-ghost px-3" aria-label="Back to menu">
          <ChevronLeft size={20} aria-hidden="true" />
          <span className="hidden sm:inline">Menu</span>
        </button>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-[15px] font-extrabold">
            {fullGameMode ? `Full game · Hand ${handNumber}` : 'Practice'}
          </div>
          <div className="truncate text-[12px] tabular-nums text-mute">
            Blinds ${smallBlind}/${bigBlind}
            {fullGameMode && (
              <span className="hidden sm:inline">
                {' '}· Level {blindLevel + 1} · next level in {handsPerLevel - ((handNumber - 1) % handsPerLevel)} hands
              </span>
            )}
          </div>
        </div>
        {replayMode && (
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 px-2 text-[13px] font-semibold text-mute">
            <input
              type="checkbox"
              checked={showAllHands}
              onChange={(e) => setShowAllHands(e.target.checked)}
              className="h-4 w-4 accent-[#9BCDB4]"
            />
            <span className="hidden sm:inline">Show all hands</span>
            <span className="sm:hidden">Show all</span>
          </label>
        )}
        {fullGameMode ? (
          <>
            <button type="button" onClick={() => setIsPaused(!isPaused)} className="btn-quiet px-3 sm:px-4" aria-label={isPaused ? 'Resume' : 'Pause'}>
              {isPaused ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}
              <span className="hidden sm:inline">{isPaused ? 'Resume' : 'Pause'}</span>
            </button>
            <button type="button" onClick={() => { setIsPaused(false); startNewGame(true); }} className="btn-ghost px-3 sm:px-4" aria-label="Restart game">
              <RotateCcw size={18} aria-hidden="true" />
              <span className="hidden sm:inline">Restart</span>
            </button>
          </>
        ) : (
          <button type="button" onClick={() => startNewGame(false)} className="btn-quiet px-3 sm:px-4">
            New hand
          </button>
        )}
      </header>

      <div className="flex min-h-0 flex-1">
        <main className="relative flex min-w-0 flex-1 items-center justify-center px-1 py-2 sm:px-6 sm:py-4">
          <div className="grid h-full w-full place-items-center [container-type:size]">
          <TableView
            players={players}
            communityCards={gameState.communityCards}
            pot={gameState.pot}
            street={gameState.street}
            reveal={showAllHands || (replayMode && gameState.street === 'showdown')}
            overlay={
              handWinner && !gameWinner ? (
                <div className="pointer-events-none absolute inset-x-0 top-[58%] z-30 flex justify-center px-4" aria-live="polite">
                  <div className="animate-rise rounded-2xl bg-room/95 px-5 py-3 text-center shadow-lift ring-1 ring-ivory/15">
                    <p className="text-[16px] font-extrabold sm:text-[18px]">{handWinner}</p>
                    {fullGameMode && (
                      <p className="mt-1 text-[13px] text-mute">{isPaused ? 'Paused. Resume to continue.' : 'Next hand starting...'}</p>
                    )}
                  </div>
                </div>
              ) : null
            }
          />
          </div>
        </main>
        <CoachColumn advice={currentOptimalPlay} positionTip={currentPositionTip} log={handLog} waitingFor={waitingFor} />
      </div>

      <CoachSheet advice={currentOptimalPlay} positionTip={currentPositionTip} log={handLog} waitingFor={waitingFor} />
      <ActionBar
        onFold={handleFold}
        onCheck={handleCheck}
        onCall={handleCall}
        onRaise={handleRaise}
        callAmount={callAmount}
        minRaise={gameState.minRaise}
        maxRaise={userPlayer?.chips ?? 0}
        canCheck={canCheck}
        disabled={!isUserTurn || replayMode || !userPlayer || userPlayer.chips <= 0}
        bigBlind={bigBlind}
        pot={gameState.pot}
        waitingFor={waitingFor}
      />

      {/* Game over */}
      {gameWinner && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="game-over">
          <div className="w-full max-w-sm animate-rise rounded-2xl bg-room-2 p-7 text-center shadow-lift ring-1 ring-ivory/10">
            <h2 id="game-over" className="text-[28px] font-extrabold tracking-[-0.02em]">Game over</h2>
            <p className="mt-2 text-[17px] text-mute">{gameWinner}</p>
            <div className="mt-6 grid gap-2">
              <button type="button" className="btn-primary" onClick={() => startNewGame(true)}>New game</button>
              <button type="button" className="btn-quiet" onClick={() => startNewGame(false)}>Practice mode</button>
              <button type="button" className="btn-ghost" onClick={exitToMenu}>Back to menu</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

function App() {
  const route = useRoute();
  if (route.kind === 'lobby') {
    return <Lobby onBack={() => goTo({ kind: 'home' })} onOpenTable={(id) => goTo({ kind: 'table', id })} />;
  }
  if (route.kind === 'table') {
    return <MultiplayerTable key={route.id} tableId={route.id} onExit={() => goTo({ kind: 'lobby' })} />;
  }
  return <PokerTable />;
}

export default App;
