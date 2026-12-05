import ApiResponse from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import * as leadService from "./lead.service.js";

export const createLead = asyncHandler(async (req, res) => {
  const lead = await leadService.createLead({
    data: req.body,
    actor: req.user,
    req
  });
  res.status(201).json(new ApiResponse({ lead }, "Lead created successfully"));
});

export const listLeads = asyncHandler(async (req, res) => {
  const result = await leadService.listLeads({
    query: req.validated.query,
    actor: req.user
  });
  res.status(200).json(new ApiResponse({ leads: result.items }, "Leads retrieved", result.meta));
});

export const getLeadById = asyncHandler(async (req, res) => {
  const lead = await leadService.getLeadById({
    leadId: req.params.id,
    includeArchived: Boolean(req.validated?.query?.includeArchived),
    actor: req.user
  });
  res.status(200).json(new ApiResponse({ lead }, "Lead retrieved"));
});

export const updateLead = asyncHandler(async (req, res) => {
  const lead = await leadService.updateLead({
    leadId: req.params.id,
    data: req.body,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ lead }, "Lead updated successfully"));
});

export const transitionLeadStatus = asyncHandler(async (req, res) => {
  const lead = await leadService.transitionLeadStatus({
    leadId: req.params.id,
    status: req.body.status,
    note: req.body.note,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ lead }, "Lead status updated successfully"));
});

export const assignLead = asyncHandler(async (req, res) => {
  const lead = await leadService.assignLead({
    leadId: req.params.id,
    assignedTo: req.body.assignedTo,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ lead }, "Lead assigned successfully"));
});

export const addLeadNote = asyncHandler(async (req, res) => {
  const lead = await leadService.addLeadNote({
    leadId: req.params.id,
    text: req.body.text,
    actor: req.user,
    req
  });
  res.status(201).json(new ApiResponse({ lead }, "Lead note added successfully"));
});

export const archiveLead = asyncHandler(async (req, res) => {
  const lead = await leadService.archiveLead({
    leadId: req.params.id,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ lead }, "Lead archived successfully"));
});

export const restoreLead = asyncHandler(async (req, res) => {
  const lead = await leadService.restoreLead({
    leadId: req.params.id,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ lead }, "Lead restored successfully"));
});
