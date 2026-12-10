import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { createTodoSchema, updateTodoSchema } from "./todos.validation.js";
import { listTodos, createTodo, updateTodo, deleteTodo } from "./todos.controller.js";

const router = Router();

router.use(authenticate);
router.get("/", listTodos);
router.post("/", validate(createTodoSchema), createTodo);
router.patch("/:id", validate(updateTodoSchema), updateTodo);
router.delete("/:id", deleteTodo);

export default router;
