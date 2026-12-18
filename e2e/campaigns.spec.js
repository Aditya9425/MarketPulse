import { expect, test } from "@playwright/test";

const DASHBOARD_URL = "http://localhost:5173";

const ADMIN_USER = {
  id: "6751a2b3c4d5e6f7a8b9c001",
  firstName: "Aarav",
  lastName: "Admin",
  email: "admin@marketpulse.test",
  role: "admin",
  isActive: true
};

const MARKETING_USER = {
  id: "6751a2b3c4d5e6f7a8b9c004",
  firstName: "Tara",
  lastName: "Marketing",
  email: "tara@marketpulse.test",
  role: "marketing_manager",
  isActive: true
};

const SALES_MANAGER_USER = {
  id: "6751a2b3c4d5e6f7a8b9c002",
  firstName: "Meera",
  lastName: "Manager",
  email: "meera@marketpulse.test",
  role: "sales_manager",
  isActive: true
};

const SALES_REP_USER = {
  id: "6751a2b3c4d5e6f7a8b9c003",
  _id: "6751a2b3c4d5e6f7a8b9c003",
  firstName: "Neha",
  lastName: "Rep",
  email: "neha@marketpulse.test",
  role: "sales_representative",
  isActive: true
};

const CAMP_1_ID = "6756a2b3c4d5e6f7a8b9d001";
const CAMP_2_ID = "6756a2b3c4d5e6f7a8b9d002";
const COMP_1_ID = "6751a2b3c4d5e6f7a8b9d101";
const COMP_2_ID = "6751a2b3c4d5e6f7a8b9d102";
const COMP_3_ID = "6751a2b3c4d5e6f7a8b9d103";

function createInitialCampaigns() {
  return [
    {
      _id: CAMP_1_ID,
      name: "Diwali Bridal Outreach",
      description: "Target high-intent bridal jewellery chains",
      targetIndustry: "Jewellery Retail",
      targetLocation: { city: "Mumbai", state: "Maharashtra", country: "India" },
      minimumIntentScore: 60,
      targetCompanySize: ["Medium", "Large"],
      targetCompanyCount: 25,
      associatedCompanyCount: 1,
      startDate: "2026-10-01T00:00:00.000Z",
      endDate: "2026-11-15T00:00:00.000Z",
      status: "Active",
      archivedAt: null
    },
    {
      _id: CAMP_2_ID,
      name: "Q1 Gold Expo",
      description: "Exhibition follow-up",
      targetIndustry: "Gold Wholesale",
      targetLocation: { city: "Jaipur", state: "Rajasthan", country: "India" },
      minimumIntentScore: 0,
      targetCompanySize: ["Small"],
      targetCompanyCount: null,
      associatedCompanyCount: 0,
      startDate: null,
      endDate: null,
      status: "Draft",
      archivedAt: null
    }
  ];
}

