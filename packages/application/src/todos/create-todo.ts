import type { ITodoRepository } from "@raiko/domain/repositories";
import type { CreateTodo, TodoBase } from "@raiko/domain/schemas";

export async function createTodo(
  repository: ITodoRepository,
  data: CreateTodo,
  userId: string,
): Promise<TodoBase> {
  return repository.create({ ...data, userId });
}
