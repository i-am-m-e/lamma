import { expect, test } from 'vitest';
import { content } from '../content';
import { buildGrammar } from './grammar';
import { mulberry32 } from './rng';

test('every example and question uses a live, recorded phrase, one question to a phrase', () => {
  expect(content.grammar.map((t) => t.id)).toEqual(['silent', 'el']);
  for (const t of content.grammar) {
    expect(t.title && t.about && t.lead && t.mark).toBeTruthy();
    for (const s of t.sections) {
      expect(s.title && s.text).toBeTruthy();
      expect(s.examples.length).toBeGreaterThan(0);
      for (const id of s.examples) expect(content.phrases, `${t.id}: ${id}`).toHaveProperty(id);
    }
    const asked = t.questions.map((q) => q.phrase);
    for (const id of asked) expect(content.phrases, `${t.id}: ${id}`).toHaveProperty(id);
    expect(new Set(asked).size).toBe(asked.length);
    expect(asked.length).toBeGreaterThanOrEqual(5);
    for (const q of t.questions) {
      expect(q.ask && q.why).toBeTruthy();
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options.length).toBeGreaterThan(1);
      if (q.word) expect(content.phrases[q.phrase].ar).toContain(q.word);
    }
  }
});

test('a round shuffles the choices and keeps the right one right', () => {
  const [topic] = content.grammar;
  const places = new Set<number>();
  for (let seed = 1; seed < 9; seed++) {
    const qs = buildGrammar(topic, content, mulberry32(seed));
    expect(qs).toHaveLength(topic.questions.length);
    for (const q of qs) {
      const from = topic.questions.find((x) => q.clip === `p/${x.phrase}`)!;
      expect(q.options[q.answer]).toBe(from.options[0]);
      expect([...q.options].sort()).toEqual([...from.options].sort());
      places.add(q.answer);
    }
  }
  expect(places.size).toBeGreaterThan(1);
});
