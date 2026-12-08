import { describe, expect, it } from 'vitest';
import { Semaphore, SemaphoreFullError } from './semaphore.js';

describe('Semaphore', () => {
  it('limits concurrent work and caps the pending queue', async () => {
    const semaphore = new Semaphore(1, 1);
    let releaseFirst!: () => void;
    const first = semaphore.run(() => new Promise<string>((resolve) => { releaseFirst = () => resolve('first'); }));
    const second = semaphore.run(() => Promise.resolve('second'));

    expect(semaphore.activeCount).toBe(1);
    expect(semaphore.queuedCount).toBe(1);
    await expect(semaphore.run(() => Promise.resolve('third'))).rejects.toBeInstanceOf(SemaphoreFullError);

    releaseFirst();
    expect(await first).toBe('first');
    expect(await second).toBe('second');
    expect(semaphore.activeCount).toBe(0);
  });
});
