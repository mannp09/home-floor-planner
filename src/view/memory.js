// What this browser remembers: the plan, the units and which challenges are done.

const KEY = 'home-floor-planner';

export function recall() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    // Private windows may refuse, and anyone can edit storage. Start fresh.
  }
  return {
    plan: typeof saved.plan === 'string' ? saved.plan : '',
    metric: saved.metric === true,
    solved: Array.isArray(saved.solved) ? saved.solved.filter((id) => typeof id === 'string').slice(0, 20) : [],
  };
}

export function remember(change) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...recall(), ...change }));
  } catch {
    // The page works without it.
  }
}
