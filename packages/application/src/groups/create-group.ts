import type { IGroupRepository, IGroupMemberRepository } from "@rakoi/domain/repositories";
import type { Group } from "@rakoi/domain/types";

export type CreateGroupInput = {
  name: string;
  description?: string;
  currencyCode?: string;
};

export async function createGroup(
  repos: {
    groupRepo: IGroupRepository;
    memberRepo: IGroupMemberRepository;
  },
  data: CreateGroupInput,
  userId: string,
  userName: string,
): Promise<Group> {
  const group = await repos.groupRepo.create({
    name: data.name.trim(),
    description: data.description?.trim() || null,
    currencyCode: data.currencyCode || "PEN",
    createdById: userId,
  });

  await repos.memberRepo.addMember(group.id, userId, userName, "admin");

  return group;
}
