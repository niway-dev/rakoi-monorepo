import { Data } from "effect";

export class ConfigNotFound extends Data.TaggedError("ConfigNotFound")<{
  configId: string;
}> {}

export class ConfigInactive extends Data.TaggedError("ConfigInactive")<{}> {}

/** Why a cycle cannot be written from its config as it stands. */
export type CycleProblem = "payer_left" | "no_participants" | "split_mismatch" | "invalid_schedule";

export class CycleNotPossible extends Data.TaggedError("CycleNotPossible")<{
  reason: CycleProblem;
}> {}

/** `ahead`: the next cycle already exists. `today`: one was created today. */
export class CycleAlreadyCreated extends Data.TaggedError("CycleAlreadyCreated")<{
  reason: "ahead" | "today";
  periodStart: Date;
}> {}