async function setupCampaignE2EMocks(page, { user = MARKETING_USER } = {}) {
  const campaigns = createInitialCampaigns();
  const associatedByCampaign = new Map([
    [
      CAMP_1_ID,
      [
        {
          _id: COMP_1_ID,
          name: "Zaveri Heritage Jewels",
          industry: "Jewellery Retail",
          location: { city: "Mumbai", state: "Maharashtra", country: "India" },
          intentScore: 82,
          targetedAt: "2026-10-05T10:00:00.000Z"
        }
      ]
    ],
    [CAMP_2_ID, []]
  ]);

  const allCompanies = [
    {
      _id: COMP_1_ID,
      name: "Zaveri Heritage Jewels",
      website: "https://zaveri.example.com",
      industry: "Jewellery Retail",
      location: { city: "Mumbai", state: "Maharashtra", country: "India" },
      companySize: "Medium",
      status: "Prospect",
      intentScore: 82,
      intentClassification: "High",
      assignedTo: SALES_REP_USER,
      archivedAt: null
    },
    {
      _id: COMP_2_ID,
      name: "Kundan Palace",
      website: "https://kundan.example.com",
      industry: "Jewellery Retail",
      location: { city: "Jaipur", state: "Rajasthan", country: "India" },
      companySize: "Large",
      status: "Prospect",
      intentScore: 70,
      intentClassification: "Medium",
      assignedTo: SALES_REP_USER,
      archivedAt: null
    },
    {
      _id: COMP_3_ID,
      name: "Meenakari Exports",
      website: "https://meenakari.example.com",
      industry: "Jewellery Retail",
      location: { city: "Surat", state: "Gujarat", country: "India" },
      companySize: "Medium",
      status: "Prospect",
      intentScore: 65,
      intentClassification: "Medium",
      assignedTo: SALES_REP_USER,
      archivedAt: null
    }
  ];

  const requests = {
    listQueries: [],
    createdPayloads: [],
    updatedPayloads: [],
    analyticsQueries: [],
    audiencePostMode: "success",
    audiencePostCount: 0,
    failNextList: false,
    failNextAnalytics: false,
    failNextCompanyCampaigns: false,
    emptyCompanyCampaigns: false,
    archivedCompanyView: false
  };

  await page.route("**/api/v1/auth/csrf", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { csrfToken: "e2e-csrf" } })
    })
  );

  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { user } })
    })
  );

  await page.route("**/api/v1/users*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { users: [SALES_REP_USER] },
        meta: { page: 1, limit: 100, total: 1, totalPages: 1 }
      })
    })
  );

  await page.route("**/api/v1/contacts*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { contacts: [] },
        meta: { page: 1, limit: 10, total: 0, totalPages: 1 }
      })
    })
  );

  await page.route("**/api/v1/leads*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { leads: [] },
        meta: { page: 1, limit: 10, total: 0, totalPages: 1 }
      })
    })
  );

  await page.route("**/api/v1/companies/**", async (route) => {
    const url = new URL(route.request().url());
    const pathname = url.pathname;

    if (pathname.endsWith("/activities")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { activities: [] },
          meta: { page: 1, limit: 10, total: 0, totalPages: 1 }
        })
      });
    }

    if (pathname.endsWith("/campaigns")) {
      if (requests.failNextCompanyCampaigns) {
        return route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "INTERNAL_ERROR", message: "Failed to load company campaigns" }
          })
        });
      }
      const companyId = pathname.split("/").slice(-2)[0];
      const list = requests.emptyCompanyCampaigns
        ? []
        : campaigns
            .filter(
              (c) =>
                !c.archivedAt &&
                (associatedByCampaign.get(c._id) || []).some((a) => a._id === companyId)
            )
            .map((c) => ({
              _id: c._id,
              name: c.name,
              status: c.status,
              startDate: c.startDate,
              endDate: c.endDate,
              targetedAt: "2026-10-05T10:00:00.000Z"
            }));
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { campaigns: list }, meta: {} })
      });
    }

    const companyId = pathname.split("/").pop();
    const found = allCompanies.find((c) => c._id === companyId) || allCompanies[0];
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          company: requests.archivedCompanyView
            ? { ...found, archivedAt: "2026-12-01T00:00:00.000Z" }
            : found
        }
      })
    });
  });

  await page.route("**/api/v1/campaigns**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = url.pathname;
    const method = req.method();

    if (pathname.endsWith("/campaigns") && method === "GET") {
      if (requests.failNextList) {
        requests.failNextList = false;
        return route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "INTERNAL_ERROR", message: "Campaign list unavailable" }
          })
        });
      }

      const queryObj = Object.fromEntries(url.searchParams.entries());
      requests.listQueries.push(queryObj);

      const includeArchived = queryObj.includeArchived === "true";
      const search = (queryObj.search || "").toLowerCase();
      const status = queryObj.status || "";
      const pageNum = Number(queryObj.page || 1);

      let filtered = campaigns.filter((c) => {
        if (!includeArchived && c.archivedAt) return false;
        if (status && c.status !== status) return false;
        if (search && !c.name.toLowerCase().includes(search)) return false;
        return true;
      });

      if (queryObj.sortBy === "name") {
        filtered = [...filtered].sort((a, b) =>
          queryObj.sortOrder === "asc" ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)
        );
      }

      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { campaigns: filtered },
          meta: {
            page: pageNum,
            limit: 20,
            total: filtered.length > 0 ? 25 : 0,
            totalPages: filtered.length > 0 ? 2 : 1
          }
        })
      });
    }

    if (pathname.endsWith("/campaigns") && method === "POST") {
      const body = req.postDataJSON();
      requests.createdPayloads.push(body);
      const created = {
        _id: "6756a2b3c4d5e6f7a8b9d099",
        ...body,
        associatedCompanyCount: 0,
        archivedAt: null
      };
      campaigns.unshift(created);
      associatedByCampaign.set(created._id, []);
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { campaign: created } })
      });
    }

    const parts = pathname.split("/");
    const campaignsIdx = parts.indexOf("campaigns");
    const campaignId = parts[campaignsIdx + 1];
    const subResource = parts[campaignsIdx + 2];
    const targetCompanyId = parts[campaignsIdx + 3];
    const campaign = campaigns.find((c) => c._id === campaignId);

    if (!campaign) {
      return route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: { code: "CAMPAIGN_NOT_FOUND", message: "Campaign not found" }
        })
      });
    }

    if (!subResource && method === "GET") {
      const includeArchived = url.searchParams.get("includeArchived") === "true";
      if (campaign.archivedAt && !includeArchived) {
        return route.fulfill({
          status: 404,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "CAMPAIGN_NOT_FOUND", message: "Campaign not found" }
          })
        });
      }
      const associated = associatedByCampaign.get(campaignId) || [];
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { campaign: { ...campaign, associatedCompanyCount: associated.length } }
        })
      });
    }

    if (!subResource && method === "PATCH") {
      const body = req.postDataJSON();
      requests.updatedPayloads.push(body);
      Object.assign(campaign, body);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { campaign } })
      });
    }

    if (subResource === "archive" && method === "PATCH") {
      campaign.archivedAt = "2026-12-10T00:00:00.000Z";
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { campaign } })
      });
    }

    if (subResource === "restore" && method === "PATCH") {
      campaign.archivedAt = null;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { campaign } })
      });
    }

    if (subResource === "audience" && method === "GET") {
      const associated = associatedByCampaign.get(campaignId) || [];
      const associatedSet = new Set(associated.map((c) => c._id));
      const matchingCompanies = allCompanies.map((c) => ({
        ...c,
        isAssociated: associatedSet.has(c._id)
      }));
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { associatedCompanies: associated, matchingCompanies },
          meta: { page: 1, limit: 10, total: matchingCompanies.length, totalPages: 1 }
        })
      });
    }

    if (subResource === "audience" && method === "POST") {
      requests.audiencePostCount += 1;
      const { companyIds } = req.postDataJSON();
      const associated = associatedByCampaign.get(campaignId) || [];

      if (requests.audiencePostMode === "audit_failed") {
        const persistedId = companyIds[0];
        const compObj = allCompanies.find((c) => c._id === persistedId);
        if (compObj && !associated.some((a) => a._id === persistedId)) {
          associated.push({ ...compObj, targetedAt: "2026-10-08T10:00:00.000Z" });
          associatedByCampaign.set(campaignId, associated);
        }
        return route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: {
              code: "CAMPAIGN_AUDIENCE_AUDIT_FAILED",
              message:
                "Company associations were persisted, but post-insertion count, audit, or target-threshold recording failed",
              details: [
                {
                  addedCompanyIds: [persistedId],
                  skippedDuplicateIds: [],
                  failedCompanyId: companyIds[1] || null,
                  associatedCount: associated.length,
                  associatedCountConfirmed: true,
                  secondaryError: "Audit insert failed"
                }
              ]
            }
          })
        });
      }

      if (requests.audiencePostMode === "207") {
        const addedId = companyIds[0];
        const failedId = companyIds[1] || COMP_3_ID;
        const compObj = allCompanies.find((c) => c._id === addedId);
        if (compObj && !associated.some((a) => a._id === addedId)) {
          associated.push({ ...compObj, targetedAt: "2026-10-08T10:00:00.000Z" });
          associatedByCampaign.set(campaignId, associated);
        }
        return route.fulfill({
          status: 207,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            message: "Campaign audience partially updated; a later association failed",
            data: {
              partialSuccess: true,
              addedCount: 1,
              skippedCount: 0,
              addedCompanyIds: [addedId],
              skippedDuplicateIds: [],
              failedCompanyId: failedId,
              associatedCount: associated.length,
              targetReached: false
            }
          })
        });
      }

      for (const cid of companyIds) {
        const compObj = allCompanies.find((c) => c._id === cid);
        if (compObj && !associated.some((a) => a._id === cid)) {
          associated.push({ ...compObj, targetedAt: "2026-10-08T10:00:00.000Z" });
        }
      }
      associatedByCampaign.set(campaignId, associated);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "Campaign audience updated successfully",
          data: {
            partialSuccess: false,
            addedCount: companyIds.length,
            skippedCount: 0,
            addedCompanyIds: companyIds,
            skippedDuplicateIds: [],
            failedCompanyId: null,
            associatedCount: associated.length,
            targetReached: false
          }
        })
      });
    }

    if (subResource === "audience" && targetCompanyId && method === "DELETE") {
      const associated = associatedByCampaign.get(campaignId) || [];
      const next = associated.filter((c) => c._id !== targetCompanyId);
      associatedByCampaign.set(campaignId, next);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { removedCompanyId: targetCompanyId, associatedCount: next.length }
        })
      });
    }

    if (subResource === "analytics" && method === "GET") {
      if (requests.failNextAnalytics) {
        requests.failNextAnalytics = false;
        return route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "INTERNAL_ERROR", message: "Analytics query failed" }
          })
        });
      }
      const queryObj = Object.fromEntries(url.searchParams.entries());
      requests.analyticsQueries.push(queryObj);
      const includeArchived = queryObj.includeArchived === "true";
      if (campaign.archivedAt && !includeArchived) {
        return route.fulfill({
          status: 404,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "CAMPAIGN_NOT_FOUND", message: "Campaign not found" }
          })
        });
      }
      const associated = associatedByCampaign.get(campaignId) || [];
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            campaign,
            window: {
              businessTimezone: "Asia/Kolkata",
              from: queryObj.from || null,
              to: queryObj.to || null
            },
            metrics: {
              activeAssociatedCompanyCount: associated.length,
              historicalAssociationCount: Math.max(associated.length, 2),
              targetedContactCount: associated.length * 3,
              enquiriesCount: 4,
              eligibleLeadsCreated: 4,
              convertedLeads: 1,
              conversionRate: 25,
              leadsByStatus: {
                New: 1,
                Contacted: 1,
                Qualified: 1,
                Proposal: 0,
                Negotiation: 0,
                Converted: 1,
                Lost: 0
              }
            }
          }
        })
      });
    }

    return route.abort();
  });

  return { campaigns, requests };
}

