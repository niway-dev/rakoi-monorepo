import { Data } from "effect";

export class GroupNotFound extends Data.TaggedError("GroupNotFound")<{}> {}
export class NotAdmin extends Data.TaggedError("NotAdmin")<{}> {}
export class MemberNotFound extends Data.TaggedError("MemberNotFound")<{}> {}
export class AlreadyMember extends Data.TaggedError("AlreadyMember")<{}> {}
export class InviteNotFound extends Data.TaggedError("InviteNotFound")<{}> {}
