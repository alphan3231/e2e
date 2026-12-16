/**
 * An assertion whose first read of the screen is slow, as after an app
 * launch: that read may finish past the deadline, as a later read may, and
 * the assertion judges what it returns.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { EngineError, resolveExpression, type SemanticNode } from '@e2e-dev/core/lib/engine/index';
import { sleep, withTimeout } from '@e2e-dev/core/lib/internal/time';
import { expect as expectFixture } from '../../src/expect/index.ts';
import { screenOver } from '../helpers/screen-over.ts';
import { snapshot } from '../helpers/snapshot.ts';
import { useFakeTime } from '../helpers/fake-time.ts';

useFakeTime();

const banner: SemanticNode = { ref: { id: 'banner', revision: '' }, role: 'alert', name: 'Saved', testId: 'banner' };

const timers: NodeJS.Timeout[] = [];
afterEach(() => {
  for (const timer of timers.splice(0)) clearTimeout(timer);
});

/**
 * A screen on the 5 s default assertion timeout whose `n`th read takes
 * `readMs(n)`, bounded by its call's budget, and whose banner shows up
 * `appearsAtMs` after it opens.
 */
async function slowScreen(readMs: (read: number) => number, appearsAtMs = 0) {
  let nodes: readonly SemanticNode[] = appearsAtMs === 0 ? [banner] : [];
  if (appearsAtMs > 0) timers.push(setTimeout(() => (nodes = [banner]), appearsAtMs));
  let reads = 0;
  const { screen } = await screenOver({
    locate: (expression, call) => {
      reads += 1;
      return withTimeout(
        sleep(readMs(reads)).then(() => resolveExpression(expression, nodes)),
        call.timeoutMs,
        () => new EngineError('OPERATION_TIMEOUT', 'locate timed out', { retryable: false }),
      );
    },
    observe: () => snapshot(nodes),
    timeoutMs: 5_000,
  });
  return screen.getByTestId('banner');
}

/** How `promise` settled and how long it took, in ms. */
async function timed(promise: Promise<unknown>): Promise<{ outcome: unknown; ms: number }> {
  const started = Date.now();
  const outcome = await promise.then(() => 'passed', (error: unknown) => error);
  return { outcome, ms: Date.now() - started };
}

describe('a slow first read', () => {
  it('passes on a first read that finishes past the deadline and sees the banner', async () => {
    const locator = await slowScreen(() => 6_000);
    const { outcome, ms } = await timed(expectFixture(locator).toBeVisible());
    expect(outcome).toBe('passed');
    expect(ms).toBe(6_000);
  });

  it('fails on what a first read past the deadline saw, not on its timing', async () => {
    const locator = await slowScreen(() => 6_000, 8_000);
    const { outcome, ms } = await timed(expectFixture(locator).toBeVisible());
    expect(outcome).toMatchObject({ code: 'ASSERTION_FAILED', details: { observed: 'no node', matches: 0 } });
    expect(ms).toBe(6_000);
  });

  it('passes on a first read within the deadline, and on a later read past it, as before', async () => {
    expect((await timed(expectFixture(await slowScreen(() => 4_000)).toBeVisible())).outcome).toBe('passed');
    // Every read takes 3 s and the banner shows at 4 s: the second read starts at 3.1 s and ends at 6.1 s.
    const { outcome, ms } = await timed(expectFixture(await slowScreen(() => 3_000, 4_000)).toBeVisible());
    expect(outcome).toBe('passed');
    expect(ms).toBe(6_100);
  });

  it('gives the first read no more than the timeout again past the deadline, then says the screen could not be read', async () => {
    const locator = await slowScreen(() => 60_000);
    const { outcome, ms } = await timed(expectFixture(locator, 'the banner shows').not.toBeVisible({ timeout: 2_000 }));
    expect(outcome).toMatchObject({
      code: 'ASSERTION_FAILED',
      message: [
        'the banner shows: expect.not.toBeVisible failed',
        'locator: getByTestId("banner")',
        'expected: not visible',
        'observed: nothing: the screen could not be read before the timeout',
      ].join('\n'),
      details: { observed: 'nothing: the screen could not be read before the timeout' },
      cause: { cause: { code: 'OPERATION_TIMEOUT' } },
    });
    expect((outcome as { details: object }).details).not.toHaveProperty('matches');
    expect(ms).toBe(4_000);
  });
});
