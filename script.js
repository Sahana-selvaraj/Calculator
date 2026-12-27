(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const expressionEl = $('#expression');
  const resultEl = $('#result');
  const keypad = $('#keypad');
  const scientificKeys = $('#scientific-keys');
  const historyList = $('#history-list');
  const historyCount = $('#history-count');
  const toastEl = $('#toast');
  const STORAGE = { history: 'calcpro-history-v1', theme: 'calcpro-theme-v1', streak: 'calcpro-streak-v1', challenge: 'calcpro-challenge-v1' };
  const state = { expression: '', answer: 0, justCalculated: false, mode: 'standard', angle: 'DEG', sound: false, history: readStorage(STORAGE.history, []) };

  function readStorage(key, fallback) {
    try { const value = JSON.parse(localStorage.getItem(key)); return value ?? fallback; }
    catch { return fallback; }
  }

  function tidyNumber(value) {
    if (!Number.isFinite(value)) throw new Error(value === Infinity || value === -Infinity ? 'Cannot divide by zero' : 'Number is too large');
    if (Math.abs(value) > 1e15 || (value !== 0 && Math.abs(value) < 1e-7)) return Number(value.toPrecision(9)).toString();
    return Number(value.toPrecision(12)).toString();
  }

  function tokenize(source) {
    const tokens = [];
    let i = 0;
    while (i < source.length) {
      const char = source[i];
      if (/\s/.test(char)) { i += 1; continue; }
      const rest = source.slice(i);
      const number = rest.match(/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
      const identifier = rest.match(/^[a-z]+/i);
      if (number) { tokens.push({ type: 'number', value: Number(number[0]) }); i += number[0].length; continue; }
      if (identifier) { tokens.push({ type: 'name', value: identifier[0].toLowerCase() }); i += identifier[0].length; continue; }
      if ('+-*/^()%!'.includes(char)) { tokens.push({ type: char, value: char }); i += 1; continue; }
      throw new Error('That expression has a character I can’t use');
    }
    return tokens;
  }

  function calculate(source) {
    const tokens = tokenize(source);
    let index = 0;
    const peek = () => tokens[index];
    const take = () => tokens[index++];
    const expect = (type) => { if (!peek() || peek().type !== type) throw new Error('Check those parentheses and operators'); take(); };
    const factorial = (n) => {
      if (n < 0 || n > 170 || !Number.isInteger(n)) throw new Error('Factorial needs a whole number from 0 to 170');
      let answer = 1; for (let k = 2; k <= n; k += 1) answer *= k; return answer;
    };
    const functions = {
      sin: (x) => Math.sin(state.angle === 'DEG' ? x * Math.PI / 180 : x),
      cos: (x) => Math.cos(state.angle === 'DEG' ? x * Math.PI / 180 : x),
      tan: (x) => Math.tan(state.angle === 'DEG' ? x * Math.PI / 180 : x),
      sqrt: (x) => { if (x < 0) throw new Error('Square root needs a positive number'); return Math.sqrt(x); },
      log: (x) => { if (x <= 0) throw new Error('Log needs a number above zero'); return Math.log10(x); },
      ln: (x) => { if (x <= 0) throw new Error('Log needs a number above zero'); return Math.log(x); },
      abs: Math.abs
    };
    const parsePrimary = () => {
      const token = take();
      if (!token) throw new Error('Add a number to get started');
      if (token.type === 'number') return token.value;
      if (token.type === '+') return parseExpression(30);
      if (token.type === '-') return -parseExpression(30);
      if (token.type === '(') { const value = parseExpression(0); expect(')'); return value; }
      if (token.type === 'name') {
        if (token.value === 'pi') return Math.PI;
        if (token.value === 'e') return Math.E;
        if (!functions[token.value]) throw new Error(`I don’t know “${token.value}” yet`);
        expect('('); const value = parseExpression(0); expect(')'); return functions[token.value](value);
      }
      throw new Error('Add a number to get started');
    };
    const parseExpression = (minBindingPower) => {
      let left = parsePrimary();
      while (peek()) {
        const op = peek().type;
        if (op === '%') { if (40 < minBindingPower) break; take(); left /= 100; continue; }
        if (op === '!') { if (40 < minBindingPower) break; take(); left = factorial(left); continue; }
        const binding = op === '+' || op === '-' ? 10 : op === '*' || op === '/' ? 20 : op === '^' ? 30 : -1;
        if (binding < minBindingPower) break;
        take();
        const right = parseExpression(op === '^' ? binding : binding + 1);
        if (op === '+') left += right;
        else if (op === '-') left -= right;
        else if (op === '*') left *= right;
        else if (op === '/') { if (right === 0) throw new Error('Cannot divide by zero'); left /= right; }
        else left **= right;
      }
      return left;
    };
    if (!tokens.length) throw new Error('Add a number to get started');
    const result = parseExpression(0);
    if (index !== tokens.length) throw new Error('Check those parentheses and operators');
    if (!Number.isFinite(result)) throw new Error('That result is too large');
    return result;
  }

  function formatExpression(expression) {
    return expression.replaceAll('*', '×').replaceAll('/', '÷').replaceAll('-', '−');
  }

  function preview() {
    const trimmed = state.expression.replace(/[+*/^.(\s-]+$/, '');
    if (!trimmed) return null;
    try { return calculate(trimmed); } catch { return null; }
  }

  function render() {
    expressionEl.textContent = state.expression ? formatExpression(state.expression) : '0';
    const result = state.expression ? preview() : state.answer;
    resultEl.textContent = result === null ? (state.expression ? '···' : '0') : tidyNumber(result);
    $('#display-hint').textContent = state.expression ? 'Looking good so far…' : 'Let’s make numbers behave.';
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toastEl.classList.remove('show'), 1900);
  }

  let soundContext;
  function playClick(kind = 'tap') {
    if (!state.sound) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      soundContext ||= new AudioContext();
      if (soundContext.state === 'suspended') soundContext.resume();
      const patterns = {
        tap: [{ note: 620, at: 0, length: 0.045, volume: 0.025 }],
        solve: [{ note: 523.25, at: 0, length: 0.11 }, { note: 659.25, at: 0.075, length: 0.13 }, { note: 783.99, at: 0.15, length: 0.2 }],
        win: [{ note: 523.25, at: 0, length: 0.13 }, { note: 659.25, at: 0.1, length: 0.13 }, { note: 783.99, at: 0.2, length: 0.14 }, { note: 1046.5, at: 0.31, length: 0.3 }]
      };
      const pattern = patterns[kind] || patterns.tap;
      for (const tone of pattern) {
        const start = soundContext.currentTime + tone.at;
        const oscillator = soundContext.createOscillator();
        const gain = soundContext.createGain();
        oscillator.type = kind === 'tap' ? 'sine' : 'triangle';
        oscillator.frequency.setValueAtTime(tone.note, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(tone.volume || 0.045, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.length);
        oscillator.connect(gain); gain.connect(soundContext.destination);
        oscillator.start(start); oscillator.stop(start + tone.length + 0.015);
      }
    } catch { /* Audio is an optional enhancement. */ }
  }

  function addValue(value) {
    playClick();
    if (state.justCalculated && /[\d.(a-z]/i.test(value)) state.expression = '';
    state.justCalculated = false;
    if (/^\d$/.test(value)) {
      const tail = state.expression.match(/(?:^|[+*/^(\s-])(-?\d*\.?\d*)$/)?.[1] ?? '';
      if (tail === '0' && value === '0') return;
      if (tail === '0' && value !== '0' && state.expression.endsWith('0')) state.expression = state.expression.slice(0, -1);
      state.expression += value;
    } else if (value === '.') {
      const current = state.expression.split(/[+*/^()%!-]/).at(-1) || '';
      if (current.includes('.')) return;
      if (!current) state.expression += '0';
      state.expression += '.';
    } else if ('+-*/^'.includes(value)) {
      if (!state.expression && value !== '-') return;
      if (/[+*/^.-]$/.test(state.expression)) state.expression = state.expression.slice(0, -1);
      state.expression += value;
    } else if (value === '%') {
      if (/\d$|\)$|pi$|e$/i.test(state.expression)) state.expression += '%';
    } else if (value === '(') {
      if (/\d$|\)$|pi$|e$/i.test(state.expression)) state.expression += '*';
      state.expression += value;
    } else if (value === ')') {
      const opens = (state.expression.match(/\(/g) || []).length;
      const closes = (state.expression.match(/\)/g) || []).length;
      if (opens > closes && /[\d)%!]$|pi$|e$/i.test(state.expression)) state.expression += value;
    } else state.expression += value;
    render();
  }

  function storeHistory(expression, result) {
    const entry = { expression, result: tidyNumber(result), time: Date.now() };
    state.history.unshift(entry);
    state.history = state.history.slice(0, 30);
    try { localStorage.setItem(STORAGE.history, JSON.stringify(state.history)); } catch { showToast('History could not be saved on this device'); }
    renderHistory();
  }

  function solve() {
    if (!state.expression) return;
    try {
      const result = calculate(state.expression);
      storeHistory(state.expression, result);
      state.answer = result;
      state.expression = tidyNumber(result);
      state.justCalculated = true;
      render(); playClick('solve');
    } catch (error) { showToast(error.message || 'That expression needs a little check'); }
  }

  function renderHistory() {
    historyCount.textContent = String(state.history.length);
    if (!state.history.length) {
      historyList.innerHTML = '<div class="empty-history"><span class="empty-icon">↗</span><p>Your math moments<br>will show up here.</p></div>';
      return;
    }
    historyList.replaceChildren(...state.history.map((entry) => {
      const button = document.createElement('button'); button.className = 'history-item'; button.type = 'button';
      const expression = document.createElement('span'); expression.className = 'history-expression'; expression.textContent = formatExpression(entry.expression);
      const result = document.createElement('span'); result.className = 'history-result'; result.textContent = entry.result;
      button.append(expression, result);
      button.addEventListener('click', () => { state.expression = entry.result; state.answer = Number(entry.result); state.justCalculated = true; render(); });
      return button;
    }));
  }

  function clearAll() { state.expression = ''; state.answer = 0; state.justCalculated = false; render(); }
  function deleteLast() { if (state.justCalculated) { state.expression = ''; state.justCalculated = false; } else state.expression = state.expression.slice(0, -1); render(); }

  keypad.addEventListener('click', (event) => {
    const button = event.target.closest('button'); if (!button) return;
    if (button.dataset.action === 'clear') clearAll();
    else if (button.dataset.action === 'delete') deleteLast();
    else if (button.dataset.action === 'equals') solve();
    else if (button.dataset.action === 'sign') { if (state.expression) { state.expression = state.expression.startsWith('-') ? state.expression.slice(1) : `-${state.expression}`; render(); } }
    else addValue(button.dataset.value);
  });
  scientificKeys.addEventListener('click', (event) => {
    const button = event.target.closest('button'); if (!button) return;
    if (button.dataset.action === 'factorial') addValue('!'); else addValue(button.dataset.value);
  });
  document.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement) { if (event.key === 'Enter' && event.target.id === 'challenge-answer') checkChallenge(); return; }
    if (/^\d$/.test(event.key) || ['+', '-', '*', '/', '^', '(', ')', '.', '%'].includes(event.key)) { event.preventDefault(); addValue(event.key); }
    else if (event.key === 'Enter' || event.key === '=') { event.preventDefault(); solve(); }
    else if (event.key === 'Backspace') { event.preventDefault(); deleteLast(); }
    else if (event.key === 'Escape') clearAll();
  });
  document.querySelectorAll('.mode-tab').forEach((button) => button.addEventListener('click', () => {
    document.querySelectorAll('.mode-tab').forEach((tab) => tab.classList.toggle('active', tab === button));
    state.mode = button.dataset.mode;
    const scientific = state.mode === 'scientific'; scientificKeys.hidden = !scientific; $('#angle-switch').hidden = !scientific;
    $('#display-hint').textContent = scientific ? 'Your inner scientist says hi.' : 'Let’s make numbers behave.';
  }));
  document.querySelectorAll('.angle-button').forEach((button) => button.addEventListener('click', () => {
    state.angle = button.dataset.angle; document.querySelectorAll('.angle-button').forEach((item) => item.classList.toggle('active', item === button)); render();
  }));
  $('#clear-history').addEventListener('click', () => { state.history = []; localStorage.removeItem(STORAGE.history); renderHistory(); showToast('History cleared. Fresh start!'); });
  $('#theme-toggle').addEventListener('click', () => {
    document.body.classList.toggle('light'); const light = document.body.classList.contains('light');
    try { localStorage.setItem(STORAGE.theme, light ? 'light' : 'dark'); } catch { /* Theme still works for this visit. */ }
    $('#theme-toggle').textContent = light ? '☾' : '☼'; $('#theme-toggle').setAttribute('aria-label', light ? 'Toggle dark theme' : 'Toggle light theme');
  });
  $('#sound-toggle').addEventListener('click', (event) => { state.sound = !state.sound; event.currentTarget.setAttribute('aria-pressed', String(state.sound)); event.currentTarget.innerHTML = state.sound ? '<span>♫</span> sound on' : '<span>♫</span> sound off'; if (state.sound) playClick(); });
  $('#copy-result').addEventListener('click', async () => {
    const value = resultEl.textContent;
    try { await navigator.clipboard.writeText(value); showToast('Copied. Go do something brilliant!'); }
    catch { showToast('Copy is not available in this browser'); }
  });

  const challenges = [
    { question: 'What’s 15% of 80?', expression: '15% of 80', answer: 12, nudge: '15% is 10% plus 5%. You’ve got this!' },
    { question: 'What’s 25% of 64?', expression: '25% of 64', answer: 16, nudge: 'A quarter of a number is a nice shortcut.' },
    { question: 'What’s 12 × 9?', expression: '12 × 9', answer: 108, nudge: 'Try 10 × 9, then add 2 × 9.' },
    { question: 'What’s 18% of 50?', expression: '18% of 50', answer: 9, nudge: '10% is 5. Can you find the other 8%?' },
    { question: 'What’s 144 ÷ 12?', expression: '144 ÷ 12', answer: 12, nudge: 'Which number times 12 gets you 144?' },
    { question: 'What’s 30% of 90?', expression: '30% of 90', answer: 27, nudge: 'Find 10% first, then triple it.' },
    { question: 'What’s 7² + 1?', expression: '7² + 1', answer: 50, nudge: 'Seven times seven, plus one more.' }
  ];
  function dateKey(date) { return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`; }
  function todayKey() { return dateKey(new Date()); }
  function renderStreakHistory() {
    const saved = readStorage(STORAGE.streak, { count: 0, lastDate: '', dates: [] });
    const completedDates = new Set(Array.isArray(saved.dates) ? saved.dates : []);
    const today = new Date();
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + index);
      const key = dateKey(date);
      const isToday = index === 6;
      const done = completedDates.has(key);
      const item = document.createElement('div');
      item.className = `streak-day${done ? ' completed' : ''}${isToday ? ' today' : ''}`;
      item.title = `${date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}: ${done ? 'brain snack completed' : 'not completed yet'}`;
      const mark = document.createElement('span'); mark.className = 'streak-day-mark'; mark.textContent = done ? '✓' : '·';
      const label = document.createElement('span'); label.className = 'streak-day-label'; label.textContent = isToday ? 'TODAY' : date.toLocaleDateString(undefined, { weekday: 'short' }).toUpperCase();
      item.append(mark, label);
      return item;
    });
    $('#streak-days').replaceChildren(...days);
    const count = days.filter((day) => day.classList.contains('completed')).length;
    $('#streak-history-summary').textContent = count ? `${count} ${count === 1 ? 'win' : 'wins'} this week` : 'Your first win is waiting';
  }
  function challengeForToday() { const dayNumber = Math.floor(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime() / 86400000); return challenges[((dayNumber % challenges.length) + challenges.length) % challenges.length]; }
  const challenge = challengeForToday();
  $('#challenge-question').textContent = challenge.question;
  $('#challenge-expression-art').textContent = challenge.expression;

  function checkChallenge() {
    const input = $('#challenge-answer');
    if (!input.value.trim()) { $('#challenge-feedback').textContent = 'Pop an answer in first — you’ve got this!'; input.focus(); return; }
    const guess = Number(input.value.trim());
    if (!Number.isFinite(guess)) { $('#challenge-feedback').textContent = 'That one needs a number. Try again!'; return; }
    const feedback = $('#challenge-feedback');
    if (Math.abs(guess - challenge.answer) < 1e-9) {
      const previous = readStorage(STORAGE.streak, { count: 0, lastDate: '', dates: [] }); const today = todayKey();
      if (!Array.isArray(previous.dates)) previous.dates = [];
      if (previous.lastDate !== today) {
        const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayKey = `${yesterday.getFullYear()}-${yesterday.getMonth() + 1}-${yesterday.getDate()}`;
        previous.count = previous.lastDate === yesterdayKey ? previous.count + 1 : 1;
        previous.lastDate = today;
        previous.dates = [...new Set([...previous.dates, today])].slice(-90);
        try { localStorage.setItem(STORAGE.streak, JSON.stringify(previous)); } catch { /* Challenge still completes without storage. */ }
      }
      feedback.textContent = 'Nailed it! Your brain just got a tiny high five ✨'; feedback.style.color = '#d3f36b';
      $('#streak-count').textContent = String(previous.count); $('#streak-message').textContent = previous.count > 1 ? 'look at you go!' : 'first win unlocked!';
      renderStreakHistory();
      $('#challenge-card').classList.add('challenge-won'); showToast('That’s right! Tiny win unlocked ✨'); playClick('win');
      try { localStorage.setItem(STORAGE.challenge, todayKey()); } catch { /* No-op. */ }
    } else {
      feedback.textContent = challenge.nudge; feedback.style.color = '#c0b0ff';
      input.select();
    }
  }
  $('#check-challenge').addEventListener('click', checkChallenge);

  try {
    if (localStorage.getItem(STORAGE.theme) === 'light') { document.body.classList.add('light'); $('#theme-toggle').textContent = '☾'; $('#theme-toggle').setAttribute('aria-label', 'Toggle dark theme'); }
  } catch { /* Default dark theme remains available. */ }
  const savedStreak = readStorage(STORAGE.streak, { count: 0, lastDate: '', dates: [] });
  if (!Array.isArray(savedStreak.dates)) savedStreak.dates = [];
  if (savedStreak.lastDate === todayKey() && !savedStreak.dates.includes(todayKey())) {
    savedStreak.dates.push(todayKey());
    try { localStorage.setItem(STORAGE.streak, JSON.stringify(savedStreak)); } catch { /* Streak display remains usable without storage. */ }
  }
  $('#streak-count').textContent = String(savedStreak.count || 0);
  if (savedStreak.lastDate === todayKey()) { $('#challenge-feedback').textContent = 'Today’s brain snack is already in the bag ✨'; $('#challenge-feedback').style.color = '#d3f36b'; $('#streak-message').textContent = savedStreak.count > 1 ? 'look at you go!' : 'first win unlocked!'; $('#challenge-answer').disabled = true; $('#check-challenge').disabled = true; }
  renderStreakHistory();
  renderHistory(); render();
})();
