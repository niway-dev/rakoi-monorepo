import type { ITodoRepository } from "@raiko/domain/repositories";
import type { UpdateTodo, TodoBase } from "@raiko/domain/schemas";

export async function updateTodo(
  repository: ITodoRepository,
  id: string,
  userId: string,
  data: UpdateTodo,
): Promise<TodoBase | null> {
  return repository.update(id, userId, data);
}
