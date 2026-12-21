import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

it('pauses updates while hidden and resumes once when shown', async () => {
  const document = Object.assign(new EventTarget(), { hidden: false });
  const window = { ecoVisiblePolling: undefined as unknown as
    (load: () => Promise<void>) => { start(): void; stop(): void } };
  jest.useFakeTimers();
  try {
    runInNewContext(readFileSync(resolve('../frontend/panel-polling.js'), 'utf8'), {
      window, document, setInterval, clearInterval,
    });
    const load = jest.fn().mockResolvedValue(undefined);
    const polling = window.ecoVisiblePolling(load);
    polling.start();
    await jest.advanceTimersByTimeAsync(5000);
    expect(load).toHaveBeenCalledTimes(2);
    document.hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    await jest.advanceTimersByTimeAsync(15000);
    expect(load).toHaveBeenCalledTimes(2);
    document.hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(load).toHaveBeenCalledTimes(3);
    polling.stop();
    await jest.advanceTimersByTimeAsync(15000);
    expect(load).toHaveBeenCalledTimes(3);
  } finally { jest.useRealTimers(); }
});