test.describe("Phase 7 Campaigns E2E", () => {
  test("campaign listing, search, filters, sorting, pagination, create/edit validation, optional-field clearing, and cancel", async ({
    page
  }) => {
    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const { requests } = await setupCampaignE2EMocks(page, { user: MARKETING_USER });
    requests.failNextList = true;

    await page.goto(`${DASHBOARD_URL}/campaigns`);

    // Error state + retry
    await expect(page.getByText(/campaign list unavailable/i)).toBeVisible();
    await page.getByRole("button", { name: "Retry" }).click();

    await expect(page.getByRole("link", { name: "Diwali Bridal Outreach" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Q1 Gold Expo" })).toBeVisible();

    // Search + Status + Sort + Include Archived + Pagination
    await page.getByLabel("Search").fill("Diwali");
    await expect.poll(() => requests.listQueries.some((q) => q.search === "Diwali")).toBe(true);
    await expect(page.getByRole("link", { name: "Q1 Gold Expo" })).not.toBeVisible();

    await page.getByLabel("Search").fill("");
    await page.getByLabel("Status").selectOption("Completed");
    await expect(page.getByText(/no matching campaigns found/i)).toBeVisible();

    await page.getByRole("button", { name: "Reset Filters" }).click();
    await page.getByLabel("Sort By").selectOption("name");
    await page.getByLabel("Order").selectOption("asc");
    await page.getByLabel("Include archived campaigns").check();
    await expect
      .poll(() =>
        requests.listQueries.some(
          (q) => q.sortBy === "name" && q.sortOrder === "asc" && q.includeArchived === "true"
        )
      )
      .toBe(true);

    await page.getByRole("button", { name: "Next" }).click();
    await expect.poll(() => requests.listQueries.some((q) => q.page === "2")).toBe(true);

    // Create validation, cancel, and valid creation
    await page.getByRole("button", { name: "Create Campaign" }).click();
    const createDialog = page.getByRole("dialog");
    await createDialog.getByRole("button", { name: "Create Campaign" }).click();
    await expect(createDialog.getByText("Campaign name is required")).toBeVisible();
    await createDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(createDialog).not.toBeVisible();

    await page.getByRole("button", { name: "Create Campaign" }).click();
    const dialog2 = page.getByRole("dialog");
    await dialog2.getByLabel("Campaign Name *").fill("Akshaya Tritiya Launch");
    await dialog2.getByLabel("Start Date").fill("2026-04-20");
    await dialog2.getByLabel("End Date").fill("2026-04-10");
    await dialog2.getByRole("button", { name: "Create Campaign" }).click();
    await expect(dialog2.getByText("End date must be on or after start date")).toBeVisible();

    await dialog2.getByLabel("End Date").fill("2026-05-05");
    await dialog2.getByLabel("Target Company Count (Optional)").fill("15");
    await dialog2.getByRole("button", { name: "Create Campaign" }).click();
    await expect(page.getByText("Campaign created successfully.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Akshaya Tritiya Launch" })).toBeVisible();

    // Edit existing campaign and clear optional fields -> null
    await page.getByRole("button", { name: "Edit Diwali Bridal Outreach" }).click();
    const editDialog = page.getByRole("dialog");
    await editDialog.getByLabel("Campaign Name *").fill("Diwali Bridal Updated");
    await editDialog.getByLabel("Target Company Count (Optional)").fill("");
    await editDialog.getByLabel("Start Date").fill("");
    await editDialog.getByLabel("End Date").fill("");
    await editDialog.getByRole("button", { name: "Save Changes" }).click();

    await expect(page.getByText("Campaign updated successfully.")).toBeVisible();
    expect(requests.updatedPayloads[0]).toMatchObject({
      name: "Diwali Bridal Updated",
      targetCompanyCount: null,
      startDate: null,
      endDate: null
    });
    expect(pageErrors).toEqual([]);
  });

  test("campaign details lifecycle (archive/restore), audience management (200, 207, audit failure, remove), and analytics", async ({
    page
  }) => {
    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const { requests } = await setupCampaignE2EMocks(page, { user: ADMIN_USER });
    requests.failNextAnalytics = true;

    await page.goto(`${DASHBOARD_URL}/campaigns/${CAMP_1_ID}`);

    await expect(page.getByRole("heading", { name: "Diwali Bridal Outreach" })).toBeVisible();
    await expect(page.getByText("Zaveri Heritage Jewels")).toBeVisible();

    // Analytics error + retry
    await expect(page.getByText(/analytics query failed/i)).toBeVisible();
    await page.getByRole("button", { name: "Retry" }).click();

    await expect(page.getByText("25%")).toBeVisible();
    await expect(page.getByRole("progressbar", { name: "Converted leads" })).toHaveAttribute(
      "aria-valuenow",
      "25"
    );

    // Date filter validation & valid range
    await page.getByLabel("From").fill("2026-10-20");
    await page.getByLabel("To").fill("2026-10-10");
    await expect(page.getByText("To date must be on or after From date")).toBeVisible();
    await page.getByLabel("To").fill("2026-10-30");
    await expect
      .poll(() =>
        requests.analyticsQueries.some((q) => q.from === "2026-10-20" && q.to === "2026-10-30")
      )
      .toBe(true);
    await page.getByRole("button", { name: "Reset Dates" }).click();

    // Audience modal: HTTP 207 partial success
    requests.audiencePostMode = "207";
    await page.getByRole("button", { name: "Add Companies" }).click();
    const audModal = page.getByRole("dialog");
    await audModal.getByLabel("Select Kundan Palace").check();
    await audModal.getByLabel("Select Meenakari Exports").check();
    await audModal.getByRole("button", { name: "Add Selected (2)" }).click();

    await expect(audModal.getByText(/Partial success \(HTTP 207\):/i)).toBeVisible();
    await expect(audModal.getByText(/1 failed/i)).toBeVisible();

    // CAMPAIGN_AUDIENCE_AUDIT_FAILED: structured alert + no automatic retry
    requests.audiencePostMode = "audit_failed";
    const countBeforeAuditFail = requests.audiencePostCount;
    await audModal.getByLabel("Select Meenakari Exports").check();
    await audModal.getByRole("button", { name: "Add Selected (1)" }).click();
    await expect(
      audModal.getByText(/Partial persistence with audit\/count failure:/i)
    ).toBeVisible();
    await expect(audModal.getByText(/Persisted company IDs:/i)).toBeVisible();
    expect(requests.audiencePostCount).toBe(countBeforeAuditFail + 1);

    await audModal.getByRole("button", { name: "Close", exact: true }).click();

    // Remove company with confirmation
    await page.getByRole("button", { name: "Remove Kundan Palace" }).click();
    const removeConfirm = page.getByRole("dialog");
    await expect(
      removeConfirm.getByText(/archives the association record rather than physically/i)
    ).toBeVisible();
    await removeConfirm.getByRole("button", { name: "Remove" }).click();
    await expect(page.getByText(/Removed "Kundan Palace" from active audience/i)).toBeVisible();

    // Archive and Restore lifecycle with includeArchived=true analytics
    await page.getByRole("button", { name: "Archive" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Archive" }).click();
    await expect(page.getByText(/Archived "Diwali Bridal Outreach"/i)).toBeVisible();
    await expect(page.getByText(/This campaign is archived/i)).toBeVisible();
    await expect
      .poll(() => requests.analyticsQueries.some((q) => q.includeArchived === "true"))
      .toBe(true);

    await page.getByRole("button", { name: "Restore" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Restore" }).click();
    await expect(
      page.getByText(/Restored "Diwali Bridal Outreach" to active campaigns/i)
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Add Companies" })).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test("Company Details Campaign Associations panel, error/retry, empty, archived, and navigation", async ({
    page
  }) => {
    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const { requests } = await setupCampaignE2EMocks(page, { user: MARKETING_USER });
    requests.failNextCompanyCampaigns = true;

    await page.goto(`${DASHBOARD_URL}/companies/${COMP_1_ID}`);
    const section = page.getByRole("region", { name: "Campaign associations" });

    // Error + retry
    await expect(section.getByText(/failed to load company campaigns/i)).toBeVisible();
    requests.failNextCompanyCampaigns = false;
    await section.getByRole("button", { name: "Retry" }).click();

    // Active association + navigation to CampaignDetailsPage
    const campLink = section.getByRole("link", { name: "Diwali Bridal Outreach" });
    await expect(campLink).toBeVisible();
    await expect(section.getByRole("button")).toHaveCount(0);
    await campLink.click();
    await expect(page).toHaveURL(new RegExp(`/campaigns/${CAMP_1_ID}$`));
    await expect(page.getByRole("heading", { name: "Diwali Bridal Outreach" })).toBeVisible();

    // Empty associations state
    requests.emptyCompanyCampaigns = true;
    await page.goto(`${DASHBOARD_URL}/companies/${COMP_1_ID}`);
    await expect(
      page
        .getByRole("region", { name: "Campaign associations" })
        .getByText("No active campaign associations for this company.")
    ).toBeVisible();

    // Archived company behavior
    requests.archivedCompanyView = true;
    await page.goto(`${DASHBOARD_URL}/companies/${COMP_1_ID}?includeArchived=true`);
    await expect(
      page
        .getByRole("region", { name: "Campaign associations" })
        .getByText("Campaign associations are unavailable for archived companies.")
    ).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test("enforces RBAC for Sales roles, supports mobile viewport & dark theme with zero console errors", async ({
    page
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    // Sales Representative: can view Company Details associations, cannot access /campaigns or /campaigns/:id
    await setupCampaignE2EMocks(page, { user: SALES_REP_USER });
    await page.goto(`${DASHBOARD_URL}/companies/${COMP_1_ID}`);
    await expect(page.getByRole("link", { name: "Campaigns" })).toHaveCount(0);
    await expect(
      page
        .getByRole("region", { name: "Campaign associations" })
        .getByRole("link", { name: "Diwali Bridal Outreach" })
    ).toBeVisible();

    await page.goto(`${DASHBOARD_URL}/campaigns`);
    await expect(page.getByText(/access denied/i)).toBeVisible();

    await page.goto(`${DASHBOARD_URL}/campaigns/${CAMP_1_ID}`);
    await expect(page.getByText(/access denied/i)).toBeVisible();

    // Sales Manager: also blocked from /campaigns
    await setupCampaignE2EMocks(page, { user: SALES_MANAGER_USER });
    await page.goto(`${DASHBOARD_URL}/campaigns`);
    await expect(page.getByText(/access denied/i)).toBeVisible();

    // Marketing Manager on mobile viewport + dark theme toggle
    await page.setViewportSize({ width: 390, height: 844 });
    await setupCampaignE2EMocks(page, { user: MARKETING_USER });
    await page.goto(`${DASHBOARD_URL}/campaigns`);
    await expect(page.getByRole("link", { name: "Campaigns" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Diwali Bridal Outreach" })).toBeVisible();

    await page.getByRole("button", { name: /appearance preference:/i }).click();
    await page.getByRole("menuitemradio", { name: /^dark$/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
