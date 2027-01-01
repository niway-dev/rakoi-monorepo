import { Effect, Layer } from "effect";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepoLive,
  MemberRepoLive,
  RecurringConfigRepoLive,
  RecurringCycleRepoLive,
} from "@rakoi/infra-db/layers";
import { runDueRecurring } from "@rakoi/application/recurring";
import { env } from "../env";
import { logError } from "../utils/log";

/** Creates the group recurring cycles that are due. */
export async function handleRecurringSchedule(now: Date = new Date()): Promise<void> {
  const db = createDatabaseClient(env.DATABASE_URL);
  const appLayer = Layer.mergeAll(
    MemberRepoLive(db),
    GroupRepoLive(db),
    RecurringConfigRepoLive(db),
    RecurringCycleRepoLive(db),
  );

  try {
    const { paused, failed } = await Effect.runPromise(
      runDueRecurring(now).pipe(Effect.provide(appLayer)),
    );
    for (const { configId, reason } of paused) {
      logError("cron:recurring", `paused: ${reason}`, { configId });
    }
    for (const { configId, error } of failed) {
      logError("cron:recurring", error, { configId });
    }
  } catch (error) {
    logError("cron:recurring", error);
  }
}
