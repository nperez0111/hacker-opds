/** Runs tasks in arrival order, with at most `concurrency` in flight. */
export function limitConcurrency(concurrency: number) {
  if (concurrency < 1 || (!Number.isInteger(concurrency) && concurrency !== Infinity)) {
    throw new TypeError("Expected concurrency to be a positive integer or Infinity");
  }

  let active = 0;
  const waiting: Array<() => void> = [];

  return async function run<T>(task: () => T | PromiseLike<T>): Promise<T> {
    if (active < concurrency) {
      active++;
    } else {
      await new Promise<void>((resolve) => waiting.push(resolve));
    }

    try {
      return await Promise.resolve().then(task);
    } finally {
      const next = waiting.shift();
      // Hand the slot directly to the next waiter so new arrivals can't skip it.
      if (next) next();
      else active--;
    }
  };
}
