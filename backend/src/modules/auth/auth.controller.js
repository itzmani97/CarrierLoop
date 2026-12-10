import * as authService from "./auth.service.js";

export async function login(req, res, next) {
  try {
    const { email, password } = req.validatedBody;
    const payload = await authService.login(email, password);
    return res.json(payload);
  } catch (error) {
    return next(error);
  }
}

export async function me(req, res) {
  return res.json({ user: authService.sanitizeAuthUser(req.user) });
}

export async function register(req, res, next) {
  try {
    const { companyName, fullName, email, password } = req.validatedBody;
    const payload = await authService.register({ companyName, fullName, email, password });
    return res.status(201).json(payload);
  } catch (error) {
    return next(error);
  }
}
