import { subjectIds, type Q } from './questions';

/** Runs a list of questions: a wrong answer comes back once at the end. */
export class Session {
  private queue: Q[];
  private retries = new WeakSet<Q>();
  private first = new Map<string, boolean>();
  private currentRun = 0;
  private best = 0;
  private wrong = 0;

  constructor(qs: Q[]) {
    this.queue = [...qs];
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
