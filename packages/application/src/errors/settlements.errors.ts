import { Data } from "effect";

export class SelfSettlement extends Data.TaggedError("SelfSettlement")<{}> {}
export class NotParty extends Data.TaggedError("NotParty")<{}> {}
export class AlreadySettled extends Data.TaggedError("AlreadySettled")<{}> {}
export class PayerNotMember extends Data.TaggedError("PayerNotMember")<{}> {}
