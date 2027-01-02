export async function captureOnce(lock: { current: boolean }, blocked: boolean, capture: () => Promise<void>) {
  if (blocked || lock.current) return;
  lock.current = true;
  try {
    await capture();
  } finally {
    lock.current = false;
  }
}
