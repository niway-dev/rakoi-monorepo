import { z } from "zod";
import { oc } from "@orpc/contract";
import type { JsonifiedValue } from "@orpc/openapi-client";

const apiResponseSchema = <T extends z.ZodType>(dataSchema: T) =>
  z.object({ data: dataSchema.nullable(), error: z.object({ message: z.string() }).nullable() });

const friendUserSchema = z.object({
  userId: z.string(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  image: z.string().nullable(),
});

const pendingReceivedSchema = z.object({
  friendshipId: z.string(),
  userId: z.string(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  image: z.string().nullable(),
  createdAt: z.coerce.date(),
});

export type FriendRequestRow = JsonifiedValue<z.infer<typeof pendingReceivedSchema>>;

const pendingSentSchema = z.object({
  friendshipId: z.string(),
  userId: z.string(),
  name: z.string().nullable(),
  createdAt: z.coerce.date(),
});

// A full address only: any partial match would let an account list other users.
export const searchUsersInputSchema = z.object({ query: z.string().trim().pipe(z.email()) });

export const friendsContract = {
  listFriends: oc
    .route({ method: "GET", path: "/friends" })
    .input(z.object({}))
    .output(apiResponseSchema(z.array(friendUserSchema))),

  searchUsers: oc
    .route({ method: "GET", path: "/users/search" })
    .input(searchUsersInputSchema)
    .output(apiResponseSchema(z.array(friendUserSchema))),

  sendFriendRequest: oc
    .route({ method: "POST", path: "/friends/request", successStatus: 201 })
    .input(z.object({ addresseeId: z.string().min(1) }))
    .output(apiResponseSchema(z.object({ id: z.string() }))),

  acceptFriendRequest: oc
    .route({ method: "POST", path: "/friends/{friendshipId}/accept" })
    .input(z.object({ friendshipId: z.string().min(1) }))
    .output(apiResponseSchema(z.object({ accepted: z.boolean() }))),

  rejectFriendRequest: oc
    .route({ method: "POST", path: "/friends/{friendshipId}/reject" })
    .input(z.object({ friendshipId: z.string().min(1) }))
    .output(apiResponseSchema(z.object({ rejected: z.boolean() }))),

  listPendingRequests: oc
    .route({ method: "GET", path: "/friends/pending" })
    .input(z.object({}))
    .output(
      apiResponseSchema(
        z.object({
          received: z.array(pendingReceivedSchema),
          sent: z.array(pendingSentSchema),
        }),
      ),
    ),
};
