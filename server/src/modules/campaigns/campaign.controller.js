import ApiResponse from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import * as campaignService from "./campaign.service.js";
import * as campaignAnalyticsService from "./campaignAnalytics.service.js";

export const createCampaign = asyncHandler(async (req, res) => {
  const campaign = await campaignService.createCampaign({
    data: req.body,
    actor: req.user,
    req
  });
  res.status(201).json(new ApiResponse({ campaign }, "Campaign created successfully"));
});

export const listCampaigns = asyncHandler(async (req, res) => {
  const result = await campaignService.listCampaigns({
    query: req.validated.query,
    actor: req.user
  });
  res
    .status(200)
    .json(new ApiResponse({ campaigns: result.items }, "Campaigns retrieved", result.meta));
});

export const getCampaignById = asyncHandler(async (req, res) => {
  const campaign = await campaignService.getCampaignById({
    campaignId: req.params.id,
    includeArchived: req.validated?.query?.includeArchived === "true",
    actor: req.user
  });
  res.status(200).json(new ApiResponse({ campaign }, "Campaign retrieved"));
});

export const updateCampaign = asyncHandler(async (req, res) => {
  const campaign = await campaignService.updateCampaign({
    campaignId: req.params.id,
    data: req.body,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ campaign }, "Campaign updated successfully"));
});

export const archiveCampaign = asyncHandler(async (req, res) => {
  const campaign = await campaignService.archiveCampaign({
    campaignId: req.params.id,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ campaign }, "Campaign archived successfully"));
});

export const restoreCampaign = asyncHandler(async (req, res) => {
  const campaign = await campaignService.restoreCampaign({
    campaignId: req.params.id,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse({ campaign }, "Campaign restored successfully"));
});

export const getCampaignAudience = asyncHandler(async (req, res) => {
  const audience = await campaignService.getCampaignAudience({
    campaignId: req.params.id,
    query: req.validated.query,
    actor: req.user
  });
  res.status(200).json(
    new ApiResponse(
      {
        associatedCompanies: audience.associatedCompanies,
        matchingCompanies: audience.matchingCompanies
      },
      "Campaign audience retrieved",
      audience.meta
    )
  );
});

export const addCompaniesToAudience = asyncHandler(async (req, res) => {
  const result = await campaignService.addCompaniesToAudience({
    campaignId: req.params.id,
    companyIds: req.body.companyIds,
    actor: req.user,
    req
  });
  const statusCode = result.partialSuccess ? 207 : 200;
  const message = result.partialSuccess
    ? "Campaign audience partially updated; a later association failed"
    : "Campaign audience updated successfully";
  res.status(statusCode).json(new ApiResponse(result, message));
});

export const removeCompanyFromAudience = asyncHandler(async (req, res) => {
  const result = await campaignService.removeCompanyFromAudience({
    campaignId: req.params.id,
    companyId: req.params.companyId,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse(result, "Company removed from campaign audience"));
});

export const getCampaignAnalytics = asyncHandler(async (req, res) => {
  const analytics = await campaignAnalyticsService.getCampaignAnalytics({
    campaignId: req.params.id,
    query: req.validated.query,
    actor: req.user
  });
  res.status(200).json(new ApiResponse(analytics, "Campaign analytics retrieved"));
});
