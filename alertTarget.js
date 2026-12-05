// Remembers which token a tapped price-alert notification wants opened, until the Assets screen picks it up.
let pending = null;
const subs = new Set();
export function setAlertTarget(t) { pending = t; subs.forEach((f) => { try { f(); } catch (e) {} }); }
export function takeAlertTarget() { const t = pending; pending = null; return t; }
export function subscribeAlertTarget(f) { subs.add(f); return () => { subs.delete(f); }; }
