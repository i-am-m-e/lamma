import { subjectIds, type Q } from './questions';

/** A session's state as plain data, to keep on the phone and carry on from later. */
export interface SessionPlace {
  queue: Q[];
  /** Per queued question: true for a comeback of one answered wrong. */
  retry: boolean[];
  first: Record<string, boolean>;
  run: number;
  best: number;
  wrong: number;
  /** Phrases she said she knew easily (missing in places saved before this existed). */
  easy?: string[];
}

/** Runs a list of questions: a wrong answer comes back once at the end. */
export class Session {
  private queue: Q[];
  private retries = new WeakSet<Q>();
  private first = new Map<string, boolean>();
  private currentRun = 0;
  private best = 0;
  private wrong = 0;
  private easyIds = new Set<string>();

  /** `encore`: asked once more at the end, like a comeback: never graded, never asked again. */
  constructor(qs: Q[], encore: Q[] = []) {
    this.queue = [...qs, ...encore];
    for (const q of encore) this.retries.add(q);
  }

  /** Carry on from a saved place. */
  static restore(place: SessionPlace): Session {
    const s = new Session(place.queue);
    s.queue.forEach((q, i) => {
      if (place.retry[i]) s.retries.add(q);
    });
    s.first = new Map(Object.entries(place.first));
    s.currentRun = place.run;
    s.best = place.best;
    s.wrong = place.wrong;
    s.easyIds = new Set(place.easy ?? []);
    return s;
  }

  snapshot(): SessionPlace {
    return {
      queue: [...this.queue],
      retry: this.queue.map((q) => this.retries.has(q)),
      first: Object.fromEntries(this.first),
      run: this.currentRun,
      best: this.best,
      wrong: this.wrong,
      easy: [...this.easyIds],
    };
  }

  /** She knew the question just answered easily: counts for its one phrase if she got it right first time. */
  markEasy(q: Q): void {
    const ids = subjectIds(q);
    if (ids.length === 1 && this.first.get(ids[0]) === true) this.easyIds.add(ids[0]);
  }

  /** Phrases she said she knew easily. */
  easy(): string[] {
    return [...this.easyIds];
  }

  current(): Q | null {
    return this.queue[0] ?? null;
  }

  /** `missed` lists the phrase ids of pairs missed in a match question. */
  answer(correct: boolean, missed: string[] = []): void {
    const q = this.queue.shift();
    if (!q) return;
    const isRetry = this.retries.has(q);
    if (!isRetry) {
      for (const id of subjectIds(q)) {
        const ok = q.kind === 'match' ? !missed.includes(id) : correct;
        this.first.set(id, (this.first.get(id) ?? true) && ok);
      }
    }
    if (correct) {
      this.currentRun++;
      this.best = Math.max(this.best, this.currentRun);
      return;
    }
    this.currentRun = 0;
    this.wrong++;
    if (!isRetry) {
      const again = { ...q } as Q;
      this.retries.add(again);
      this.queue.push(again);
    }
  }

  /** Change questions still to come; each keeps its turn, and whether it's a comeback. */
  swap(change: (q: Q) => Q): void {
    this.queue = this.queue.map((q) => {
      const next = change(q);
      if (next !== q && this.retries.has(q)) this.retries.add(next);
      return next;
    });
  }

  done(): boolean {
    return this.queue.length === 0;
  }

  /** Questions still to answer, comebacks included. */
  remaining(): number {
    return this.queue.length;
  }

  /** True when the current question is a comeback of one answered wrong. */
  isRetry(): boolean {
    const q = this.queue[0];
    return q ? this.retries.has(q) : false;
  }

  run(): number {
    return this.currentRun;
  }

  bestRun(): number {
    return this.best;
  }

  mistakes(): number {
    return this.wrong;
  }

  firstTry(): Record<string, boolean> {
    return Object.fromEntries(this.first);
  }
}
