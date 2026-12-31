import * as c from './core.js';
import { tomato } from './tomato.js';

const KEY = 'pomidorishche';
const $ = (id) => document.getElementById(id);
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const isChrome = /CriOS/.test(navigator.userAgent);

const TEXT = {
  washed: { icon: '🚿', short: 'Попа', now: ['Я сегодня помыл попу', 'Сбросить серию по попе'], past: ['Помыл попу', 'Сбросить серию с этого дня'] },
  sober: { icon: '🍵', short: 'Не пил', now: ['Я сегодня не пил', 'Я сегодня пил'], past: ['Не пил', 'Пил'] },
  proud: { icon: '😇', short: 'Не стыдно', now: ['За меня сегодня не было стыдно', 'За меня сегодня было стыдно ^^'], past: ['Не было стыдно', 'Было стыдно ^^'] },
};

let state = load();
let tab = 'timer';
let peek = false; // открыли во вкладке и решили посмотреть
let month = null, chosen = null; // null значит «сегодня»
let day = c.today(Date.now());
let cheers = [], cheerTimer = 0;
let waiting = null; // скачанная новая версия
let updating = false;
let persisted = false;

// ---------- Память ----------
function load() {
  const text = localStorage.getItem(KEY);
  if (!text) return c.newState();
  try { return c.parse(text); } catch {
    // Нечитаемую запись не затираем, а откладываем в сторону
    localStorage.setItem(`${KEY}.broken.${Date.now()}`, text);
    return c.newState();
  }
}
function save() {
  try { localStorage.setItem(KEY, c.serialize(state)); } catch {
    ask('Не получилось сохранить', 'Телефон не дал записать историю. Проверь свободное место и сохрани копию.', []);
  }
}
/** Единственный путь менять историю. */
function apply(edit) {
  const before = c.serialize(state);
  const result = c.change(state, Date.now(), edit);
  state = result.state;
  if (c.serialize(state) === before) return false;
  save();
  cheers.push(...result.fresh);
  render();
  cheer();
  return true;
}

// ---------- Экраны ----------
const act = (name, value = '') => `data-act="${name}" data-value="${value}"`;
const header = (title) => `<header><span></span><h1>${title}</h1><button class="round help" ${act('about')} aria-label="Правила и копия истории">?</button></header>`;

function render() {
  const focus = document.activeElement?.dataset?.act && [document.activeElement.dataset.act, document.activeElement.dataset.value];
  const gate = !installed && !peek;
  $('main').innerHTML = gate ? installView() : !state.greeted ? greetingView() : { timer: timerView, calendar: calendarView, trophies: trophiesView }[tab]();
  $('tabs').innerHTML = gate || !state.greeted ? '' : [
    ['timer', 'Помидор', '<circle cx="12" cy="13" r="8"/><path d="M12 13V8M9 2h6"/>'],
    ['calendar', 'Календарь', '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 2v5M16 2v5"/>'],
    ['trophies', 'Ачивки', '<path d="M7 4h10v6a5 5 0 0 1-10 0zM7 6H3c0 4 2 5 4 5M17 6h4c0 4-2 5-4 5M12 15v5M8 20h8"/>'],
  ].map(([id, name, path]) => `<button ${act('tab', id)} ${tab === id ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>${name}</button>`).join('');
  if (focus) document.querySelector(`[data-act="${focus[0]}"][data-value="${focus[1]}"]`)?.focus({ preventScroll: true });
}

function installView() {
  const share = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg>';
  const safari = `<section class="card pad steps"><h2>Safari</h2><ol><li>Нажми ${share} «Поделиться» (в новых iOS он прячется под «•••»).</li><li>Нажми «Показать больше» или пролистай и выбери «Добавить на экран „Домой“» (в старых iOS: «На экран „Домой“»).</li><li>Если есть переключатель «Открыть как веб-приложение», оставь включённым. Нажми «Добавить».</li></ol></section>`;
  const chrome = `<section class="card pad steps"><h2>Chrome</h2><ol><li>Нажми ${share} «Поделиться» справа в адресной строке.</li><li>Выбери «На экран „Домой“», затем «Добавить».</li></ol></section>`;
  return `<div class="welcome">${tomato(0.45, 'still')}<h1>Помидор живёт на экране «Домой»</h1>
    <p>Добавь иконку, и он откроется как обычное приложение, даже без интернета.</p>
    <p class="card pad steps warning"><span><b>Отмечай только через иконку.</b> У вкладки и у иконки память раздельная: то, что нажмёшь здесь, там не появится.</span></p>
    ${isChrome ? chrome + safari : safari + chrome}
    <p class="small soft">Открылось внутри мессенджера? Сначала открой страницу в Safari или Chrome.</p>
    <button class="second" ${act('peek')}>Просто посмотреть</button></div>`;
}

