'use strict';
window.TotiGame = (() => {
const DAY = 24 * 60 * 60 * 1000;
const WEEKS = [
  { hint: 'A tasty meal is all Toti needs to feel better.', words: ['Good food,', 'good', 'mood.'], pieces: [1, 2, 0] },
  { hint: 'Save a little something for Toti at the end of the meal.', words: ['The last', 'bite is', 'mine.'], pieces: [2, 0, 1] },
  { hint: 'Toti wants dinner delivered right to her spot.', words: ['Bring', 'the food', 'here.'], pieces: [1, 0, 2] },
  { hint: 'Toti’s plans include a meal and a snooze, in that order.', words: ['Eat first,', 'nap', 'later.'], pieces: [2, 1, 0] },
];

const WEEK = 7 * DAY;
const cairoClock = new Intl.DateTimeFormat('en', {
  timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
  fractionalSecondDigits: 3, hourCycle: 'h23',
});

function freshGame() {
  const game = {
    startedAt: null, startMonth: 0, demoOffset: 0, round: 0, now: 0,
    serial: 1000, orders: [], progress: {},
  };
  addOrder(game);
  return game;
}

function currentWeek(game) {
  return WEEKS[game.round % WEEKS.length];
}

function stateOfRound(game) {
  return game.progress[game.round] ?? { pieces: [], solved: false };
}

function addOrder(game) {
  const order = { code: 'GT-' + ++game.serial, round: game.round, used: false, status: 'delivered' };
  game.orders.push(order);
  return order.code;
}

function cairoWallTime(timestamp) {
  const parts = Object.fromEntries(cairoClock.formatToParts(timestamp).map(part => [part.type, part.value]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour,
    parts.minute, parts.second, parts.fractionalSecond);
}

function addCalendarMonths(timestamp, months) {
  if (months === 0) return timestamp;
  const target = new Date(cairoWallTime(timestamp));
  const day = target.getUTCDate();
  target.setUTCDate(1);
  target.setUTCMonth(target.getUTCMonth() + months + 1);
  target.setUTCDate(0);
  target.setUTCDate(Math.min(day, target.getUTCDate()));

  const desired = target.getTime();
  const candidate = desired - (cairoWallTime(desired) - desired);
  const adjusted = candidate + desired - cairoWallTime(candidate);
  // If daylight saving skips this wall time, use the later instant.
  return cairoWallTime(adjusted) === desired ? adjusted : Math.max(candidate, adjusted);
}

function restoreGame(game, wallTime = Date.now()) {
  if ('startedAt' in game) return game;
  const startMonth = Math.floor(game.round / WEEKS.length);
  const previousMonths = startMonth * WEEKS.length * WEEK;
  const elapsed = game.now - previousMonths;
  const started = elapsed > 0 || Object.keys(game.progress).length > 0 || startMonth > 0;
  return {
    ...game, startedAt: started ? wallTime - elapsed : null, startMonth, demoOffset: 0,
    now: elapsed,
    lastClaimAt: game.lastClaimAt == null ? null : game.lastClaimAt - previousMonths,
  };
}

function monthStart(game, month) {
  return addCalendarMonths(game.startedAt, month - game.startMonth);
}

function roundSchedule(game) {
  if (game.startedAt == null) return null;
  const month = Math.floor(game.round / WEEKS.length);
  const index = game.round % WEEKS.length;
  const first = monthStart(game, month);
  const monthEnd = monthStart(game, month + 1);
  const current = first + index * WEEK;
  const closes = Math.min(current + WEEK, monthEnd);
  return {
    current, closes,
    next: index === WEEKS.length - 1 ? monthEnd : first + (index + 1) * WEEK,
    monthEnd,
    closed: game.startedAt + game.now >= closes,
    nextMonth: index === WEEKS.length - 1,
  };
}

function syncGame(game, wallTime = Date.now()) {
  if (game.startedAt == null) return false;
  const oldRound = game.round;
  const timestamp = Math.max(game.startedAt + game.now, wallTime + game.demoOffset);
  game.now = timestamp - game.startedAt;
  let month = Math.floor(oldRound / WEEKS.length);
  while (timestamp >= monthStart(game, month + 1)) month++;
  const week = Math.min(WEEKS.length - 1, Math.floor((timestamp - monthStart(game, month)) / WEEK));
  game.round = month * WEEKS.length + week;
  if (game.round === oldRound) return false;
  addOrder(game);
  return true;
}

function simulateTime(game, interval, wallTime = Date.now()) {
  if (game.startedAt == null || interval <= 0) return false;
  game.demoOffset = Math.max(game.demoOffset, game.startedAt + game.now - wallTime) + interval;
  if (!syncGame(game, wallTime)) addOrder(game);
  return true;
}

function redeemOrder(game, input, wallTime = Date.now()) {
  syncGame(game, wallTime);
  const order = game.orders.find(item => item.code === input.trim().toUpperCase());
  if (!order || order.status !== 'delivered') return { error: 'invalid' };
  if (order.round !== game.round) return { error: 'old' };
  const progress = stateOfRound(game);
  const week = currentWeek(game);
  const schedule = roundSchedule(game);
  if (progress.solved || schedule?.closed) return { error: 'waiting', opensAt: schedule.next };
  if (order.used) return { error: 'used' };
  if (progress.pieces.length >= week.words.length) return { error: 'full' };
  if (game.lastClaimAt != null && game.now - game.lastClaimAt < DAY) {
    return { error: 'cooldown', opensAt: game.startedAt + game.lastClaimAt + DAY };
  }
  if (game.startedAt == null) game.startedAt = wallTime;
  const index = week.pieces[progress.pieces.length];
  order.used = true;
  game.lastClaimAt = game.now;
  progress.pieces.push(index);
  game.progress[game.round] = progress;
  return { word: week.words[index] };
}

function solve(game, chosen, wallTime = Date.now()) {
  if (syncGame(game, wallTime)) return 'new-week';
  const progress = stateOfRound(game);
  if (progress.solved) return 'solved';
  if (roundSchedule(game)?.closed || progress.pieces.length !== currentWeek(game).words.length) return 'locked';
  if (chosen.length !== progress.pieces.length || !chosen.every((index, slot) => index === slot)) return 'wrong';
  progress.solved = true;
  return 'correct';
}

function monthProgress(game) {
  const month = Math.floor(game.round / WEEKS.length);
  const first = month * WEEKS.length;
  const completed = WEEKS.map((_, index) => Boolean(game.progress[first + index]?.solved));
  return { month, completed, total: completed.filter(Boolean).length };
}

function monthlyWins(game) {
  const months = new Set();
  for (const [round, progress] of Object.entries(game.progress)) {
    const month = Math.floor(Number(round) / WEEKS.length);
    if (progress.mealsClaimed || progress.medal) months.add(month);
  }
  return months;
}

function claimMeals(game, wallTime = Date.now()) {
  if (syncGame(game, wallTime)) return false;
  const month = monthProgress(game);
  if (month.total !== WEEKS.length || monthlyWins(game).has(month.month)) return false;
  game.progress[game.round].mealsClaimed = true;
  return true;
}

return { DAY, WEEKS, freshGame, currentWeek, stateOfRound, addOrder, restoreGame, roundSchedule, syncGame, simulateTime, redeemOrder, solve, monthProgress, monthlyWins, claimMeals };
})();
