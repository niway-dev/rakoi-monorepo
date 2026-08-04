import { Data } from "effect";

export class SelfSettlement extends Data.TaggedError("SelfSettlement")<{}> {}
export class NotParty extends Data.TaggedError("NotParty")<{}> {}
export class AlreadySettled extends Data.TaggedError("AlreadySettled")<{}> {}
export class PayerNotMember extends Data.TaggedError("PayerNotMember")<{}> {}
/** Cross-currency settlement failed coherence checks (doc 05/07). */
export class InvalidCrossSettlement extends Data.TaggedError("InvalidCrossSettlement")<{
  reason: string;
}> {}
