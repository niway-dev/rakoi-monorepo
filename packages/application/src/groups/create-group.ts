import type { IGroupRepository, IGroupMemberRepository } from "@rakoi/domain/repositories";
import type { Group, Result } from "@rakoi/domain/types";

export type CreateGroupInput = {
  name: string;
  description?: string;
  currencyCode?: string;
};

export type CreateGroupError = { code: "INTERNAL_ERROR"; message: string };

export async function createGroup(
  repos: {
    groupRepo: IGroupRepository;
    memberRepo: IGroupMemberRepository;
  },
  data: CreateGroupInput,
  userId: string,
  userName: string,
): Promise<Result<Group, CreateGroupError>> {
  try {
    const group = await repos.groupRepo.create({
      name: data.name.trim(),
      description: data.description?.trim() || null,
      currencyCode: data.currencyCode || "PEN",
      createdById: userId,
    });

    await repos.memberRepo.addMember(group.id, userId, userName, "admin");

    return { data: group, error: null };
  } catch (error) {
    console.error(
      JSON.stringify({
        fn: "useCase:createGroup",
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      }),
    );
    return {
      data: null,
      error: { code: "INTERNAL_ERROR", message: "Failed to create group" },
    };
  }
}
