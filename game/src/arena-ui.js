// Arena UI: live duel, replay, leaderboard, version comparison, developer page.
// Every screen is driven by runDuel() from duel-engine.js — no canned results.
import { runDuel, runRoundRobinLeaderboard, compareBotVersions, exportDuelLogJson, importDuelLogJson, START_CAPACITY } from './duel-engine.js';
import { REFERENCE_BOTS, findBotById, BOT_INTERFACE } from './reference-bots.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const state = {
  screen: params.get('screen') || 'arena',
  botAId: params.get('a') || 'taktik-v2',
  botBId: params.get('b') || 'sprint',
  seed: Number(params.get('seed') || 20261223),
  step: Number(params.get('step') || 17), // events revealed, 0..60
  playing: false, timer: null,
  log: null, leaderboard: null, comparison: null,
  versionXId: 'taktik-v1', versionYId: 'taktik-v2',
};

function allEvents(log) { return log.legs.flatMap((l) => l.events); }
function botOptions(selected) {
  return REFERENCE_BOTS.map((b) => `<option value="${b.id}"${b.id === selected ? ' selected' : ''}>${b.name}</option>`).join('');
}
function newDuel() {
  state.log = runDuel({ seed: state.seed, botA: findBotById(state.botAId), botB: findBotById(state.botBId) });
  state.step = Math.min(state.step, 60);
}
function totalsAtStep(log, step) {
  const totals = { [log.botA.id]: 0, [log.botB.id]: 0 };
  allEvents(log).slice(0, step).forEach((ev) => { if (ev.winnerBotId) totals[ev.winnerBotId] += ev.profit; });
  return totals;
}
function capacityPips(left, color) {
  let pips = '';
  for (let i = 0; i < START_CAPACITY; i++) pips += `<span class="pip${i < left ? ' on' : ''}" style="--c:${color}"></span>`;
  return `<div class="pips">${pips}</div>`;
}
function bidBar(ev, bidInfo) {
  const pct = bidInfo.bid === null ? 0 : Math.min(100, (bidInfo.bid / 28) * 100);
  const costPct = (ev.cost / 28) * 100; const ceilPct = (ev.ceiling / 28) * 100;
  return `<div class="bidbar"><div class="bidfill${bidInfo.valid ? '' : ' invalid'}" style="width:${pct}%"></div>
    <span class="tick cost" style="left:${costPct}%" title="cost ${ev.cost}"></span>
    <span class="tick ceil" style="left:${ceilPct}%" title="ceiling ${ev.ceiling}"></span></div>
    <div class="bidscale"><span>cost ${ev.cost}</span><span>ceiling ${ev.ceiling}</span></div>`;
}

function renderHeader() {
  $('seedHash').innerHTML = `SEED <b>${state.log.seed}</b> · LOG HASH <b>${state.log.hash}</b>`;
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.screen === state.screen));
}

