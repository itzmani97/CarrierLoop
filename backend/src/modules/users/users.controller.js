import * as usersService from "./users.service.js";
import { logActivity } from "../activity/activity.service.js";

export async function listUsers(req, res, next) {
  try {
    const users = await usersService.listUsers();
    res.json(users);
  } catch (error) {
    next(error);
  }
}

export async function getMeta(req, res, next) {
  try {
    const meta = await usersService.listRoleMetadata();
    res.json(meta);
  } catch (error) {
    next(error);
  }
}

export async function createUser(req, res, next) {
  try {
    const user = await usersService.createUser(req.validatedBody);
    logActivity(req.user.id, req.user.name, `Created User: ${user.name} (${user.email})`, "user", user.id);
    res.status(201).json(user);
  } catch (error) {
    next(error);
  }
}

export async function updateUser(req, res, next) {
  try {
    const user = await usersService.updateUser(req.params.id, req.validatedBody);
    logActivity(req.user.id, req.user.name, `Updated User: ${user.name}`, "user", user.id);
    res.json(user);
  } catch (error) {
    next(error);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const user = await usersService.resetUserPassword(req.params.id, req.validatedBody.password);
    logActivity(req.user.id, req.user.name, `Reset password for user: ${user.name}`, "user", user.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export async function updateRolePermissions(req, res, next) {
  try {
    await usersService.updateRolePermissions(req.params.roleCode, req.validatedBody.permissions);
    logActivity(req.user.id, req.user.name, `Updated permissions for role: ${req.params.roleCode}`, "role", req.params.roleCode);
    const meta = await usersService.listRoleMetadata();
    res.json(meta);
  } catch (error) {
    next(error);
  }
}

export async function getMySignature(req, res, next) {
  try {
    const signature = await usersService.getSignature(req.user.id);
    res.json({ signature_data: signature });
  } catch (error) {
    next(error);
  }
}

export async function updateMySignature(req, res, next) {
  try {
    const signature = await usersService.updateSignature(req.user.id, req.body.signature_data);
    logActivity(req.user.id, req.user.name, `Updated signature profile`, "user", req.user.id);
    res.json({ signature_data: signature });
  } catch (error) {
    next(error);
  }
}

export async function getRegistrations(req, res, next) {
  try {
    const list = await usersService.listRegistrations();
    res.json({ registrations: list });
  } catch (error) {
    next(error);
  }
}

export async function updateRegistrationStatus(req, res, next) {
  try {
    const org = await usersService.updateRegistrationStatus(req.params.id, req.body.status);
    logActivity(req.user.id, req.user.name, `Updated Carrier Status for '${org.name}' to: ${org.status}`, "organization", org.id);
    res.json(org);
  } catch (error) {
    next(error);
  }
}
