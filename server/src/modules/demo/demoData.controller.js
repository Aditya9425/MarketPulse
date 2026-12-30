import ApiResponse from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import * as demoDataService from "./demoData.service.js";

export const getAnalyticsOverview = asyncHandler(async (req, res) => {
  const overview = await demoDataService.getDemoAnalyticsOverview({
    query: req.validated.query
  });
  res.status(200).json(new ApiResponse(overview, "Demo analytics overview retrieved"));
});

export const getAnalyticsCharts = asyncHandler(async (req, res) => {
  const charts = await demoDataService.getDemoAnalyticsCharts({
    query: req.validated.query
  });
  res.status(200).json(new ApiResponse(charts, "Demo analytics charts retrieved"));
});

export const listCompanies = asyncHandler(async (req, res) => {
  const result = await demoDataService.listDemoCompanies({ query: req.validated.query });
  res
    .status(200)
    .json(new ApiResponse({ companies: result.items }, "Demo companies retrieved", result.meta));
});

export const getCompanyById = asyncHandler(async (req, res) => {
  const company = await demoDataService.getDemoCompanyById({
    companyId: req.params.id,
    includeArchived: Boolean(req.validated?.query?.includeArchived)
  });
  res.status(200).json(new ApiResponse({ company }, "Demo company retrieved"));
});

export const listCompanyActivities = asyncHandler(async (req, res) => {
  const result = await demoDataService.listDemoCompanyActivities({
    companyId: req.params.id,
    query: req.validated.query
  });
  res
    .status(200)
    .json(
      new ApiResponse(
        { activities: result.items },
        "Demo company activities retrieved",
        result.meta
      )
    );
});

export const listCompanyCampaigns = asyncHandler(async (req, res) => {
  const campaigns = await demoDataService.listDemoCompanyCampaigns({
    companyId: req.params.id
  });
  res
    .status(200)
    .json(new ApiResponse({ campaigns }, "Demo company campaign associations retrieved"));
});

export const listContacts = asyncHandler(async (req, res) => {
  const result = await demoDataService.listDemoContacts({ query: req.validated.query });
  res
    .status(200)
    .json(new ApiResponse({ contacts: result.items }, "Demo contacts retrieved", result.meta));
});

export const getContactById = asyncHandler(async (req, res) => {
  const contact = await demoDataService.getDemoContactById({
    contactId: req.params.id,
    includeArchived: Boolean(req.validated?.query?.includeArchived)
  });
  res.status(200).json(new ApiResponse({ contact }, "Demo contact retrieved"));
});

export const listLeads = asyncHandler(async (req, res) => {
  const result = await demoDataService.listDemoLeads({ query: req.validated.query });
  res
    .status(200)
    .json(new ApiResponse({ leads: result.items }, "Demo leads retrieved", result.meta));
});

export const getLeadById = asyncHandler(async (req, res) => {
  const lead = await demoDataService.getDemoLeadById({
    leadId: req.params.id,
    includeArchived: Boolean(req.validated?.query?.includeArchived)
  });
  res.status(200).json(new ApiResponse({ lead }, "Demo lead retrieved"));
});

export const listCampaigns = asyncHandler(async (req, res) => {
  const result = await demoDataService.listDemoCampaigns({ query: req.validated.query });
  res
    .status(200)
    .json(new ApiResponse({ campaigns: result.items }, "Demo campaigns retrieved", result.meta));
});

export const getCampaignById = asyncHandler(async (req, res) => {
  const campaign = await demoDataService.getDemoCampaignById({
    campaignId: req.params.id,
    includeArchived: req.validated?.query?.includeArchived === "true"
  });
  res.status(200).json(new ApiResponse({ campaign }, "Demo campaign retrieved"));
});

export const getCampaignAudience = asyncHandler(async (req, res) => {
  const audience = await demoDataService.getDemoCampaignAudience({
    campaignId: req.params.id,
    query: req.validated.query
  });
  res.status(200).json(
    new ApiResponse(
      {
        associatedCompanies: audience.associatedCompanies,
        matchingCompanies: audience.matchingCompanies
      },
      "Demo campaign audience retrieved",
      audience.meta
    )
  );
});

export const getCampaignAnalytics = asyncHandler(async (req, res) => {
  const analytics = await demoDataService.getDemoCampaignAnalytics({
    campaignId: req.params.id,
    query: req.validated.query
  });
  res.status(200).json(new ApiResponse(analytics, "Demo campaign analytics retrieved"));
});

export const listActivities = asyncHandler(async (req, res) => {
  const result = await demoDataService.listDemoActivities({ query: req.validated.query });
  res
    .status(200)
    .json(new ApiResponse({ activities: result.items }, "Demo activities retrieved", result.meta));
});

export const listEnquiries = asyncHandler(async (req, res) => {
  const result = await demoDataService.listDemoEnquiries({ query: req.validated.query });
  res
    .status(200)
    .json(new ApiResponse({ enquiries: result.items }, "Demo enquiries retrieved", result.meta));
});

export const getEnquiryById = asyncHandler(async (req, res) => {
  const enquiry = await demoDataService.getDemoEnquiryById({ enquiryId: req.params.id });
  res.status(200).json(new ApiResponse({ enquiry }, "Demo enquiry retrieved"));
});
