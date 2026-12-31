export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startWorkerCronTicker } = await import('@/lib/workers/cron');
    startWorkerCronTicker();
  }
}