function duelStage(mode) {
  const log = state.log; const events = allEvents(log);
  const step = Math.max(0, Math.min(60, state.step));
  const ev = events[Math.max(0, step - 1)] || events[0];
  const totals = totalsAtStep(log, step);
  const legBots = ev.leg === 1 ? [log.botA, log.botB] : [log.botB, log.botA];
  const seatCards = ev.bids.map((bidInfo, i) => {
    const bot = findBotById(bidInfo.botId);
    const won = ev.winnerSeat === bidInfo.seat;
    const cap = ev.capacityAfter[bidInfo.seat];
    return `<section class="botcard${won ? ' winner' : ''}" style="--c:${bot.color}">
      <div class="bothead"><span class="seat">SEAT ${bidInfo.seat}${bidInfo.seat === 'A' ? ' · tie priority' : ''}</span>
      <h2>${bot.name}</h2><span class="dueltotal">${totals[bot.id]} pts</span></div>
      <div class="bidline">${bidInfo.bid === null ? '<span class="pass">PASS</span>' : `<span class="bidnum">${bidInfo.bid}</span><span class="bidlabel">sealed bid</span>`}
      ${won ? `<span class="wonbadge">WON +${ev.profit}</span>` : `<span class="reason">${bidInfo.valid ? 'valid, outbid' : bidInfo.reason}</span>`}</div>
      ${bidBar(ev, bidInfo)}
      <div class="caprow"><span>capacity left <b>${cap}/${START_CAPACITY}</b></span><span>leg score <b>${ev.scoreAfter[bidInfo.seat]}</b></span></div>
      ${capacityPips(cap, bot.color)}
      <p class="blurb">${bot.blurb}</p></section>`;
  }).join('');
  const chips = events.map((e, i) => {
    const cls = i < step ? (e.winnerBotId === log.botA.id ? 'wa' : e.winnerBotId === log.botB.id ? 'wb' : 'none') : 'todo';
    return `<span class="chip ${cls}${i === step - 1 ? ' now' : ''}" title="Leg ${e.leg} order ${e.orderIndex}">${e.orderIndex}</span>`;
  }).join('');
  const finished = step >= 60;
  const verdict = finished
    ? (log.winnerBotId ? `🏆 ${findBotById(log.winnerBotId).name} wins the duel ${totals[log.botA.id]}–${totals[log.botB.id]} (both legs, seats swapped)` : `Draw ${totals[log.botA.id]}–${totals[log.botB.id]}`)
    : ev.why;
  return `<div class="controls">
      <label>Bot A <select id="selA">${botOptions(state.botAId)}</select></label>
      <label>Bot B <select id="selB">${botOptions(state.botBId)}</select></label>
      <label>Seed <input id="seedInput" type="number" value="${state.seed}"></label>
      <button id="btnNew" class="primary">▶ New duel</button>
      <span class="spacer"></span>
      <button id="btnBack">⏮ Step back</button>
      <button id="btnPlay" class="primary">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
      <button id="btnFwd">Step forward ⏭</button>
      <button id="btnEnd">Finish ⏩</button></div>
    <div class="orderbanner">
      <div><span class="legtag">LEG ${ev.leg} / 2 ${ev.leg === 2 ? '· seats swapped' : ''}</span>
      <h1>Order ${ev.orderIndex} / 30</h1></div>
      <div class="orderfacts">
        <span>size <b>${'▦'.repeat(ev.size)} ${ev.size}</b> units</span>
        <span>ceiling <b>${ev.ceiling}</b> pts</span>
        <span>cost <b>${ev.cost}</b> pts (3/unit)</span>
        <span>revealed <b>${step}/60</b> orders</span></div>
      <div class="scorebug"><span style="color:${findBotById(log.botA.id).color}">${log.botA.name} ${totals[log.botA.id]}</span> : <span style="color:${findBotById(log.botB.id).color}">${totals[log.botB.id]} ${log.botB.name}</span></div>
    </div>
    <div class="versus">${seatCards}</div>
    <p class="why${finished ? ' final' : ''}">${mode === 'replay' ? '🔎 Why: ' : ''}${verdict}</p>
    <div class="chips">${chips}</div>
    <p class="rulesline">Sealed bids · lowest valid bid wins · valid = integer above cost, at/below ceiling, enough capacity · equal bids → Seat A · no valid bid → nobody · same 30 orders replayed with seats swapped, 24 capacity each leg.</p>`;
}

