import { Data } from "effect";

export class PaymentNotFound extends Data.TaggedError("PaymentNotFound")<{
  paymentId: string;
}> {}

export class PaymentNotSubmitted extends Data.TaggedError("PaymentNotSubmitted")<{
  status: string;
}> {}

export class SettlementNotFound extends Data.TaggedError("SettlementNotFound")<{}> {}

export class NotMember extends Data.TaggedError("NotMember")<{}> {}

export class NotCreditor extends Data.TaggedError("NotCreditor")<{}> {}

export class NotDebtor extends Data.TaggedError("NotDebtor")<{}> {}

export class SettlementOverpaid extends Data.TaggedError("SettlementOverpaid")<{
  pendingSum?: number;
}> {}

export class InternalError extends Data.TaggedError("InternalError")<{
  operation: string;
  cause?: unknown;
}> {}
