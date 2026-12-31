// Вся логика без экранов: дни, недели, таймер, серии, ачивки, копия истории.

export const DAY = 86_400_000;
export const KINDS = ['washed', 'sober', 'proud'];

// ---------- Дни. Номер дня от 1 января 1970 года, без часов и поясов ----------
export const dayOf = (y, m, d) => Date.UTC(y, m - 1, d) / DAY;
export const today = (now) => { const d = new Date(now); return dayOf(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
export const civil = (n) => { const d = new Date(n * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
export const weekOf = (n) => Math.floor((n + 3) / 7); // с понедельника
export const weekday = (n) => n + 3 - weekOf(n) * 7; // 0 понедельник, 6 воскресенье
export const toISO = (n) => new Date(n * DAY).toISOString().slice(0, 10);
export const fromISO = (text) => {
  const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const n = p ? dayOf(+p[1], +p[2], +p[3]) : NaN;
  if (Number.isNaN(n) || toISO(n) !== text) throw new Error(`Не дата: ${text}`);
  return n;
};
/** Полные недели месяца, вместе с хвостами соседних. */
export const monthWeeks = (y, m) => {
  const first = weekOf(dayOf(y, m, 1)), last = weekOf(dayOf(y, m + 1, 0));
  return Array.from({ length: last - first + 1 }, (_, i) => Array.from({ length: 7 }, (_, j) => (first + i) * 7 - 3 + j));
};

// ---------- Русский ----------
const GENITIVE = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
export const plural = (n, one, few, many) => {
  const t = n % 100, o = n % 10;
  if (t >= 11 && t <= 14) return many;
  return o === 1 ? one : o >= 2 && o <= 4 ? few : many;
};
export const daysText = (n) => `${n} ${plural(n, 'день', 'дня', 'дней')}`;
export const weeksText = (n) => `${n} ${plural(n, 'неделя', 'недели', 'недель')}`;
export const shortDate = (n) => `${civil(n).d} ${GENITIVE[civil(n).m - 1]}`;
export const longDate = (n) => `${shortDate(n)} ${civil(n).y}`;

// ---------- Состояние ----------
export const newState = () => ({
  version: 1,
  timer: { phase: 'work', status: 'idle', endsAt: null, remaining: null, starts: 0, pauses: 0, resets: 0, completed: 0, best: 0 },
  marks: Object.fromEntries(KINDS.map((k) => [k, { done: [], broken: [] }])),
  announced: [],
  greeted: false,
  remindedAt: null, // когда последний раз сохраняли копию или отложили напоминание
});

// ---------- Таймер. Ничего не тикает: хранится момент окончания ----------
/** Перерыв держит пропорцию 25:5, то есть 365:73. */
export const phaseDays = (t) => (t.phase === 'work' ? 365 : 73);
const full = (t) => phaseDays(t) * DAY;

export const remaining = (t, now) => {
  if (t.status === 'running') return Math.min(Math.max(t.endsAt - now, 0), full(t));
  if (t.status === 'paused') return t.remaining;
  return t.status === 'finished' ? 0 : full(t);
};
export const elapsed = (t, now) => full(t) - remaining(t, now);
export const progress = (t, now) => elapsed(t, now) / full(t);
export const bestElapsed = (t, now) => (t.phase === 'work' ? Math.max(t.best, elapsed(t, now)) : t.best);
/** Один день, один слой. Первый ложится сразу после старта. */
export const layer = (t, now) => (t.status === 'idle' ? 0 : Math.min(Math.floor(elapsed(t, now) / DAY) + 1, phaseDays(t)));
export const clock = (ms) => {
  const s = Math.ceil(ms / 1000), two = (n) => String(n).padStart(2, '0');
  return `${Math.floor(s / 86400)}:${two(Math.floor(s / 3600) % 24)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
};

/** Фиксирует финиш, даже если открыли через месяц после него. */
export const settle = (t, now) => {
  if (t.status !== 'running' || t.endsAt > now) return;
  Object.assign(t, { status: 'finished', endsAt: null });
  if (t.phase === 'work') { t.completed += 1; t.best = full(t); }
};
export const start = (t, now) => {
  if (t.status !== 'idle') return;
  if (t.phase === 'work') t.starts += 1;
  Object.assign(t, { status: 'running', endsAt: now + full(t), remaining: null });
};
export const pause = (t, now) => {
  settle(t, now);
  if (t.status !== 'running') return;
  Object.assign(t, { status: 'paused', remaining: remaining(t, now), endsAt: null });
  t.pauses += 1;
};
export const resume = (t, now) => {
  if (t.status === 'paused') Object.assign(t, { status: 'running', endsAt: now + t.remaining, remaining: null });
};
/** Сброс возвращает фазу к началу, но прошлый рекорд остаётся. */
export const reset = (t, now) => {
  settle(t, now);
  if (t.status !== 'running' && t.status !== 'paused') return;
  t.best = bestElapsed(t, now);
  t.resets += 1;
  Object.assign(t, { status: 'idle', endsAt: null, remaining: null });
};
export const startNext = (t, phase, now) => {
  if (t.status !== 'finished') return;
  Object.assign(t, { phase, status: 'idle' });
  start(t, now);
};

// ---------- Отметки ----------
export const answer = (marks, kind, day) =>
  (marks[kind].done.includes(day) ? 'done' : marks[kind].broken.includes(day) ? 'broken' : null);

/** Повторное нажатие снимает ответ, противоположное заменяет. Будущее не правится. */
export const toggle = (marks, kind, what, day, now) => {
  if (day > today(now)) return;
  const next = answer(marks, kind, day) === what ? null : what;
  for (const list of ['done', 'broken']) {
    marks[kind][list] = marks[kind][list].filter((d) => d !== day).concat(next === list ? [day] : []).sort((a, b) => a - b);
  }
};

// ---------- Серии: недели подряд, хватает одной отметки в неделю ----------
export const currentStreak = (marks, kind, day) => {
  const cut = Math.max(-Infinity, ...marks[kind].broken.filter((d) => d <= day));
  const weeks = new Set(marks[kind].done.filter((d) => d <= day && d > cut).map(weekOf));
  // Текущая неделя ещё не кончилась, без отметки она серию не рвёт
  let week = weeks.has(weekOf(day)) ? weekOf(day) : weekOf(day) - 1, n = 0;
  while (weeks.has(week)) { n += 1; week -= 1; }
  return n;
};
const longestRun = (numbers) => {
  const set = new Set(numbers);
  let best = 0;
  for (const s of set) {
    if (set.has(s - 1)) continue;
    let e = s;
    while (set.has(e + 1)) e += 1;
    best = Math.max(best, e - s + 1);
  }
  return best;
};
export const bestStreak = (marks, kind) => {
  const cuts = marks[kind].broken;
  const pieces = new Map(); // прерывания режут историю на куски
  for (const d of marks[kind].done) {
    const piece = cuts.filter((c) => c < d).length;
    pieces.set(piece, [...(pieces.get(piece) ?? []), weekOf(d)]);
  }
  return Math.max(0, ...[...pieces.values()].map(longestRun));
};
export const perfectDays = (marks) => marks.washed.done.filter((d) => marks.sober.done.includes(d) && marks.proud.done.includes(d));
const mostInWeek = (days) => {
  const count = {};
  for (const d of days) count[weekOf(d)] = (count[weekOf(d)] ?? 0) + 1;
  return Math.max(0, ...Object.values(count));
};

// ---------- Ачивки. Всё считается из данных, поэтому снятая отметка честно откатывает ----------
export const GROUPS = { washed: 'Чистая попа', sober: 'Трезвый взгляд', proud: 'Не стыдно', combo: 'Комбо', timer: 'Печать помидора' };
const streak = (kind, goal, icon, title, text) => ({ id: `${kind}.${goal}`, group: kind, icon, title, text, goal, value: (s) => bestStreak(s.marks, kind) });
const passed = (goal, icon, title, text) => ({ id: `timer.${goal}`, group: 'timer', icon, title, text, goal, value: (s, now) => Math.floor(bestElapsed(s.timer, now) / DAY) });
const one = (id, icon, title, text, value, goal = 1) => ({ id, group: id.split('.')[0], icon, title, text, goal, value });

export const ACHIEVEMENTS = [
  streak('washed', 1, '💧', 'Лёд тронулся', 'Помыл попу. Один раз, но от души.'),
  streak('washed', 2, '🚿', 'Я мыл попу 2 недели подряд', 'Даже если раз в неделю. По правилам считается.'),
  streak('washed', 4, '🫧', 'Месяц чистой совести', '4 недели подряд. И не только совести.'),
  streak('washed', 12, '✨', 'Квартальный отчёт', '12 недель подряд. Аудит замечаний не выявил.'),
  streak('washed', 26, '🏅', 'Полгода без компромата', '26 недель подряд. Попа выходит на международный уровень.'),
  streak('washed', 52, '👑', 'Его Чистейшество', '52 недели подряд. Титул передаётся по наследству.'),
  one('washed.everyday', '🔥', 'Она уже скрипит', 'Помыл попу все 7 дней одной недели. Никто столько не просил.', (s) => mostInWeek(s.marks.washed.done), 7),

  streak('sober', 1, '🍵', 'Мне только чай', 'Один день не пил. Неделя засчитана.'),
  streak('sober', 2, '💌', 'Открытка от печени', '2 недели подряд. Пишет, что скучала.'),
  streak('sober', 4, '🧃', 'Месяц на компоте', '4 недели подряд. Компот проверен, не забродил.'),
  streak('sober', 12, '👀', 'Вижу чётко', '12 недель подряд. Оказывается, у мира высокое разрешение.'),
  streak('sober', 26, '🚗', 'Вечный водитель', '26 недель подряд. Друзья уже не спрашивают, кто за рулём.'),
  streak('sober', 52, '☀️', 'Помню весь год', '52 недели подряд. И даже корпоратив.'),
  one('sober.total', '💯', 'Сотка, но не та', '100 трезвых дней в сумме. Без закуски.', (s) => s.marks.sober.done.length, 100),
  one('sober.friday', '🏠', 'Пятница, я в домике', 'Не пил в пятницу. Свидетели в шоке.', (s) => +s.marks.sober.done.some((d) => weekday(d) === 4)),
  one('sober.january', '❄️', '1 января без рассола', 'Не пил 1 января. Салат доел трезвым.', (s) => +s.marks.sober.done.some((d) => civil(d).m === 1 && civil(d).d === 1)),

  streak('proud', 1, '😇', 'Маме можно рассказать', 'Один день без стыда. Неделя засчитана.'),
  streak('proud', 2, '🤐', 'Без «извини за вчера»', '2 недели подряд. Чат притих в ожидании.'),
  streak('proud', 4, '🤝', 'Можно знакомить с родителями', '4 недели подряд. Репутация напечатана заново.'),
  streak('proud', 12, '🧊', 'Держусь без поддержек', '12 недель подряд. Ни одного нависания.'),
  streak('proud', 26, '👏', 'Тебя ставят в пример', '26 недель подряд. Пока только в шутку.'),
  streak('proud', 52, '🗿', 'Памятник при жизни', '52 недели подряд. Напечатаешь себе сам.'),
  one('proud.oops', '🫣', 'Так, рассказывай ^^', 'За тебя было стыдно. Нам нужны подробности.', (s) => s.marks.proud.broken.length),

  one('combo.honest', '✋', 'Зато честно', 'Сам прервал свою серию. Уважаем.', (s) => KINDS.reduce((n, k) => n + s.marks[k].broken.length, 0)),
  one('combo.first', '⭐️', 'Идеальный человек (1 день)', 'Все три отметки за один день.', (s) => perfectDays(s.marks).length),
  one('combo.10', '🏆', 'Серийное производство', '10 идеальных дней. Подряд не обязательно, мы же не звери.', (s) => perfectDays(s.marks).length, 10),
  one('combo.week', '🕵️', 'Подозрительно хорош', '7 идеальных дней подряд. Кто ты и куда дел хозяина телефона?', (s) => longestRun(perfectDays(s.marks)), 7),

  one('timer.start', '▶️', 'Ещё пять минуточек', 'Запустил помидор на 365 дней.', (s) => s.timer.starts),
  passed(1, '🥇', 'Первый слой прилип', 'Прошёл 1 день. Самое сложное позади, осталось 364.'),
  passed(30, '🎯', 'Месяц в фокусе', 'Прошло 30 дней. Обычный помидор за это время сгнил бы.'),
  passed(100, '🧱', '100 слоёв без брака', 'Прошло 100 дней. Сопло просит отпуск.'),
  passed(183, '🌓', 'Экватор помидора', 'Прошло 183 дня. Назад дальше, чем вперёд.'),
  one('timer.done', '🍅', 'Помидор созрел', 'Досидел все 365 дней. Теперь перерыв: 73 дня.', (s) => s.timer.completed),
  one('timer.pause', '⏸️', 'Остановись, мгновенье', 'Поставил год на паузу. Год не заметил.', (s) => s.timer.pauses),
  one('timer.reset', '🍝', 'Спагетти на столе', 'Сбросил печать и начал заново. С кем не бывает.', (s) => s.timer.resets),
];
export const unlocked = (s, now) => ACHIEVEMENTS.filter((a) => a.value(s, now) >= a.goal);

/** Меняет копию состояния и возвращает её вместе с новыми ачивками. Поздравляем с каждой один раз. */
export const change = (state, now, edit = () => {}) => {
  const next = structuredClone(state);
  edit(next);
  settle(next.timer, now);
  const fresh = unlocked(next, now).filter((a) => !next.announced.includes(a.id));
  next.announced.push(...fresh.map((a) => a.id));
  return { state: next, fresh };
};

// ---------- Копия истории ----------
export const REMIND_DAYS = 30;
export const needsBackup = (s, now) => s.remindedAt !== null && now - s.remindedAt >= REMIND_DAYS * DAY;

export const serialize = (s) => JSON.stringify({
  app: 'pomidorishche',
  ...s,
  marks: Object.fromEntries(KINDS.map((k) => [k, { done: s.marks[k].done.map(toISO), broken: s.marks[k].broken.map(toISO) }])),
}, null, 1);

/** Читает файл строго: чужой или битый файл не должен заменить историю. */
export const parse = (text) => {
  const raw = JSON.parse(text);
  if (raw?.app !== 'pomidorishche' || raw.version !== 1) throw new Error('Не копия Помидорища');
  const base = newState(), t = raw.timer;
  const count = (n) => { if (!Number.isFinite(n) || n < 0) throw new Error('Битый таймер'); return n; };
  if (!['work', 'rest'].includes(t?.phase) || !['idle', 'running', 'paused', 'finished'].includes(t.status)) throw new Error('Битый таймер');
  const timer = { phase: t.phase, status: t.status, endsAt: t.status === 'running' ? count(t.endsAt) : null, remaining: t.status === 'paused' ? count(t.remaining) : null };
  for (const k of ['starts', 'pauses', 'resets', 'completed', 'best']) timer[k] = count(t[k]);
  const marks = {};
  for (const k of KINDS) {
    const list = (name) => [...new Set(raw.marks[k][name].map(fromISO))].sort((a, b) => a - b);
    const done = list('done');
    marks[k] = { done, broken: list('broken').filter((d) => !done.includes(d)) };
  }
  const known = new Set(ACHIEVEMENTS.map((a) => a.id));
  return {
    ...base, timer, marks,
    announced: (Array.isArray(raw.announced) ? raw.announced : []).filter((id) => known.has(id)),
    greeted: raw.greeted === true,
    remindedAt: Number.isFinite(raw.remindedAt) ? raw.remindedAt : null,
  };
};
