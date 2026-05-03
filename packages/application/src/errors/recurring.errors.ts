import { Data } from "effect";

export class ConfigNotFound extends Data.TaggedError("ConfigNotFound")<{
  configId: string;
}> {}

export class ConfigInactive extends Data.TaggedError("ConfigInactive")<{}> {}
