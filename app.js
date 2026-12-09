"use strict";

const SUITS = ["S", "H", "D", "C"];
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const VALUE = (card) => Math.min(card % 13 + 1, 10);
const RANK = (card) => card % 13 + 1;
const SUIT = (card) => Math.floor(card / 13);

const ui = {
  aiScore: document.querySelector("#ai-score"),
  humanScore: document.querySelector("#human-score"),
  aiPlayer: document.querySelector("#ai-player"),
  humanPlayer: document.querySelector("#human-player"),
  aiHandLabel: document.querySelector("#ai-hand-label"),
  humanHandLabel: document.querySelector("#human-hand-label"),
  pegBoard: document.querySelector("#peg-board"),
  aiHand: document.querySelector("#ai-hand"),
  humanHand: document.querySelector("#human-hand"),
  aiHandCount: document.querySelector("#ai-hand-count"),
  selectionHelp: document.querySelector("#selection-help"),
  playCount: document.querySelector("#play-count"),
  cribStatus: document.querySelector("#crib-status"),
  playedCards: document.querySelector("#played-cards"),
  cutCard: document.querySelector("#cut-card"),
  message: document.querySelector("#message"),
  action: document.querySelector("#action"),
  hint: document.querySelector("#hint"),
  install: document.querySelector("#install")
};

function randomDealer() {
  return Math.random() < 0.5 ? "human" : "ai";
}

const state = {
  phase: "ready",
  scores: { human: 0, ai: 0 },
  previousScores: { human: 0, ai: 0 },
  dealer: randomDealer(),
  deck: [],
  humanHand: [],
  aiHand: [],
  showHands: { human: [], ai: [] },
  humanDiscards: [],
  aiDiscards: [],
  crib: [],
  cut: null,
  selected: new Set(),
  count: 0,
  played: [],
  lastPlayer: null,
  turn: null,
  humanPassed: false,
  computerPassed: false,
  awaitingGo: false,
  awaiting31: false,
  showOrder: [],
  showIndex: 0,
  winner: null
};

function cardName(card) {
  return `${RANKS[RANK(card) - 1]}${SUITS[SUIT(card)]}`;
}

function sortHand(cards) {
  return [...cards].sort((a, b) => RANK(a) - RANK(b) || SUIT(a) - SUIT(b));
}

function pegPosition(player, score) {
  if (score <= 0) return { lane: player === "ai" ? 0 : 3, row: 0 };
  if (score >= 121) return { lane: player === "ai" ? 1 : 2, row: 0 };
  const lap = Math.floor((score - 1) / 30);
  const lane = player === "ai" ? lap % 2 : 3 - lap % 2;
  const progress = (score - 1) % 30;
  return { lane, row: lap % 2 === 0 ? progress + 1 : 30 - progress };
}

function renderPegBoard() {
  const lanes = [];
  ui.pegBoard.replaceChildren();
  for (let laneIndex = 0; laneIndex < 4; laneIndex++) {
    const lane = document.createElement("div");
    lane.className = "peg-lane";
    lanes.push([]);
    for (let row = 30; row >= 0; row--) {
      const hole = document.createElement("span");
      hole.className = "hole";
      hole.setAttribute("aria-hidden", "true");
      lanes[laneIndex][row] = hole;
      lane.append(hole);
      if (row > 1 && row % 5 === 1) {
        const gap = document.createElement("span");
        gap.className = "hole-gap";
        gap.setAttribute("aria-hidden", "true");
        lane.append(gap);
      }
    }
    ui.pegBoard.append(lane);
  }

  for (const player of ["ai", "human"]) {
    const scores = [state.previousScores[player], state.scores[player]];
    for (let index = 0; index < scores.length; index++) {
      const score = scores[index];
      if (index === 0 && score === state.scores[player]) continue;
      const { lane, row } = pegPosition(player, score);
      const peg = document.createElement("span");
      peg.className = `peg ${player === "ai" ? "computer" : "player"}${index === 0 ? " previous" : ""}`;
      peg.setAttribute("aria-hidden", "true");
      lanes[lane][row].append(peg);
    }
  }
}

