import type { Group } from "../types/entities";

export interface IGroupRepository {
  findById(groupId: string): Promise<Group | null>;
  findByIds(groupIds: string[]): Promise<Group[]>;
  create(data: {
    name: string;
    description: string | null;
    currencyCode: string;
    createdById: string;
  }): Promise<Group>;
  update(groupId: string, data: Partial<Omit<Group, "id" | "createdAt">>): Promise<void>;
  delete(groupId: string): Promise<void>;
}
