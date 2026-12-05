import ApiResponse from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import * as userService from "./user.service.js";

export const listAssignableUsers = asyncHandler(async (req, res) => {
  const users = await userService.listAssignableUsers(req.user);
  res.status(200).json(new ApiResponse({ users }, "Assignable users retrieved"));
});

export const listUsers = asyncHandler(async (req, res) => {
  const result = await userService.listUsers(req.validated.query);
  res.status(200).json(new ApiResponse({ users: result.items }, "Users retrieved", result.meta));
});

export const updateUserRole = asyncHandler(async (req, res) => {
  const user = await userService.updateUserRole({
    userId: req.params.id,
    ...req.body,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ user }, "User role updated"));
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await userService.updateUserStatus({
    userId: req.params.id,
    ...req.body,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ user }, "User status updated"));
});

export const resetUserPassword = asyncHandler(async (req, res) => {
  const result = await userService.resetUserPassword({
    userId: req.params.id,
    actor: req.user,
    req
  });
  res
    .status(200)
    .json(new ApiResponse(result, "Temporary password generated; user must change password"));
});
