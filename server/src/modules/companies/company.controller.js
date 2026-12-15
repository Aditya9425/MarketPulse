import ApiResponse from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import * as scoringService from "../scoring/scoring.service.js";
import * as companyService from "./company.service.js";

export const createCompany = asyncHandler(async (req, res) => {
  const company = await companyService.createCompany({
    data: req.body,
    actor: req.user,
    req
  });
  res.status(201).json(new ApiResponse({ company }, "Company created successfully"));
});

export const listCompanies = asyncHandler(async (req, res) => {
  const result = await companyService.listCompanies({
    query: req.validated.query,
    actor: req.user
  });
  res
    .status(200)
    .json(new ApiResponse({ companies: result.items }, "Companies retrieved", result.meta));
});

export const getCompanyById = asyncHandler(async (req, res) => {
  const company = await companyService.getCompanyById({
    companyId: req.params.id,
    includeArchived: Boolean(req.validated?.query?.includeArchived),
    actor: req.user
  });
  res.status(200).json(new ApiResponse({ company }, "Company retrieved"));
});

export const listCompanyCampaigns = asyncHandler(async (req, res) => {
  const campaigns = await companyService.listCompanyCampaigns({
    companyId: req.params.id,
    actor: req.user
  });
  res.status(200).json(new ApiResponse({ campaigns }, "Company campaign associations retrieved"));
});

export const updateCompany = asyncHandler(async (req, res) => {
  const company = await companyService.updateCompany({
    companyId: req.params.id,
    data: req.body,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ company }, "Company updated successfully"));
});

export const assignCompany = asyncHandler(async (req, res) => {
  const company = await companyService.assignCompany({
    companyId: req.params.id,
    assignedTo: req.body.assignedTo,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ company }, "Company assigned successfully"));
});

export const archiveCompany = asyncHandler(async (req, res) => {
  const company = await companyService.archiveCompany({
    companyId: req.params.id,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ company }, "Company archived successfully"));
});

export const restoreCompany = asyncHandler(async (req, res) => {
  const company = await companyService.restoreCompany({
    companyId: req.params.id,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ company }, "Company restored successfully"));
});

export const recalculateCompanyIntent = asyncHandler(async (req, res) => {
  const recalculation = await scoringService.recalculateCompanyIntentScore({
    companyId: req.params.id,
    actor: req.user,
    req
  });
  res
    .status(200)
    .json(new ApiResponse({ recalculation }, "Company intent score recalculated successfully"));
});

export const recoverCompanyScoring = asyncHandler(async (req, res) => {
  const recovery = await scoringService.recoverCompanyFailedActivities({
    companyId: req.params.id,
    actor: req.user,
    limit: req.body?.limit,
    req
  });
  res
    .status(200)
    .json(new ApiResponse({ recovery }, "Company activity scoring recovery completed"));
});