function createCard(card, { back = false, selectable = false, selected = false } = {}) {
  const element = document.createElement(selectable ? "button" : "span");
  element.className = `card${back ? " back" : ""}${selected ? " selected" : ""}${selectable ? "" : " inert"}`;
  if (selectable) {
    element.type = "button";
    element.dataset.card = String(card);
    element.setAttribute("aria-label", cardName(card));
    element.setAttribute("aria-pressed", String(selected));
  } else {
    element.setAttribute("aria-label", back ? "Face-down card" : cardName(card));
    element.setAttribute("role", "img");
  }
  if (!back) {
    const rank = RANK(card) - 1;
    const suit = SUIT(card);
    element.style.backgroundPosition = `${rank * 100 / 12}% ${suit * 100 / 3}%`;
  }
  return element;
}

function renderCards(container, cards, options = {}) {
  container.replaceChildren(...cards.map((card) => createCard(card, options)));
}

function render() {
  ui.aiScore.textContent = String(state.scores.ai);
  ui.humanScore.textContent = String(state.scores.human);
  ui.aiPlayer.className = `board-player${state.dealer === "ai" ? " dealer" : ""}`;
  ui.humanPlayer.className = `board-player${state.dealer === "human" ? " dealer" : ""}`;
  ui.aiPlayer.setAttribute("aria-label", `Computer${state.dealer === "ai" ? ", dealer" : ""}, score ${state.scores.ai}`);
  ui.humanPlayer.setAttribute("aria-label", `You${state.dealer === "human" ? ", dealer" : ""}, score ${state.scores.human}`);
  renderPegBoard();

  const gameInProgress = ["discard", "cut", "peg", "show"].includes(state.phase);
  const showTarget = state.phase === "show" ? state.showOrder[state.showIndex] : null;
  const computerCrib = showTarget === "crib" && state.dealer === "ai";
  const showHumanCards = showTarget === "human" ? state.showHands.human
    : showTarget === "crib" && state.dealer === "human" ? state.crib
      : gameInProgress && state.phase !== "show" ? state.humanHand : [];
  const showAiCards = showTarget === "ai" ? state.showHands.ai : computerCrib ? state.crib : [];
  const aiCards = showAiCards.length ? showAiCards : gameInProgress && state.phase !== "show" ? state.aiHand : [];
  const aiFaceDown = !showAiCards.length;

  ui.aiHandLabel.textContent = computerCrib ? "My crib"
    : showTarget === "ai" ? "My hand" : "My (computer's) hand";
  ui.humanHandLabel.textContent = showTarget === "crib" && state.dealer === "human"
    ? "Your crib" : "Your hand";
  renderCards(ui.aiHand, sortHand(aiCards), { back: aiFaceDown });
  ui.aiHandCount.textContent = aiFaceDown && aiCards.length ? `${aiCards.length} cards` : "";
  renderCards(ui.humanHand, sortHand(showHumanCards), {
    selectable: state.phase === "discard" || (state.phase === "peg" && state.turn === "human" && hasLegalPlay("human")),
    selected: false
  });
  if (state.phase === "discard") {
    ui.humanHand.replaceChildren(...sortHand(state.humanHand).map((card) =>
      createCard(card, { selectable: true, selected: state.selected.has(card) })));
    ui.selectionHelp.textContent = `${state.selected.size}/2 selected`;
  } else if (state.phase === "peg" && state.turn === "human" && hasLegalPlay("human")) {
    ui.humanHand.replaceChildren(...sortHand(state.humanHand).map((card) =>
      createCard(card, { selectable: VALUE(card) + state.count <= 31, selected: state.selected.has(card) })));
    ui.selectionHelp.textContent = "Choose a card";
  } else {
    ui.selectionHelp.textContent = "";
  }

  renderCards(ui.playedCards, state.played);
  ui.playCount.textContent = `Count: ${state.count}`;
  ui.cribStatus.textContent = gameInProgress && state.phase !== "show"
    ? `${state.dealer === "human" ? "Your" : "Computer's"} crib` : "";
  ui.cutCard.replaceChildren();
  if (state.cut !== null) {
    ui.cutCard.append(createCard(state.cut));
  } else if (state.phase !== "complete") {
    ui.cutCard.append(createCard(0, { back: true }));
  }

  ui.message.textContent = messageForPhase(showTarget);
  ui.hint.hidden = !["discard", "peg"].includes(state.phase)
    || (state.phase === "peg" && (state.turn !== "human" || state.awaitingGo || state.awaiting31));
  ui.action.disabled = false;
  switch (state.phase) {
    case "ready":
      ui.action.textContent = "Deal cards";
      break;
    case "discard":
      ui.action.textContent = "Send to crib";
      ui.action.disabled = state.selected.size !== 2;
      break;
    case "cut":
      ui.action.textContent = "Cut deck";
      break;
    case "showReady":
      ui.action.textContent = "Continue";
      break;
    case "peg": {
      const legal = hasLegalPlay("human");
      if (state.awaiting31 || state.awaitingGo) {
        ui.action.textContent = "Continue";
      } else if (state.turn !== "human") {
        ui.action.textContent = "Computer's turn";
        ui.action.disabled = true;
      } else if (!legal) {
        ui.action.textContent = "Say Go";
      } else {
        ui.action.textContent = "Play card";
        ui.action.disabled = ![...state.selected].some((card) =>
          state.humanHand.includes(card) && VALUE(card) + state.count <= 31);
      }
      break;
    }
    case "show":
      ui.action.textContent = "Continue";
      break;
    case "complete":
      ui.action.textContent = "New game";
      break;
  }
}

