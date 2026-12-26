/**
 * One street, one voice at a time. Every NPC shares the small "any" pool of idle lines, so two people standing together
 * used to say the same sentence within seconds of each other. The gate leaves a quiet gap between any two barks and
 * remembers the last few lines so a line is not heard again until the others have had a turn.
 */
export const barkGate = {
  last: -Infinity, recent: [] as string[], gapMs: 9000, memory: 3,
  open(now: number) { return now - this.last >= this.gapMs; },
  said(id: string, now: number) { this.last = now; this.recent.push(id); if (this.recent.length > this.memory) this.recent.shift(); },
  fresh<T extends { id: string }>(pool: T[]) { const unused = pool.filter(l => !this.recent.includes(l.id)); return unused.length ? unused : pool; },
};
/** "Out this early?" is for the morning and "Lovely evening" for the evening; everything else can be said at any hour. */
export const timely = (id: string, hour: number) => (id.endsWith("greet_morning") ? hour >= 4.5 && hour < 10 : id.endsWith("greet_evening") ? hour >= 16.5 && hour < 21.5 : true);
