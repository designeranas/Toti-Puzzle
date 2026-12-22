(() => {
'use strict';
const { DAY, WEEKS, freshGame, restoreGame, currentWeek, stateOfRound, addOrder, roundSchedule, syncGame, simulateTime, redeemOrder, solve, monthProgress, monthlyWins, claimMeals } = window.TotiGame;

if (location.protocol === 'file:') document.documentElement.classList.add('local-file');
const key = 'gutty-toti-demo-v1';
const byId = id => document.getElementById(id);
const numeral = new Intl.NumberFormat('en').format;
let game;
try { game = restoreGame(JSON.parse(localStorage.getItem(key)) ?? freshGame()); }
catch { game = freshGame(); }
let selected = [];
let pinRequested = false;
const feedback = byId('feedback');
const cairoDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Cairo', day: 'numeric', month: 'long', year: 'numeric',
  hour: 'numeric', minute: '2-digit', hour12: true,
});
const date = timestamp => cairoDate.format(timestamp) + ' Cairo time';
const opens = schedule => (schedule.nextMonth ? 'Your next monthly challenge opens ' : 'Your next puzzle opens ') + date(schedule.next) + '.';
let renderedStatus;

function refreshClock() {
  if (syncGame(game)) {
    selected = [];
    message('');
  }
  const status = statusOfRound();
  if (status !== renderedStatus) update();
}

function statusOfRound() {
  return game.round + '-' + Boolean(roundSchedule(game)?.closed) + '-' + waitingForPiece();
}

function waitingForPiece() {
  return game.lastClaimAt != null && game.now < game.lastClaimAt + DAY;
}

function save() {
  try { localStorage.setItem(key, JSON.stringify(game)); }
  catch { /* The demo runs in memory when browser storage is unavailable. */ }
}

function message(text, kind = 'notice') {
  feedback.textContent = text;
  feedback.dataset.kind = kind;
  feedback.hidden = !text;
}

function render() {
  const week = currentWeek(game);
  const progress = stateOfRound(game);
  const month = monthProgress(game);
  const wins = monthlyWins(game);
  const weekNumber = game.round % WEEKS.length + 1;
  const schedule = roundSchedule(game);
  const closed = Boolean(schedule?.closed);
  const waiting = waitingForPiece();
  renderedStatus = statusOfRound();

  byId('week-tag').textContent = 'Week ' + numeral(weekNumber);
  byId('hint').textContent = 'Toti’s hint: ' + week.hint + '';
  byId('piece-count').textContent = numeral(progress.pieces.length) + ' of ' + numeral(week.words.length);
  byId('pieces').replaceChildren(...week.pieces.map((piece, slot) => {
    const wrap = document.createElement('div');
    wrap.setAttribute('role', 'listitem');
    const tile = document.createElement('button');
    tile.className = 'tile';
    tile.type = 'button';
    const hasPiece = progress.pieces.includes(piece);
    const position = selected.indexOf(piece);
    tile.textContent = hasPiece ? week.words[piece] : '?';
    tile.disabled = !hasPiece || progress.solved || closed;
    if (!hasPiece) tile.setAttribute('aria-label', 'Piece ' + numeral(slot + 1) + ' is locked');
    if (hasPiece) tile.setAttribute('aria-pressed', String(position >= 0));
    if (position >= 0) tile.classList.add('selected');
    tile.addEventListener('click', () => {
      selected = position >= 0 ? selected.filter(id => id !== piece) : [...selected, piece];
      const selector = '#pieces [role="listitem"]:nth-child(' + (slot + 1) + ') button';
      render();
      document.querySelector(selector).focus();
    });
    wrap.append(tile);
    return wrap;
  }));
  const answer = byId('answer-preview');
  answer.hidden = !selected.length || progress.solved || closed;
  answer.textContent = 'Your answer: ' + selected.map(index => week.words[index]).join(' ');
  byId('check-answer').hidden = selected.length !== week.words.length || progress.solved || closed;
  byId('coupon').hidden = !progress.solved;
  byId('coupon-code').textContent = 'TOTI10-W' + (game.round + 1);
  byId('demo-login').hidden = Boolean(game.verified);
  byId('send-pin').hidden = pinRequested;
  byId('verify-pin').hidden = !pinRequested;
  byId('claim').hidden = !game.verified || closed || progress.pieces.length >= week.words.length;
  byId('add-order').disabled = progress.solved || closed;
  byId('puzzle-schedule').textContent = schedule
    ? (progress.solved || closed ? opens(schedule) : 'This puzzle closes ' + date(schedule.closes) + '.')
    : 'Your monthly challenge starts when you unlock your first piece.';
  byId('month-schedule').textContent = schedule
    ? 'This challenge ends ' + date(schedule.monthEnd) + '.'
    : 'A new puzzle opens each week from the day you start.';

  const ready = game.orders.find(order => !order.used && order.round === game.round && order.status === 'delivered');
  const code = ready?.code ?? '';
  byId('order-info').textContent = waiting
    ? 'Next piece available ' + date(game.startedAt + game.lastClaimAt + DAY) + '.'
    : (code ? 'Available code: ' + code : 'Add an order from Demo Tools.');
  byId('order').value = code;
  byId('month-progress').textContent = numeral(month.total) + ' of ' + numeral(WEEKS.length);
  byId('month-track').replaceChildren(...month.completed.map(done => {
    const marker = document.createElement('span');
    marker.classList.toggle('done', done);
    return marker;
  }));
  byId('month-earned').hidden = !wins.has(month.month);
  byId('month-earned').textContent = 'You claimed a full day of free meals! Demo code: TOTIDAY-M' + (month.month + 1) + '.';
  byId('claim-meals').hidden = month.total !== WEEKS.length || wins.has(month.month);
  byId('win-count').textContent = numeral(Math.min(wins.size, 3)) + ' of ' + numeral(3);
  byId('bonus-earned').hidden = wins.size < 3;
  byId('clock').textContent = 'Month ' + numeral(month.month + 1) + ' · Week ' + numeral(weekNumber) +
    ' · Day ' + numeral(schedule ? Math.floor((game.startedAt + game.now - schedule.current) / DAY) + 1 : 1);
}