function renderLeaderboard() {
  if (!state.leaderboard) state.leaderboard = runRoundRobinLeaderboard(REFERENCE_BOTS, state.seed, 4);
  const rows = state.leaderboard.map((r, i) => `<tr class="${i === 0 ? 'champ' : ''}">
    <td>${i + 1}</td><td><span class="dot" style="background:${r.bot.color}"></span><b>${r.bot.name}</b><small>${r.bot.blurb}</small></td>
    <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
    <td class="pts">${r.points}</td><td>${r.averageScore.toFixed(1)}</td></tr>`).join('');
  return `<div class="controls"><h1 class="screentitle">🏆 Leaderboard — round-robin</h1><span class="spacer"></span>
    <label>Base seed <input id="seedInput" type="number" value="${state.seed}"></label>
    <button id="btnLeague" class="primary">↻ Re-run league</button></div>
    <p class="sub">Every pair plays 4 duels on fixed seeds; each duel is the same 30 orders twice with seats swapped. League points: 3 per win, 1 per draw. Fully deterministic — re-running gives this exact table.</p>
    <table class="board"><thead><tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
}

function renderVersions() {
  const opponents = REFERENCE_BOTS.filter((b) => b.id !== state.versionXId && b.id !== state.versionYId).slice(0, 3);
  const seeds = [state.seed, state.seed + 101, state.seed + 202];
  state.comparison = compareBotVersions({ versionX: findBotById(state.versionXId), versionY: findBotById(state.versionYId), opponents, seeds });
  const c = state.comparison;
  const rows = c.rows.map((r) => `<tr><td>${r.opponent}</td><td>${r.seed}</td><td>${r.scoreX} <small>(opp ${r.oppScoreX})</small></td>
    <td>${r.scoreY} <small>(opp ${r.oppScoreY})</small></td><td class="${r.diff >= 0 ? 'up' : 'down'}">${r.diff >= 0 ? '+' : ''}${r.diff}</td></tr>`).join('');
  const changed = c.changedOrders.slice(0, 9).map((o) => `<li>vs ${o.opponent} · seed ${o.seed} · leg ${o.leg} order ${o.orderIndex} (size ${o.size}, ceiling ${o.ceiling}): X ${o.xResult} → Y ${o.yResult}</li>`).join('');
  return `<div class="controls"><h1 class="screentitle">🔬 Version comparison</h1>
    <label>Version X <select id="selX">${botOptions(state.versionXId)}</select></label>
    <label>Version Y <select id="selY">${botOptions(state.versionYId)}</select></label>
    <label>Seed <input id="seedInput" type="number" value="${state.seed}"></label>
    <button id="btnCompare" class="primary">↻ Compare</button></div>
    <p class="sub">X and Y face the same three opponents (${opponents.map((o) => o.name).join(', ')}) on the same seeds (${seeds.join(', ')}). Identical tasks — only the bot version changes.</p>
    <div class="diffbanner">Total: X <b>${c.totalX}</b> → Y <b>${c.totalY}</b> · difference <b class="${c.diff >= 0 ? 'up' : 'down'}">${c.diff >= 0 ? '+' : ''}${c.diff} pts</b> · ${c.changedOrders.length} orders changed result</div>
    <div class="twocol"><table class="board"><thead><tr><th>Opponent</th><th>Seed</th><th>X score</th><th>Y score</th><th>Δ Y−X</th></tr></thead><tbody>${rows}</tbody></table>
    <section class="panel"><h3>Orders where the result changed</h3><ul class="changed">${changed || '<li>None — versions played identically.</li>'}</ul></section></div>`;
}

function renderDeveloper() {
  return `<div class="controls"><h1 class="screentitle">🛠 Developer page</h1></div>
  <div class="twocol">
   <section class="panel"><h3>Bot interface</h3>
    <p>A bot is a JavaScript object whose <code>${BOT_INTERFACE}</code>. Return <code>null</code> to pass. Bots must be pure and deterministic — use <code>state.rng01</code> (seeded by the engine) instead of <code>Math.random()</code>.</p>
    <pre>export const myBot = {
  id: 'my-bot', name: 'MyBot',
  bid(state) {
    // state.order {size, ceiling, cost}
    // state.capacityLeft, state.ordersLeft
    // state.score, state.seat, state.rng01
    if (state.capacityLeft &lt; state.order.size) return null;
    return state.order.cost + 2; // integer &gt; cost, ≤ ceiling
  }
};</pre>
    <p>Add it to <code>REFERENCE_BOTS</code> in <code>src/reference-bots.js</code> and it appears in every picker, the league and version comparison.</p></section>
   <section class="panel"><h3>Duel log export / import (JSON)</h3>
    <p>Export the current duel (seed ${state.log.seed}, hash ${state.log.hash}) or paste a log to verify its hash and load it into Replay.</p>
    <textarea id="logText" rows="9" spellcheck="false" placeholder="Paste a botarena-duel-log/v1 JSON here…"></textarea>
    <div class="btnrow"><button id="btnExport" class="primary">⬇ Export current duel log</button>
    <button id="btnImport">⬆ Import &amp; verify hash</button></div>
    <p id="importMsg" class="sub"></p></section>
  </div>`;
}

function render() {
  renderHeader();
  const main = $('main');
  if (state.screen === 'arena') main.innerHTML = duelStage('arena');
  else if (state.screen === 'replay') main.innerHTML = duelStage('replay');
  else if (state.screen === 'leaderboard') main.innerHTML = renderLeaderboard();
  else if (state.screen === 'versions') main.innerHTML = renderVersions();
  else main.innerHTML = renderDeveloper();
  wire();
}

function stopPlay() { state.playing = false; if (state.timer) clearInterval(state.timer); state.timer = null; }
function wire() {
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  on('selA', 'change', (e) => { state.botAId = e.target.value; newDuel(); render(); });
  on('selB', 'change', (e) => { state.botBId = e.target.value; newDuel(); render(); });
  on('selX', 'change', (e) => { state.versionXId = e.target.value; render(); });
  on('selY', 'change', (e) => { state.versionYId = e.target.value; render(); });
  on('btnNew', 'click', () => { state.seed = Number($('seedInput').value || 1); state.step = 1; stopPlay(); newDuel(); render(); });
  on('btnLeague', 'click', () => { state.seed = Number($('seedInput').value || 1); state.leaderboard = null; newDuel(); render(); });
  on('btnCompare', 'click', () => { state.seed = Number($('seedInput').value || 1); newDuel(); render(); });
  on('btnFwd', 'click', () => { stopPlay(); state.step = Math.min(60, state.step + 1); render(); });
  on('btnBack', 'click', () => { stopPlay(); state.step = Math.max(1, state.step - 1); render(); });
  on('btnEnd', 'click', () => { stopPlay(); state.step = 60; render(); });
  on('btnPlay', 'click', () => {
    if (state.playing) { stopPlay(); render(); return; }
    if (state.step >= 60) state.step = 0;
    state.playing = true; render();
    state.timer = setInterval(() => {
      state.step += 1;
      if (state.step >= 60) stopPlay();
      render();
    }, 650);
  });
  on('btnExport', 'click', () => {
    const text = exportDuelLogJson(state.log);
    $('logText').value = text;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = `botarena-duel-seed-${state.log.seed}-${state.log.hash}.json`;
    a.click(); URL.revokeObjectURL(a.href);
  });
  on('btnImport', 'click', () => {
    try {
      const log = importDuelLogJson($('logText').value);
      state.log = log; state.seed = log.seed; state.botAId = log.botA.id; state.botBId = log.botB.id;
      state.step = 60; state.screen = 'replay'; render();
    } catch (err) { $('importMsg').textContent = `✗ Import failed: ${err.message}`; }
  });
}

document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
  stopPlay(); state.screen = t.dataset.screen; render();
}));
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea, select')) return;
  if (e.key === 'ArrowRight') { stopPlay(); state.step = Math.min(60, state.step + 1); render(); }
  if (e.key === 'ArrowLeft') { stopPlay(); state.step = Math.max(1, state.step - 1); render(); }
  if (e.key === ' ') { e.preventDefault(); const b = $('btnPlay'); if (b) b.click(); }
});

newDuel();
if (state.screen === 'replay' && !params.get('step')) state.step = 23;
render();
