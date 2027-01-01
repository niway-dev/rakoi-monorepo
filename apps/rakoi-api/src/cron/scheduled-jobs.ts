export interface ScheduledJob {
  name: string;
  run: () => Promise<unknown>;
}

/** Run every daily job even when one fails, logging each rejection. */
export async function runScheduledJobs(jobs: readonly ScheduledJob[]): Promise<void> {
  const results = await Promise.allSettled(jobs.map(async (job) => job.run()));
  results.forEach((result, index) => {
    if (result.status === "rejected") {
      const { reason } = result;
      if (reason instanceof Error && reason.cause !== undefined) {
        console.error(`[cron] ${jobs[index]!.name} job failed:`, reason, "cause:", reason.cause);
      } else {
        console.error(`[cron] ${jobs[index]!.name} job failed:`, reason);
      }
    }
  });
}
