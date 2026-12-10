import * as todosService from "./todos.service.js";

export async function listTodos(req, res, next) {
  try {
    const result = await todosService.list();
    return res.json(result.rows);
  } catch (error) {
    return next(error);
  }
}

export async function createTodo(req, res, next) {
  try {
    const item = await todosService.create({
      ...req.validatedBody,
      created_by: req.user?.id || null
    });
    return res.status(201).json(item);
  } catch (error) {
    return next(error);
  }
}

export async function updateTodo(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid id" });
    }
    const item = await todosService.update(id, req.validatedBody);
    if (!item) return res.status(404).json({ message: "Todo not found" });
    return res.json(item);
  } catch (error) {
    return next(error);
  }
}

export async function deleteTodo(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid id" });
    }
    await todosService.remove(id);
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
}
