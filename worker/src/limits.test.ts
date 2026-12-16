import { beforeEach, describe, expect, test } from 'vitest';
import { testDb } from '../test/d1';
import { Limits } from './limits';

const T = 1_800_000_000;
const DAY = 86_400;
let limits: Limits;

beforeEach(() => {
  limits = new Limits(testDb());
});

async function waitsAfterEachFailure(key: string, policy: 'signin' | 'reset', times: number, now = T) {
  const waits: number[] = [];
  for (let i = 0; i < times; i++) {
    await limits.count(key, now, policy);
    waits.push(await limits.wait(key, now));
  }
  return waits;
}

describe('sign-in guesses at one username', () => {
  test('five are free, then the wait doubles from a minute', async () => {
    expect(await limits.wait('user:dina_k:signin', T)).toBe(0);
    expect(await waitsAfterEachFailure('user:dina_k:signin', 'signin', 8)).toEqual([0, 0, 0, 0, 60, 120, 240, 480]);
  });

  test('the wait stops growing at an hour', async () => {
    expect((await waitsAfterEachFailure('user:dina_k:signin', 'signin', 14)).slice(-3)).toEqual([3600, 3600, 3600]);
  });

  test('the wait counts down', async () => {
    await waitsAfterEachFailure('user:dina_k:signin', 'signin', 5);
    expect(await limits.wait('user:dina_k:signin', T + 45)).toBe(15);
    expect(await limits.wait('user:dina_k:signin', T + 60)).toBe(0);
  });

  test('clearing starts the count again', async () => {
    await waitsAfterEachFailure('user:dina_k:signin', 'signin', 6);
    await limits.clear('user:dina_k:signin');
    expect(await limits.wait('user:dina_k:signin', T)).toBe(0);
    expect(await waitsAfterEachFailure('user:dina_k:signin', 'signin', 5)).toEqual([0, 0, 0, 0, 60]);
  });

  test('30 quiet days forget old mistakes', async () => {
    await waitsAfterEachFailure('user:dina_k:signin', 'signin', 4);
    expect(await waitsAfterEachFailure('user:dina_k:signin', 'signin', 1, T + 30 * DAY)).toEqual([0]);
  });

  test('each username counts on its own', async () => {
    await waitsAfterEachFailure('user:dina_k:signin', 'signin', 6);
    expect(await limits.wait('user:salma:signin', T)).toBe(0);
  });
});

describe('reset guesses at one username', () => {
  test('five are free, then the wait doubles up to a day', async () => {
    const waits = await waitsAfterEachFailure('user:dina_k:reset', 'reset', 18);
    expect(waits.slice(0, 7)).toEqual([0, 0, 0, 0, 60, 120, 240]);
    expect(waits.slice(-2)).toEqual([DAY, DAY]);
  });
});

describe('one address', () => {
  test('20 wrong tries an hour, then a wait until the hour is up', async () => {
    for (let i = 0; i < 19; i++) await limits.count('ip:203.0.113.5', T + i, 'address');
    expect(await limits.wait('ip:203.0.113.5', T + 19)).toBe(0);
    await limits.count('ip:203.0.113.5', T + 19, 'address');
    expect(await limits.wait('ip:203.0.113.5', T + 20)).toBe(3580);
    expect(await limits.wait('ip:203.0.113.5', T + 3600)).toBe(0);
  });

  test('a new hour starts a new count', async () => {
    for (let i = 0; i < 20; i++) await limits.count('ip:203.0.113.5', T, 'address');
    await limits.count('ip:203.0.113.5', T + 3600, 'address');
    expect(await limits.wait('ip:203.0.113.5', T + 3600)).toBe(0);
  });

  test('10 sign-ups a day', async () => {
    for (let i = 0; i < 9; i++) await limits.count('ip:203.0.113.5:signup', T, 'signup');
    expect(await limits.wait('ip:203.0.113.5:signup', T)).toBe(0);
    await limits.count('ip:203.0.113.5:signup', T + 100, 'signup');
    expect(await limits.wait('ip:203.0.113.5:signup', T + 100)).toBe(DAY - 100);
  });
});
