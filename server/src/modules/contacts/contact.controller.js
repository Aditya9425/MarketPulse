import ApiResponse from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import * as contactService from "./contact.service.js";

export const createContact = asyncHandler(async (req, res) => {
  const contact = await contactService.createContact({
    data: req.body,
    actor: req.user,
    req
  });
  res.status(201).json(new ApiResponse({ contact }, "Contact created successfully"));
});

export const listContacts = asyncHandler(async (req, res) => {
  const result = await contactService.listContacts({
    query: req.validated.query,
    actor: req.user
  });
  res
    .status(200)
    .json(new ApiResponse({ contacts: result.items }, "Contacts retrieved", result.meta));
});

export const getContactById = asyncHandler(async (req, res) => {
  const contact = await contactService.getContactById({
    contactId: req.params.id,
    includeArchived: Boolean(req.validated?.query?.includeArchived),
    actor: req.user
  });
  res.status(200).json(new ApiResponse({ contact }, "Contact retrieved"));
});

export const updateContact = asyncHandler(async (req, res) => {
  const contact = await contactService.updateContact({
    contactId: req.params.id,
    data: req.body,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ contact }, "Contact updated successfully"));
});

export const archiveContact = asyncHandler(async (req, res) => {
  const contact = await contactService.archiveContact({
    contactId: req.params.id,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ contact }, "Contact archived successfully"));
});

export const restoreContact = asyncHandler(async (req, res) => {
  const contact = await contactService.restoreContact({
    contactId: req.params.id,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ contact }, "Contact restored successfully"));
});