const greetingView = () => `<div class="welcome">${tomato(0.45, 'still')}<h1>С Новым годом!</h1>
  <p>Кто-то просил таймер помодоро на 365 дней. В магазинах такого не нашлось, пришлось напечатать.</p>
  <p>Один помидор, один год. И три честные отметки в день, чтобы год прошёл достойно.</p>
  <button class="main-button" ${act('greet')}>Принимаю помидор</button></div>`;

function caption() {
  const t = state.timer, now = Date.now(), work = t.phase === 'work', layer = `Слой ${c.layer(t, now)} из 365`;
  if (t.status === 'running') return work ? `${layer} · созреет ${c.longDate(c.today(t.endsAt))}` : `Отдыхай до ${c.longDate(c.today(t.endsAt))}`;
  if (t.status === 'paused') return work ? `${layer} · сопло остывает` : 'Отдых на паузе. Как это вообще?';
  if (t.status === 'finished') return work ? 'Готово! Можно встать и размяться.' : 'Перерыв окончен. Следующий помидор ждёт.';
  return work ? 'Сосредоточься. Всего один помидор.' : 'Перерыв ждёт. 73 дня, всё по методике.';
}

function timerView() {
  const t = state.timer, now = Date.now(), work = t.phase === 'work';
  const shown = !work ? 1 : t.status === 'idle' ? 0 : Math.max(c.progress(t, now), 1e-6);
  const big = (name, text, value) => `<button class="main-button" ${act(name, value)}>${text}</button>`;
  const redo = `<button class="second" ${act('reset')} aria-label="Сбросить">↺</button>`;
  const controls = {
    idle: big('start', 'Старт'),
    running: big('pause', 'Пауза') + redo,
    paused: big('resume', 'Продолжить') + redo,
    finished: work ? big('next', 'Перерыв 73 дня', 'rest') + `<button class="second" ${act('next', 'work')}>Ещё год</button>` : big('next', 'Новый помидор', 'work'),
  }[t.status];
  return `${header(work ? 'Помидорище' : 'Перерыв')}
    ${installed ? '' : `<button class="card pad small warning" ${act('unpeek')}>Это вкладка браузера. Отметки отсюда не попадут в иконку. Как добавить иконку?</button>`}
    ${installed && c.needsBackup(state, now) ? `<section class="card pad notice"><b>Месяц прошёл, помидор цел</b><span class="small soft">Сохрани копию истории в «Файлы», мало ли что.</span><div class="row"><button class="main-button" ${act('backup')}>Сохранить копию</button><button class="second" ${act('later')}>Через месяц</button></div></section>` : ''}
    <section class="face">${tomato(shown, t.status === 'idle' ? 'off' : t.status === 'running' ? 'moving' : 'still')}
      <div id="clock" role="timer" aria-live="off">${c.clock(c.remaining(t, now))}</div><p class="small soft">${caption()}</p></section>
    <div class="row">${controls}</div>
    <h2>Сегодня, ${c.shortDate(day)}</h2>${c.KINDS.map((k) => markCard(k, day)).join('')}`;
}

function streakText(kind, on, given) {
  if (given === 'broken') return 'Серия прервана. Следующая отметка начнёт новую';
  const n = c.currentStreak(state.marks, kind, on);
  if (!n) return 'Хватит одного раза в неделю';
  const thisWeek = state.marks[kind].done.some((d) => c.weekOf(d) === c.weekOf(on));
  return `Подряд: ${c.weeksText(n)}${thisWeek ? '' : ', пора продлить'}`;
}
function markCard(kind, on) {
  const text = TEXT[kind], given = c.answer(state.marks, kind, on), isToday = on === day;
  const [yes, no] = isToday ? text.now : text.past;
  return `<section class="card ${kind}">
    <button class="mark" ${act('done', `${kind}:${on}`)} aria-pressed="${given === 'done'}"><span class="badge" aria-hidden="true">${text.icon}</span><span><b>${yes}</b>${isToday ? `<span class="small soft">${streakText(kind, on, given)}</span>` : ''}</span><span class="check" aria-hidden="true">✓</span></button>
    <button class="break" ${act('broken', `${kind}:${on}`)} aria-pressed="${given === 'broken'}">✕&ensp;${no}</button></section>`;
}

