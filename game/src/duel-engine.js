// BotArena duel engine: sealed-bid delivery orders, deterministic from a seed.
// Rules: 30 orders (size 1-5, ceiling 8-28), each bot starts each playing with
// 24 capacity, cost is 3 points per capacity unit, a valid bid is an integer
// above cost and at or below the ceiling from a bot with enough capacity.
// Lowest valid bid wins; equal bids go to Seat A (fixed seat priority, shown
// in the UI). The winner spends capacity and earns bid - cost. The same order
// sequence is played twice with seats swapped; higher total wins the duel.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY_SEAT = 'A';

export function seededRandom(seed) {
  let a = (seed >>> 0) || 1;
  return function nextRandom() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrderSequence(seed) {
  const rand = seededRandom(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rand() * 5);
    const ceiling = 8 + Math.floor(rand() * 21); // 8..28
    orders.push({ index: i + 1, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

function judgeBid(bot, state) {
  let bid = null;
  try { bid = bot.bid(state); } catch { bid = null; }
  if (bid === null || bid === undefined) return { bid: null, valid: false, reason: 'pass' };
  if (!Number.isInteger(bid)) return { bid, valid: false, reason: 'not an integer bid' };
  if (state.capacityLeft < state.order.size) return { bid, valid: false, reason: 'not enough capacity' };
  if (bid <= state.order.cost) return { bid, valid: false, reason: 'bid not above cost' };
  if (bid > state.order.ceiling) return { bid, valid: false, reason: 'bid above ceiling' };
  return { bid, valid: true, reason: 'valid' };
}

export function playOneLeg({ seed, orders, seatA, seatB, leg }) {
  const rand = seededRandom((seed ^ (leg * 0x9E3779B9)) >>> 0);
  const seats = [
    { seat: 'A', bot: seatA, capacityLeft: START_CAPACITY, score: 0, won: 0 },
    { seat: 'B', bot: seatB, capacityLeft: START_CAPACITY, score: 0, won: 0 },
  ];
  const events = [];
  orders.forEach((order, i) => {
    const judged = seats.map((s) => {
      const state = {
        order, ordersLeft: orders.length - i, orderIndex: i,
        capacityLeft: s.capacityLeft, score: s.score, seat: s.seat,
        seed, leg, rng01: rand(),
      };
      return { ...s, ...judgeBid(s.bot, state) };
    });
    const valid = judged.filter((j) => j.valid);
    let winner = null; let why;
    if (valid.length === 0) {
      why = 'No valid bid — order goes to nobody.';
    } else if (valid.length === 1) {
      winner = valid[0];
      why = `Only ${winner.bot.name} made a valid bid.`;
    } else if (judged[0].bid === judged[1].bid) {
      winner = judged[0];
      why = `Equal bids at ${winner.bid} — fixed seat priority gives it to Seat A (${winner.bot.name}).`;
    } else {
      winner = judged[0].bid < judged[1].bid ? judged[0] : judged[1];
      const loser = winner === judged[0] ? judged[1] : judged[0];
      why = `${winner.bot.name} bid lower (${winner.bid} < ${loser.bid}) and wins the sealed bid.`;
    }
    let profit = 0;
    if (winner) {
      profit = winner.bid - order.cost;
      const seatState = seats.find((s) => s.seat === winner.seat);
      seatState.capacityLeft -= order.size;
      seatState.score += profit;
      seatState.won += 1;
    }
    events.push({
      leg, orderIndex: i + 1, size: order.size, ceiling: order.ceiling, cost: order.cost,
      bids: judged.map((j) => ({ seat: j.seat, botId: j.bot.id, botName: j.bot.name, bid: j.bid, valid: j.valid, reason: j.reason })),
      winnerSeat: winner ? winner.seat : null,
      winnerBotId: winner ? winner.bot.id : null,
      profit, why,
      capacityAfter: { A: seats[0].capacityLeft, B: seats[1].capacityLeft },
      scoreAfter: { A: seats[0].score, B: seats[1].score },
    });
  });
  return { leg, seatABotId: seatA.id, seatBBotId: seatB.id, events,
    legScore: { A: seats[0].score, B: seats[1].score } };
}

export function runDuel({ seed, botA, botB }) {
  const orders = generateOrderSequence(seed);
  const leg1 = playOneLeg({ seed, orders, seatA: botA, seatB: botB, leg: 1 });
  const leg2 = playOneLeg({ seed, orders, seatA: botB, seatB: botA, leg: 2 });
  const totalA = leg1.legScore.A + leg2.legScore.B;
  const totalB = leg1.legScore.B + leg2.legScore.A;
  const log = {
    format: 'botarena-duel-log/v1', seed,
    botA: { id: botA.id, name: botA.name }, botB: { id: botB.id, name: botB.name },
    tiePrioritySeat: TIE_PRIORITY_SEAT, startCapacity: START_CAPACITY,
    orders, legs: [leg1, leg2], totals: { [botA.id]: totalA, [botB.id]: totalB },
    winnerBotId: totalA === totalB ? null : (totalA > totalB ? botA.id : botB.id),
  };
  log.hash = hashDuelLog(log);
  return log;
}

export function hashDuelLog(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h1 = 0xdeadbeef; let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (log.format !== 'botarena-duel-log/v1' || !Array.isArray(log.legs) || log.legs.length !== 2) {
    throw new Error('Not a botarena-duel-log/v1 log.');
  }
  const recomputed = hashDuelLog(log);
  if (log.hash !== recomputed) throw new Error(`Hash mismatch: log says ${log.hash}, recomputed ${recomputed}.`);
  return log;
}

export function runRoundRobinLeaderboard(bots, baseSeed, duelsPerPair = 4) {
  const table = new Map(bots.map((b) => [b.id, { bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0 }]));
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (let k = 0; k < duelsPerPair; k++) {
        const log = runDuel({ seed: baseSeed + k * 7919 + i * 104729 + j * 1299709, botA: bots[i], botB: bots[j] });
        const a = table.get(bots[i].id); const b = table.get(bots[j].id);
        a.played++; b.played++;
        a.scoreSum += log.totals[bots[i].id]; b.scoreSum += log.totals[bots[j].id];
        if (log.winnerBotId === null) { a.draws++; b.draws++; a.points += 1; b.points += 1; }
        else if (log.winnerBotId === bots[i].id) { a.wins++; b.losses++; a.points += 3; }
        else { b.wins++; a.losses++; b.points += 3; }
      }
    }
  }
  return [...table.values()]
    .map((r) => ({ ...r, averageScore: r.played ? r.scoreSum / r.played : 0 }))
    .sort((x, y) => y.points - x.points || y.averageScore - x.averageScore || x.bot.name.localeCompare(y.bot.name));
}

export function compareBotVersions({ versionX, versionY, opponents, seeds }) {
  const rows = []; const changedOrders = [];
  let totalX = 0; let totalY = 0;
  for (const opponent of opponents) {
    for (const seed of seeds) {
      const logX = runDuel({ seed, botA: versionX, botB: opponent });
      const logY = runDuel({ seed, botA: versionY, botB: opponent });
      const scoreX = logX.totals[versionX.id]; const scoreY = logY.totals[versionY.id];
      totalX += scoreX; totalY += scoreY;
      rows.push({ opponent: opponent.name, seed, scoreX, scoreY, diff: scoreY - scoreX,
        oppScoreX: logX.totals[opponent.id], oppScoreY: logY.totals[opponent.id] });
      logX.legs.forEach((leg, li) => {
        leg.events.forEach((ev, ei) => {
          const other = logY.legs[li].events[ei];
          const mineX = ev.winnerBotId === versionX.id;
          const mineY = other.winnerBotId === versionY.id;
          if (mineX !== mineY || (mineX && ev.profit !== other.profit)) {
            changedOrders.push({ opponent: opponent.name, seed, leg: li + 1, orderIndex: ev.orderIndex,
              size: ev.size, ceiling: ev.ceiling,
              xResult: mineX ? `won +${ev.profit}` : 'lost/passed',
              yResult: mineY ? `won +${other.profit}` : 'lost/passed' });
          }
        });
      });
    }
  }
  return { rows, changedOrders, totalX, totalY, diff: totalY - totalX };
}