function messageForPhase(showTarget) {
  switch (state.phase) {
    case "ready": return "Deal a new hand to start playing.";
    case "discard": return `Choose 2 cards to discard to ${state.dealer === "human" ? "your" : "the computer's"} crib.`;
    case "cut": return "Your cards are set. Cut the deck to begin pegging.";
    case "showReady": return "Play is over. Press Continue to count the hands.";
    case "peg":
      if (state.awaiting31) {
        return handIsEmpty()
          ? "31! Press Continue before counting the hands."
          : "31! Press Continue to begin the next count.";
      }
      if (state.awaitingGo) return "Go. The computer can't play. Press Continue to score the point.";
      if (state.computerPassed) return "The computer says Go. Play a card, or say Go if you can't.";
      if (state.turn !== "human") return "The computer is thinking…";
      if (!hasLegalPlay("human")) return "You can't play without going over 31. Say Go.";
      return "Play a card without taking the count over 31.";
    case "show": {
      const points = showPoints(showTarget);
      if (showTarget === "crib") {
        return `${state.dealer === "human" ? "Your" : "My"} crib scores ${points}. Press Continue.`;
      }
      return `${showTarget === "human" ? "Your" : "My"} hand scores ${points}. Press Continue.`;
    }
    case "complete": return state.winner === "human" ? "You win! First to 121." : "The computer wins this game.";
    default: return "";
  }
}