function calendarView() {
  const m = month ?? c.civil(day), picked = chosen ?? day;
  const harvest = state.timer.endsAt ? c.today(state.timer.endsAt) : null;
  const index = (n) => { const x = c.civil(n); return x.y * 12 + x.m; }, at = m.y * 12 + m.m;
  const earliest = Math.min(day - 365, ...c.KINDS.flatMap((k) => [...state.marks[k].done, ...state.marks[k].broken]));
  const cell = (n) => {
    const given = c.KINDS.map((k) => c.answer(state.marks, k, n));
    const names = given.map((g, i) => g && TEXT[c.KINDS[i]].past[g === 'done' ? 0 : 1]).filter(Boolean);
    const cls = [index(n) !== at && 'other', n > day && 'future', n === day && 'now', n === harvest && 'harvest'].filter(Boolean).join(' ');
    return `<button class="day ${cls}" ${act('pick', n)} aria-pressed="${n === picked}" aria-label="${c.longDate(n)}, ${names.join(', ') || 'без отметок'}"><i>${n === harvest ? '🍅' : c.civil(n).d}</i><span class="dots">${given.map((g, i) => `<s class="${c.KINDS[i]} ${g ?? ''}">${g === 'broken' ? '×' : ''}</s>`).join('')}</span></button>`;
  };
  const details = picked > day
    ? `<p class="card pad soft">${picked === harvest ? 'В этот день созреет помидор.' : 'Этот день ещё не напечатан.'}</p>`
    : c.KINDS.map((k) => markCard(k, picked)).join('') + (picked === day ? '' : '<p class="small soft">Забыл отметить или нажал не то? Поправь, серии и ачивки пересчитаются.</p>');
  return `${header('Календарь')}<section class="card calendar">
      <div class="month"><button class="round" ${act('month', -1)} aria-label="Предыдущий месяц" ${at <= index(earliest) ? 'disabled' : ''}>‹</button><h2>${c.MONTHS[m.m - 1]} ${m.y}</h2><button class="round" ${act('month', 1)} aria-label="Следующий месяц" ${at >= index(Math.max(day, harvest ?? day)) ? 'disabled' : ''}>›</button></div>
      <div class="week names" aria-hidden="true">${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((x) => `<span>${x}</span>`).join('')}</div>
      ${c.monthWeeks(m.y, m.m).map((w) => `<div class="week">${w.map(cell).join('')}</div><div class="lines" aria-hidden="true">${c.KINDS.map((k) => `<s class="${k} ${w.some((n) => c.answer(state.marks, k, n) === 'done') ? 'on' : ''}"></s>`).join('')}</div>`).join('')}
    </section>
    <h2>${c.longDate(picked)}</h2>${details}
    <section class="card pad"><h2>Рекорды</h2>${c.KINDS.map((k) => `<div class="record ${k}"><span>${TEXT[k].short}</span><span class="soft">${c.weeksText(c.bestStreak(state.marks, k))} подряд</span></div>`).join('')}
      <p class="small soft">Точка: отметка есть. Крестик: серия прервана. Цветная полоска под неделей: неделя засчитана в серию.</p></section>`;
}

