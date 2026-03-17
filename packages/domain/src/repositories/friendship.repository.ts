import type { Friendship } from "../types/entities";

export interface IFriendshipRepository {
  create(requesterId: string, addresseeId: string): Promise<Friendship>;
  findBetweenUsers(userA: string, userB: string): Promise<Friendship | null>;
  findById(friendshipId: string): Promise<Friendship | null>;
  updateStatus(friendshipId: string, status: string): Promise<void>;
  delete(friendshipId: string): Promise<void>;
  getAcceptedFriends(userId: string): Promise<
    {
      userId: string;
      name: string;
      email: string;
      image: string | null;
    }[]
  >;
  getPendingReceived(userId: string): Promise<
    {
      friendshipId: string;
      userId: string;
      name: string;
      email: string;
      image: string | null;
      createdAt: Date;
    }[]
  >;
  getPendingSent(userId: string): Promise<
    {
      friendshipId: string;
      userId: string;
      name: string;
      createdAt: Date;
    }[]
  >;
  searchUsers(
    query: string,
    excludeUserId: string,
  ): Promise<
    {
      userId: string;
      name: string;
      email: string;
      image: string | null;
    }[]
  >;
}
