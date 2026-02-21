import type { ITodoRepository } from "@raiko/domain/repositories";
import type { TodoBase } from "@raiko/domain/schemas";

export async function getTodo(
  repository: ITodoRepository,
  id: string,
  userId: string,
): Promise<TodoBase | null> {
  return repository.findById(id, userId);
}