function update() {
  save();
  render();
}

byId('send-pin').addEventListener('click', () => {
  pinRequested = true;
  render();
  byId('pin').focus();
});
byId('verify-pin').addEventListener('submit', event => {
  event.preventDefault();
  if (byId('pin').value.trim() !== '4321') {
    message('Use the demo code shown above the field.');
    return;
  }
  game.verified = true;
  update();
  message('Demo number verified. You can unlock your first piece.', 'success');
  byId('order').focus();
});

byId('claim').addEventListener('submit', event => {
  event.preventDefault();
  const code = byId('order').value;
  refreshClock();
  const result = redeemOrder(game, code);
  if (result.word) {
    update();
    message('You unlocked “' + result.word + '”', 'success');
    if (byId('claim').hidden) byId('pieces').querySelector('button').focus();
    return;
  }
  const messages = {
    invalid: 'No delivered demo order matches that code.',
    used: 'That code has already unlocked a piece.',
    old: 'That order code belongs to a previous week.',
    full: 'You’ve already unlocked all the pieces for this week.',
    cooldown: result.error === 'cooldown' ? 'You can unlock another piece on ' + date(result.opensAt) + '.' : '',
    waiting: result.error === 'waiting' ? opens(roundSchedule(game)) : '',
  };
  message(messages[result.error]);
});

byId('check-answer').addEventListener('click', () => {
  const result = solve(game, selected);
  if (result === 'new-week' || (result === 'locked' && roundSchedule(game)?.closed)) {
    selected = [];
    update();
    message(result === 'new-week' ? 'Your new puzzle is open.' : opens(roundSchedule(game)));
    return;
  }
  if (result !== 'correct') {
    message('Try a different order. Select a piece again to remove it from your answer.');
    return;
  }
  update();
  message(monthProgress(game).total === WEEKS.length
    ? 'You earned 10% off and solved all four puzzles! Claim your free meals in Toti’s Rewards.'
    : 'Puzzle solved! Your 10% discount code is ready.', 'success');
  byId('copy').focus();
});

byId('copy').addEventListener('click', async () => {
  const coupon = byId('coupon-code');
  try {
    await navigator.clipboard.writeText(coupon.textContent);
    message('Demo discount code copied.', 'success');
  } catch {
    const range = document.createRange();
    range.selectNodeContents(coupon);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    message('The code is selected. Copy it from your browser.');
  }
});

byId('claim-meals').addEventListener('click', () => {
  refreshClock();
  if (claimMeals(game)) {
    update();
    const unlockedWeek = monthlyWins(game).size === 3;
    message(unlockedWeek ? 'Third monthly win! You earned a week of free meals, too.' : 'You claimed this month’s free meals.', 'success');
    const reward = byId(unlockedWeek ? 'bonus-earned' : 'month-earned');
    reward.setAttribute('tabindex', '-1');
    reward.focus();
  }
});

function advanceDemo(interval) {
  if (byId('demo-time-controls').hidden) return;
  const round = game.round;
  if (!simulateTime(game, interval)) {
    message('Unlock your first piece to start the monthly challenge.');
    return;
  }
  if (game.round !== round) selected = [];
  update();
  message(game.round !== round ? 'The next demo puzzle is open.' : 'A new demo order is ready.', 'success');
}

byId('next-day').addEventListener('click', () => advanceDemo(DAY));

byId('add-order').addEventListener('click', () => {
  refreshClock();
  const schedule = roundSchedule(game);
  if (stateOfRound(game).solved || schedule?.closed) {
    message(opens(schedule));
    return;
  }
  const current = game.orders.find(order => order.round === game.round && !order.used && order.status === 'delivered');
  const code = current?.code ?? addOrder(game);
  update();
  byId('order').value = code;
  message(waitingForPiece()
    ? 'This order can unlock a piece on ' + date(game.startedAt + game.lastClaimAt + DAY) + '.'
    : 'A delivered demo order is ready.', 'success');
});

byId('next-week').addEventListener('click', () => {
  refreshClock();
  const schedule = roundSchedule(game);
  advanceDemo(schedule ? schedule.next - (game.startedAt + game.now) : 0);
});

byId('reset').addEventListener('click', () => {
  if (byId('demo-time-controls').hidden) return;
  game = freshGame();
  pinRequested = false;
  byId('pin').value = '';
  selected = [];
  update();
  message('The demo restarted at Week 1.', 'success');
});

syncGame(game);
update();
window.setInterval(refreshClock, 15000);
window.addEventListener('focus', refreshClock);
window.addEventListener('storage', event => {
  if (event.key !== key || !event.newValue) return;
  try {
    game = restoreGame(JSON.parse(event.newValue));
    syncGame(game);
    selected = [];
    render();
  } catch { /* Ignore malformed browser storage. */ }
});

})();