const badge = (a) => `<div class="hex" aria-hidden="true"><span>${a.icon}</span></div>`;
const meter = (value, goal) => `<div class="meter"><i style="width:${(100 * value) / goal}%"></i></div>`;
function trophiesView() {
  const now = Date.now(), count = c.unlocked(state, now).length, total = c.ACHIEVEMENTS.length;
  return `${header('Ачивки')}<div><p class="small soft">Открыто ${count} из ${total}</p>${meter(count, total)}</div>
    ${Object.entries(c.GROUPS).map(([id, name]) => `<h2>${name}</h2>${c.ACHIEVEMENTS.filter((a) => a.group === id).map((a) => {
      const value = Math.min(a.value(state, now), a.goal), open = value >= a.goal;
      return `<section class="card ach ${open ? '' : 'locked'}">${badge(a)}<div><b>${a.title}</b><p>${a.text}</p>${open || a.goal === 1 ? '' : `${meter(value, a.goal)}<span class="small soft">${value} из ${a.goal}</span>`}</div></section>`;
    }).join('')}`).join('')}`;
}

// ---------- Поздравления и обновление ----------
function cheer() {
  clearTimeout(cheerTimer);
  const first = state.greeted && cheers[0], many = cheers.length > 3;
  if (first) {
    $('toast').innerHTML = `<button class="card ach" ${act('cheer')}>${badge(first)}<div><span class="small soft">${many ? `Новые ачивки: ${cheers.length}` : 'Новая ачивка'}</span><b>${first.title}</b><p>${first.text}</p></div></button>`;
    cheerTimer = setTimeout(nextCheer, 3500);
  } else {
    $('toast').innerHTML = waiting ? `<button class="card ach" ${act('update')}><div><b>Есть свежая версия</b><p>Нажми, чтобы обновить. История останется на месте.</p></div></button>` : '';
  }
}
function nextCheer() {
  cheers = cheers.length > 3 ? [] : cheers.slice(1);
  cheer();
}

// ---------- Диалоги ----------
let answers = [];
function ask(title, text, buttons) {
  answers = buttons.map((b) => b[1]);
  show(`<h2>${title}</h2><p>${text}</p><div class="row">${buttons.map((b, i) => `<button class="${i ? 'second' : 'main-button'}" ${act('answer', i)}>${b[0]}</button>`).join('')}<button class="second" ${act('close')}>${buttons.length ? 'Отмена' : 'Понятно'}</button></div>`);
}
function show(html) {
  $('dialog').innerHTML = `<div>${html}</div>`;
  if (!$('dialog').open) $('dialog').showModal();
}
const about = () => show(`<h2>Как это работает</h2><ul>
  <li><span>🍅</span><span>Помидор длится 365 дней, перерыв 73. Пропорция та же, что 25 к 5. Приложение можно закрывать, время не потеряется.</span></li>
  <li><span>⏸️</span><span>Пауза сдвигает дату созревания. Сброс возвращает 365 дней, но отметки и ачивки не трогает.</span></li>
  <li><span>🗓️</span><span>У каждой отметки своя серия: недели подряд, с понедельника по воскресенье. Одного раза в неделю хватает. Пока неделя не кончилась, серия жива.</span></li>
  <li><span>✕</span><span>Крестик под отметкой честно прерывает серию сразу. Рекорд останется.</span></li>
  <li><span>👆</span><span>Нажал случайно? Нажми ещё раз. Прошлые дни правятся в календаре.</span></li></ul>
  <h2>История</h2><p class="small soft">Лежит только на этом телефоне${persisted ? ', память закреплена' : ''}. Удалишь иконку, удалится и история, поэтому раз в месяц сохраняй копию.</p>
  <div class="row"><button class="second" ${act('backup')}>Сохранить копию</button><label class="second file">Загрузить копию<input type="file" id="restore" accept=".json,.txt,application/json,text/plain"></label></div>
  <button class="main-button" ${act('close')}>Готово</button>`);

// ---------- Копия истории ----------
async function backup() {
  const name = `pomidorishche-${c.toISO(day)}`, text = c.serialize(state);
  const files = [new File([text], `${name}.json`, { type: 'application/json' }), new File([text], `${name}.txt`, { type: 'text/plain' })];
  const file = files.find((f) => navigator.canShare?.({ files: [f] }));
  if (file) {
    try { await navigator.share({ files: [file] }); } catch (error) {
      if (error.name !== 'AbortError') ask('Копия не сохранилась', 'Попробуй ещё раз.', []);
      return;
    }
  } else {
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(files[0]), download: files[0].name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }
  apply((s) => { s.remindedAt = Date.now(); });
}
async function restore(file) {
  let copy;
  try { copy = c.parse(await file.text()); } catch {
    ask('Это не копия Помидорища', 'Файл не подошёл. Текущая история осталась на месте.', []);
    return;
  }
  const count = c.KINDS.reduce((n, k) => n + copy.marks[k].done.length, 0);
  ask('Заменить историю?', `Таймер, отметки и ачивки на этом телефоне заменятся данными из копии. Отметок в ней: ${count}.`, [['Заменить', () => {
    localStorage.setItem(`${KEY}.before-restore`, c.serialize(state));
    state = { ...copy, greeted: true };
    cheers = [];
    save();
    if (!apply()) render();
  }]]);
}

