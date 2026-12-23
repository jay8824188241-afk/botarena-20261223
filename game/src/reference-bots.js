// Bot interface: a bot is { id, name, blurb, bid(state) } where bid returns an
// integer bid or null to pass. state = { order:{size,ceiling,cost}, ordersLeft,
// orderIndex, capacityLeft, score, seat, seed, leg, rng01 }. Bots must be pure
// and deterministic: same state in, same bid out. rng01 is a seeded value the
// engine supplies so "random" bots stay replayable.

export const BOT_INTERFACE = 'bid(state) -> integer bid | null (pass)';

function clampBid(wanted, state) {
  const { cost, ceiling } = state.order;
  if (state.capacityLeft < state.order.size) return null;
  const bid = Math.round(wanted);
  if (bid <= cost || bid > ceiling) return null;
  return bid;
}

export const botSprint = {
  id: 'sprint', name: 'Sprint', color: '#ffb02e',
  blurb: 'Bids just above cost to win volume; skips fat orders when capacity runs low.',
  bid(state) {
    if (state.order.size >= 4 && state.capacityLeft <= 8) return null;
    return clampBid(state.order.cost + 1 + (state.order.size >= 4 ? 1 : 0), state);
  },
};

export const botMarge = {
  id: 'marge', name: 'Marge', color: '#2dd4bf',
  blurb: 'Bids for margin: wants at least 55% of the ceiling, else passes.',
  bid(state) {
    const wanted = Math.max(state.order.cost + 3, Math.floor(state.order.ceiling * 0.72));
    if (state.order.ceiling - state.order.cost < 4) return null;
    return clampBid(wanted, state);
  },
};

export const botTaktikV1 = {
  id: 'taktik-v1', name: 'Taktik 1.0', color: '#f472b6',
  blurb: 'Version 1: adapts markup to remaining capacity and orders left.',
  bid(state) {
    const scarcity = state.capacityLeft / Math.max(1, state.ordersLeft);
    const markup = scarcity < 0.6 ? 4 : scarcity < 1 ? 2 : 1;
    if (state.capacityLeft <= 5 && state.order.ceiling - state.order.cost < 6) return null;
    return clampBid(state.order.cost + markup, state);
  },
};

export const botTaktikV2 = {
  id: 'taktik-v2', name: 'Taktik 2.0', color: '#a78bfa',
  blurb: 'Version 2: prices capacity by ceiling density and saves room for rich late orders.',
  bid(state) {
    const headroom = state.order.ceiling - state.order.cost;
    if (headroom <= 1) return null;
    const density = headroom / state.order.size;
    const late = state.ordersLeft <= 8;
    if (!late && density < 1.2 && state.capacityLeft < 14) return null;
    if (state.capacityLeft <= 6 && density < 2.2 && !late) return null;
    const share = density >= 3 ? 0.34 : density >= 2 ? 0.26 : 0.16;
    const markup = Math.max(1, Math.floor(headroom * share));
    return clampBid(state.order.cost + markup, state);
  },
};

export const botZufallFix = {
  id: 'zufall-fix', name: 'Zufall-fix', color: '#38bdf8',
  blurb: 'Seeded pseudo-random markup from state.rng01 — chaotic but fully replayable.',
  bid(state) {
    const headroom = state.order.ceiling - state.order.cost;
    if (headroom < 1) return null;
    if (state.rng01 < 0.12) return null;
    const markup = 1 + Math.floor(state.rng01 * Math.max(1, headroom - 1));
    return clampBid(state.order.cost + markup, state);
  },
};

export const botSparsam = {
  id: 'sparsam', name: 'Sparsam', color: '#4ade80',
  blurb: 'Only takes small, rich orders; hoards capacity for the endgame.',
  bid(state) {
    const headroom = state.order.ceiling - state.order.cost;
    if (state.ordersLeft > 10 && (state.order.size > 3 || headroom < 7)) return null;
    return clampBid(state.order.cost + 2, state);
  },
};

export const REFERENCE_BOTS = [botSprint, botMarge, botTaktikV1, botTaktikV2, botZufallFix, botSparsam];

export function findBotById(id) {
  return REFERENCE_BOTS.find((b) => b.id === id) ?? REFERENCE_BOTS[0];
}