function freshDeck() {
  const cards = Array.from({ length: 52 }, (_, card) => card);
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

function startHand() {
  if (state.phase === "complete") {
    state.scores.human = 0;
    state.scores.ai = 0;
    state.previousScores = { human: 0, ai: 0 };
    state.dealer = randomDealer();
  }
  state.deck = freshDeck();
  state.humanHand = sortHand(Array.from({ length: 6 }, () => state.deck.pop()));
  state.aiHand = sortHand(Array.from({ length: 6 }, () => state.deck.pop()));
  state.showHands = { human: [], ai: [] };
  state.aiDiscards = chooseDiscards(state.aiHand);
  state.aiHand = state.aiHand.filter((card) => !state.aiDiscards.includes(card));
  state.humanDiscards = [];
  state.crib = [];
  state.cut = null;
  state.selected.clear();
  state.count = 0;
  state.played = [];
  state.lastPlayer = null;
  state.turn = null;
  state.humanPassed = false;
  state.computerPassed = false;
  state.awaitingGo = false;
  state.awaiting31 = false;
  state.winner = null;
  state.phase = "discard";
  render();
}

function scoreHand(hand, cut, isCrib = false) {
  const cards = [...hand, cut];
  if (cards.length !== 5) return 0;
  let score = 0;

  for (let mask = 1; mask < 32; mask++) {
    let sum = 0;
    const subset = [];
    for (let i = 0; i < 5; i++) {
      if (mask & (1 << i)) {
        sum += VALUE(cards[i]);
        subset.push(RANK(cards[i]));
      }
    }
    if (sum === 15) score += 2;
    if (subset.length === 2 && subset[0] === subset[1]) score += 2;
  }

  const rankCounts = new Map();
  for (const card of cards) rankCounts.set(RANK(card), (rankCounts.get(RANK(card)) || 0) + 1);
  for (let length = 5; length >= 3; length--) {
    let runScore = 0;
    for (let start = 1; start + length <= 14; start++) {
      let multiplicity = 1;
      for (let rank = start; rank < start + length; rank++) {
        multiplicity *= rankCounts.get(rank) || 0;
        if (!multiplicity) break;
      }
      runScore += length * multiplicity;
    }
    if (runScore) {
      score += runScore;
      break;
    }
  }

  const suit = SUIT(hand[0]);
  if (hand.every((card) => SUIT(card) === suit)) {
    if (SUIT(cut) === suit) score += 5;
    else if (!isCrib) score += 4;
  }
  if (hand.some((card) => RANK(card) === 11 && SUIT(card) === SUIT(cut))) score++;
  return score;
}

function chooseDiscards(cards) {
  let bestDiscard = cards.slice(0, 2);
  let bestAverage = -1;
  for (let first = 0; first < cards.length - 1; first++) {
    for (let second = first + 1; second < cards.length; second++) {
      const discard = [cards[first], cards[second]];
      const kept = cards.filter((card) => !discard.includes(card));
      let total = 0;
      let cuts = 0;
      for (let cut = 0; cut < 52; cut++) {
        if (cards.includes(cut)) continue;
        total += scoreHand(kept, cut);
        cuts++;
      }
      const average = total / cuts;
      if (average > bestAverage) {
        bestAverage = average;
        bestDiscard = discard;
      }
    }
  }
  return bestDiscard;
}

function sendDiscardToCrib() {
  state.humanDiscards = [...state.selected];
  state.humanHand = state.humanHand.filter((card) => !state.humanDiscards.includes(card));
  state.crib = sortHand([...state.aiDiscards, ...state.humanDiscards]);
  state.selected.clear();
  state.phase = "cut";
  render();
}

function cutDeck() {
  state.cut = state.deck.pop();
  state.showHands = { human: sortHand(state.humanHand), ai: sortHand(state.aiHand) };
  state.phase = "peg";
  state.played = [];
  state.count = 0;
  state.turn = state.dealer === "human" ? "ai" : "human";
  state.humanPassed = false;
  state.computerPassed = false;
  state.awaitingGo = false;
  state.awaiting31 = false;

  if (RANK(state.cut) === 11) {
    addPoints(state.dealer, 2);
  }
  if (state.phase === "peg" && state.turn === "ai") advanceComputer();
  render();
}

function hasLegalPlay(player) {
  const hand = player === "human" ? state.humanHand : state.aiHand;
  return hand.some((card) => VALUE(card) + state.count <= 31);
}

function peggingScore(card) {
  const total = state.count + VALUE(card);
  let score = total === 15 || total === 31 ? 2 : 0;
  let sameRank = 1;
  for (let i = state.played.length - 1; i >= 0; i--) {
    if (RANK(state.played[i]) !== RANK(card)) break;
    sameRank++;
  }
  if (sameRank === 2) score += 2;
  else if (sameRank === 3) score += 6;
  else if (sameRank === 4) score += 12;

  const ranks = [...state.played.map(RANK), RANK(card)];
  for (let length = ranks.length; length >= 3; length--) {
    const suffix = ranks.slice(-length);
    const unique = [...new Set(suffix)].sort((a, b) => a - b);
    if (unique.length === length && unique[length - 1] - unique[0] + 1 === length) {
      score += length;
      break;
    }
  }
  return score;
}

function chooseComputerPlay() {
  const legal = state.aiHand.filter((card) => VALUE(card) + state.count <= 31);
  if (!legal.length) return null;
  let best = legal[0];
  let bestScore = -Infinity;
  for (const card of legal) {
    const immediate = peggingScore(card);
    const total = state.count + VALUE(card);
    const preference = immediate * 10 - (total === 5 ? 2 : 0) - VALUE(card) / 100;
    if (preference > bestScore) {
      bestScore = preference;
      best = card;
    }
  }
  return best;
}

function playCard(player, card) {
  const hand = player === "human" ? state.humanHand : state.aiHand;
  if (!hand.includes(card) || state.count + VALUE(card) > 31) return;
  const countBefore = state.count;
  const points = peggingScore(card);
  hand.splice(hand.indexOf(card), 1);
  state.played.push(card);
  state.count += VALUE(card);
  state.lastPlayer = player;
  state.selected.clear();
  if (state.count === 31) state.awaiting31 = true;
  addPoints(player, points);
  if (state.phase === "complete" && !state.awaiting31) return;

  if (state.awaiting31) {
    state.phase = "peg";
    state.turn = null;
    render();
    return;
  }
  if (state.phase === "complete") return;
  if (handIsEmpty()) {
    if (countBefore + VALUE(card) !== 31) addPoints(player, 1);
    if (state.phase !== "complete") beginShow();
    return;
  }
  state.turn = player === "human" ? "ai" : "human";
  if (state.turn === "ai") advanceComputer();
}

function handIsEmpty() {
  return state.humanHand.length === 0 && state.aiHand.length === 0;
}

function nextPlayerAfterLastCard() {
  const nextPlayer = state.lastPlayer === "human" ? "ai" : "human";
  if ((nextPlayer === "human" ? state.humanHand : state.aiHand).length) {
    return nextPlayer;
  }
  return state.humanHand.length ? "human" : "ai";
}

function advanceComputer() {
  while (state.phase === "peg") {
    const card = chooseComputerPlay();
    if (card !== null) {
      playCard("ai", card);
      if (state.phase !== "peg" || state.awaiting31) break;
      if (state.count === 0) {
        state.turn = state.humanHand.length ? "human" : "ai";
        if (state.turn === "human") break;
      }
      if (hasLegalPlay("human") && !state.humanPassed) {
        state.turn = "human";
        break;
      }
      continue;
    }

    state.computerPassed = true;
    state.turn = "human";
    if (state.humanHand.length > 0 && !state.humanPassed) break;
    state.awaitingGo = true;
    break;
  }
  render();
}

function closeCountForGo() {
  if (state.count < 31 && state.lastPlayer) addPoints(state.lastPlayer, 1);
  if (state.phase === "complete") return;
  state.count = 0;
  state.played = [];
  state.humanPassed = false;
  state.computerPassed = false;
  state.awaitingGo = false;
  state.awaiting31 = false;
  if (handIsEmpty()) {
    beginShow();
    return;
  }
  state.turn = nextPlayerAfterLastCard();
  if (state.turn === "ai") advanceComputer();
}

function continueAfter31() {
  state.awaiting31 = false;
  state.played = [];
  state.count = 0;
  state.humanPassed = false;
  state.computerPassed = false;
  if (state.winner) {
    state.phase = "complete";
    return;
  }
  if (handIsEmpty()) {
    beginShow();
    return;
  }

  state.turn = nextPlayerAfterLastCard();
  if (state.turn === "ai") advanceComputer();
}

function beginShow() {
  if (state.phase !== "peg") return;
  state.phase = "showReady";
  state.showOrder = state.dealer === "human" ? ["ai", "human", "crib"] : ["human", "ai", "crib"];
  state.showIndex = 0;
  render();
}

function scoreNextShow() {
  const target = state.showOrder[state.showIndex];
  const points = showPoints(target);
  const owner = target === "crib" ? state.dealer : target;
  addPoints(owner, points);
  if (state.phase === "complete") return;
  state.showIndex++;
  if (state.showIndex >= state.showOrder.length) {
    state.phase = "ready";
    state.dealer = state.dealer === "human" ? "ai" : "human";
    state.humanHand = [];
    state.aiHand = [];
    state.showHands = { human: [], ai: [] };
    state.crib = [];
    state.cut = null;
    state.played = [];
  }
  render();
}

function showPoints(target) {
  const cards = target === "crib" ? state.crib : state.showHands[target];
  return scoreHand(cards, state.cut, target === "crib");
}

function addPoints(player, points) {
  if (!points) return;
  state.previousScores[player] = state.scores[player];
  state.scores[player] += points;
  if (state.scores[player] >= 121) {
    state.winner = player;
    state.phase = "complete";
    state.selected.clear();
  }
}

function handleAction() {
  switch (state.phase) {
    case "ready":
    case "complete":
      startHand();
      break;
    case "discard":
      if (state.selected.size === 2) {
        sendDiscardToCrib();
      }
      break;
    case "cut":
      cutDeck();
      break;
    case "peg":
      if (state.awaiting31) {
        continueAfter31();
      } else if (state.awaitingGo) {
        state.awaitingGo = false;
        closeCountForGo();
      } else if (state.turn !== "human") return;
      else if (!hasLegalPlay("human")) {
        state.humanPassed = true;
        advanceComputer();
      } else {
        const selected = [...state.selected].find((card) =>
          state.humanHand.includes(card) && state.count + VALUE(card) <= 31);
        if (selected !== undefined) playCard("human", selected);
      }
      break;
    case "show":
      scoreNextShow();
      break;
    case "showReady":
      state.played = [];
      state.count = 0;
      state.phase = "show";
      break;
  }
  render();
}

function handleCardSelection(event) {
  const card = Number(event.currentTarget.dataset.card);
  if (state.phase === "discard") {
    if (state.selected.has(card)) state.selected.delete(card);
    else if (state.selected.size < 2) state.selected.add(card);
    render();
    return;
  }
  if (state.phase === "peg" && state.turn === "human" && VALUE(card) + state.count <= 31) {
    state.selected.clear();
    state.selected.add(card);
    render();
  }
}

document.addEventListener("click", (event) => {
  const card = event.target.closest("button.card");
  if (card) handleCardSelection({ currentTarget: card });
});
ui.action.addEventListener("click", handleAction);
ui.hint.addEventListener("click", () => {
  if (state.phase === "discard") {
    state.selected = new Set(chooseDiscards(state.humanHand));
  } else if (state.phase === "peg" && state.turn === "human") {
    const card = chooseComputerPlayForHuman();
    state.selected = new Set(card === null ? [] : [card]);
  }
  render();
});

function chooseComputerPlayForHuman() {
  const legal = state.humanHand.filter((card) => VALUE(card) + state.count <= 31);
  if (!legal.length) return null;
  return legal.reduce((best, card) =>
    peggingScore(card) > peggingScore(best) ? card : best, legal[0]);
}

let installPrompt = null;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  ui.install.hidden = false;
});
ui.install.addEventListener("click", async () => {
  if (!installPrompt) return;
  await installPrompt.prompt();
  installPrompt = null;
  ui.install.hidden = true;
});
window.addEventListener("appinstalled", () => {
  installPrompt = null;
  ui.install.hidden = true;
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch((error) => {
      console.error("Could not register the offline app worker:", error);
    });
  });
}

render();