// ---------- Нажатия ----------
const actions = {
  tab: (v) => { tab = v; month = chosen = null; render(); scrollTo(0, 0); },
  peek: () => { peek = true; render(); scrollTo(0, 0); },
  unpeek: () => { peek = false; render(); scrollTo(0, 0); },
  greet: () => { apply((s) => { s.greeted = true; s.remindedAt = Date.now(); }); keep(); },
  start: () => apply((s) => c.start(s.timer, Date.now())),
  resume: () => apply((s) => c.resume(s.timer, Date.now())),
  next: (v) => apply((s) => c.startNext(s.timer, v, Date.now())),
  pause: () => ask('Поставить год на паузу?', 'Таймер замрёт, а дата созревания сдвинется на время паузы. Отметки можно ставить и дальше.', [['Остановить время', () => apply((s) => c.pause(s.timer, Date.now()))]]),
  reset: () => ask(state.timer.phase === 'work' ? 'Сбросить весь год?' : 'Начать перерыв заново?', `Счёт начнётся с ${c.phaseDays(state.timer)} дней. Отметки, календарь и ачивки останутся.`, [['Сбросить', () => apply((s) => c.reset(s.timer, Date.now()))]]),
  done: (v) => mark(v, 'done'),
  broken: (v) => mark(v, 'broken'),
  pick: (v) => { chosen = +v; const x = c.civil(chosen); month = { y: x.y, m: x.m }; render(); },
  month: (v) => { const m = month ?? c.civil(day), x = c.civil(c.dayOf(m.y, m.m + +v, 1)); month = { y: x.y, m: x.m }; render(); },
  cheer: nextCheer,
  about,
  backup,
  later: () => apply((s) => { s.remindedAt = Date.now(); }),
  answer: (v) => { $('dialog').close(); answers[+v](); },
  close: () => $('dialog').close(),
  update: () => { updating = true; waiting.postMessage('update'); setTimeout(() => location.reload(), 3000); },
};
function mark(value, what) {
  const [kind, on] = value.split(':');
  apply((s) => c.toggle(s.marks, kind, what, +on, Date.now()));
}
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-act]');
  if (button) actions[button.dataset.act](button.dataset.value);
  else if (event.target === $('dialog')) $('dialog').close();
});
document.addEventListener('change', (event) => {
  if (event.target.id === 'restore' && event.target.files[0]) restore(event.target.files[0]);
});

// ---------- Время идёт, пока экран открыт ----------
function tick() {
  const now = Date.now(), clock = $('clock');
  if (c.today(now) !== day) { day = c.today(now); render(); }
  if (clock) clock.textContent = c.clock(c.remaining(state.timer, now));
  apply();
}
setInterval(() => { if (!document.hidden) tick(); }, 1000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  tick();
  render();
  navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {});
});
// Вторая открытая копия поменяла историю: берём свежую, а не затираем
addEventListener('storage', (event) => { if (event.key === KEY && event.newValue) { state = load(); render(); } });

// ---------- Закрепить память, работать без сети, обновляться ----------
async function keep() {
  persisted = (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false;
}
async function register() {
  if (!('serviceWorker' in navigator)) return;
  const had = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Самая первая установка тоже меняет controller, но перезагружать из-за неё нечего
    if ((had || updating) && !reloading) { reloading = true; location.reload(); }
  });
  const registration = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  const offer = () => { if (registration.waiting && navigator.serviceWorker.controller) { waiting = registration.waiting; cheer(); } };
  offer();
  registration.addEventListener('updatefound', () => registration.installing?.addEventListener('statechange', offer));
}

apply();
render();
if (installed) keep().catch(() => {});
register().catch(() => {});
