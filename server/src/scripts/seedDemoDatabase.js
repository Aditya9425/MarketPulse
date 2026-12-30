import crypto from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import logger from "../config/logger.js";
import { createDemoModelRegistry } from "../config/demoDatabase.js";
import { assertSafeDemoConnectionDbName, assertSafeDemoMongoUri } from "../config/demoUriGuard.js";
import User from "../modules/users/user.model.js";
import Company from "../modules/companies/company.model.js";
import Contact from "../modules/contacts/contact.model.js";
import Lead from "../modules/leads/lead.model.js";
import Activity from "../modules/activities/activity.model.js";
import Enquiry from "../modules/tracking/enquiry.model.js";
import Campaign from "../modules/campaigns/campaign.model.js";
import CampaignAccount from "../modules/campaigns/campaignAccount.model.js";
import {
  ACTIVITY_PROCESSING_STATUSES,
  ACTIVITY_TYPES,
  ENQUIRY_MATCH_STATUSES,
  ENQUIRY_PROCESSING_STATES
} from "../constants/activity.js";
import { CAMPAIGN_STATUSES } from "../constants/campaign.js";
import {
  COMPANY_SIZES,
  COMPANY_STATUSES,
  COMPANY_STATUS_VALUES,
  INTENT_CLASSIFICATIONS
} from "../constants/company.js";
import { LEAD_STATUSES } from "../constants/lead.js";
import { ROLES } from "../constants/roles.js";

export const DEMO_SEED_VERSION = "2026.12.d03a.1";
export const DEMO_SEED_ANCHOR_ISO = "2026-12-15T06:00:00.000Z";
const DEMO_PASSWORD_SENTINEL = "!DEMO_DISABLED!";

/**
 * Derive a deterministic 24-hex ObjectId from a stable natural key.
 * @param {string} key
 * @returns {mongoose.Types.ObjectId}
 */
export function deterministicObjectId(key) {
  const digest = crypto
    .createHash("sha256")
    .update(`marketpulse-demo:${DEMO_SEED_VERSION}:${key}`)
    .digest("hex")
    .slice(0, 24);
  return new mongoose.Types.ObjectId(digest);
}

function daysBefore(anchor, days) {
  return new Date(anchor.getTime() - days * 24 * 60 * 60 * 1000);
}

function classifyIntent(score) {
  if (score >= 70) return INTENT_CLASSIFICATIONS.HIGH;
  if (score >= 40) return INTENT_CLASSIFICATIONS.MEDIUM;
  return INTENT_CLASSIFICATIONS.LOW;
}

/**
 * Build the complete deterministic, fictional jewellery ERP demo dataset.
 * Contains ZERO production data, ZERO real emails, and ZERO Admin accounts.
 *
 * @param {{ anchorDate?: Date }} [options]
 */
export function buildDemoDataset({ anchorDate = new Date(DEMO_SEED_ANCHOR_ISO) } = {}) {
  const anchor = new Date(anchorDate);

  const userIds = {
    manager: deterministicObjectId("user:manager"),
    rep1: deterministicObjectId("user:rep1"),
    rep2: deterministicObjectId("user:rep2"),
    marketing: deterministicObjectId("user:marketing")
  };

  const users = [
    {
      _id: userIds.manager,
      firstName: "Meera",
      lastName: "Kulkarni",
      email: "meera.kulkarni@demo.marketpulse.invalid",
      passwordHash: DEMO_PASSWORD_SENTINEL,
      role: ROLES.SALES_MANAGER,
      managerId: null,
      isActive: true,
      mustChangePassword: false,
      emailVerifiedAt: daysBefore(anchor, 180),
      invitedBy: null,
      lastLoginAt: daysBefore(anchor, 1)
    },
    {
      _id: userIds.rep1,
      firstName: "Arjun",
      lastName: "Patel",
      email: "arjun.patel@demo.marketpulse.invalid",
      passwordHash: DEMO_PASSWORD_SENTINEL,
      role: ROLES.SALES_REPRESENTATIVE,
      managerId: userIds.manager,
      isActive: true,
      mustChangePassword: false,
      emailVerifiedAt: daysBefore(anchor, 160),
      invitedBy: userIds.manager,
      lastLoginAt: daysBefore(anchor, 2)
    },
    {
      _id: userIds.rep2,
      firstName: "Kavya",
      lastName: "Nair",
      email: "kavya.nair@demo.marketpulse.invalid",
      passwordHash: DEMO_PASSWORD_SENTINEL,
      role: ROLES.SALES_REPRESENTATIVE,
      managerId: userIds.manager,
      isActive: true,
      mustChangePassword: false,
      emailVerifiedAt: daysBefore(anchor, 150),
      invitedBy: userIds.manager,
      lastLoginAt: daysBefore(anchor, 3)
    },
    {
      _id: userIds.marketing,
      firstName: "Rohan",
      lastName: "Desai",
      email: "rohan.desai@demo.marketpulse.invalid",
      passwordHash: DEMO_PASSWORD_SENTINEL,
      role: ROLES.MARKETING_MANAGER,
      managerId: null,
      isActive: true,
      mustChangePassword: false,
      emailVerifiedAt: daysBefore(anchor, 170),
      invitedBy: null,
      lastLoginAt: daysBefore(anchor, 1)
    }
  ];

  const companySpecs = [
    [
      "jaipur-heritage",
      "Jaipur Heritage Jewels",
      "Bridal Gold Retail",
      "Jaipur",
      "Rajasthan",
      85,
      240000000,
      COMPANY_SIZES.MEDIUM,
      COMPANY_STATUSES.CUSTOMER,
      88,
      userIds.rep1,
      140
    ],
    [
      "surat-brilliants",
      "Surat Brilliants Export",
      "Diamond Manufacturing",
      "Surat",
      "Gujarat",
      240,
      680000000,
      COMPANY_SIZES.LARGE,
      COMPANY_STATUSES.PROSPECT,
      92,
      userIds.manager,
      130
    ],
    [
      "mumbai-bullion",
      "Deccan Bullion House",
      "Bullion Wholesale",
      "Mumbai",
      "Maharashtra",
      140,
      920000000,
      COMPANY_SIZES.LARGE,
      COMPANY_STATUSES.PROSPECT,
      76,
      userIds.rep2,
      118
    ],
    [
      "ahmedabad-ornaments",
      "Sabarmati Ornaments Ltd",
      "Gold & Silver Retail",
      "Ahmedabad",
      "Gujarat",
      48,
      120000000,
      COMPANY_SIZES.MEDIUM,
      COMPANY_STATUSES.CUSTOMER,
      74,
      userIds.rep1,
      105
    ],
    [
      "chennai-kalyani",
      "Coromandel Gold Craft",
      "Temple Jewellery",
      "Chennai",
      "Tamil Nadu",
      110,
      310000000,
      COMPANY_SIZES.LARGE,
      COMPANY_STATUSES.CUSTOMER,
      81,
      userIds.rep2,
      95
    ],
    [
      "kolkata-artisan",
      "Hooghly Artisan Guild",
      "Karigar Manufacturing",
      "Kolkata",
      "West Bengal",
      36,
      75000000,
      COMPANY_SIZES.SMALL,
      COMPANY_STATUSES.PROSPECT,
      54,
      userIds.rep1,
      82
    ],
    [
      "hyderabad-nizami",
      "Nizami Gem & Pearls",
      "Polki & Pearl Retail",
      "Hyderabad",
      "Telangana",
      62,
      185000000,
      COMPANY_SIZES.MEDIUM,
      COMPANY_STATUSES.PROSPECT,
      67,
      userIds.rep2,
      70
    ],
    [
      "bengaluru-lumina",
      "Lumina Fine Jewellery",
      "Contemporary Retail",
      "Bengaluru",
      "Karnataka",
      28,
      90000000,
      COMPANY_SIZES.SMALL,
      COMPANY_STATUSES.PROSPECT,
      45,
      userIds.rep1,
      58
    ],
    [
      "pune-suvarna",
      "Sahyadri Suvarna Kendra",
      "Retail Showroom Chain",
      "Pune",
      "Maharashtra",
      54,
      150000000,
      COMPANY_SIZES.MEDIUM,
      COMPANY_STATUSES.PROSPECT,
      32,
      userIds.rep2,
      42
    ],
    [
      "kochi-malabar",
      "Coastal Gold Collective",
      "Retail Showroom Chain",
      "Kochi",
      "Kerala",
      19,
      48000000,
      COMPANY_SIZES.SMALL,
      COMPANY_STATUSES.INACTIVE,
      15,
      userIds.rep1,
      28
    ],
    [
      "indore-shree",
      "Malwa Ornaments Co",
      "Gold Wholesale",
      "Indore",
      "Madhya Pradesh",
      42,
      110000000,
      COMPANY_SIZES.MEDIUM,
      COMPANY_STATUSES.PROSPECT,
      71,
      userIds.manager,
      20
    ],
    [
      "rajkot-foundry",
      "Saurashtra Casting Works",
      "Casting & Findings",
      "Rajkot",
      "Gujarat",
      75,
      165000000,
      COMPANY_SIZES.MEDIUM,
      COMPANY_STATUSES.PROSPECT,
      60,
      userIds.rep2,
      12
    ]
  ];

  const companyBySlug = {};
  const companies = companySpecs.map(
    ([
      slug,
      name,
      industry,
      city,
      state,
      employeeCount,
      annualRevenue,
      companySize,
      status,
      intentScore,
      assignedTo,
      ageDays
    ]) => {
      const _id = deterministicObjectId(`company:${slug}`);
      const doc = {
        _id,
        name,
        website: `https://${slug}.demo.invalid`,
        industry,
        location: { city, state, country: "India" },
        employeeCount,
        annualRevenue,
        companySize,
        status,
        intentScore,
        intentClassification: classifyIntent(intentScore),
        assignedTo,
        scoringGeneration: 1,
        scoringDirty: false,
        createdBy: userIds.manager,
        archivedAt: null,
        createdAt: daysBefore(anchor, ageDays),
        updatedAt: daysBefore(anchor, Math.max(1, ageDays - 5))
      };
      companyBySlug[slug] = doc;
      return doc;
    }
  );

  const contactSpecs = [
    ["jaipur-1", "jaipur-heritage", "Vikram", "Rathore", "Managing Director"],
    ["jaipur-2", "jaipur-heritage", "Neha", "Sharma", "Head of Operations"],
    ["surat-1", "surat-brilliants", "Harsh", "Mehta", "Export Director"],
    ["surat-2", "surat-brilliants", "Priya", "Shah", "ERP Project Lead"],
    ["mumbai-1", "mumbai-bullion", "Siddharth", "Joshi", "VP Finance"],
    ["mumbai-2", "mumbai-bullion", "Aditi", "Kamat", "Vault Supervisor"],
    ["ahmedabad-1", "ahmedabad-ornaments", "Chirag", "Parikh", "Owner"],
    ["chennai-1", "chennai-kalyani", "Karthik", "Subramanian", "COO"],
    ["chennai-2", "chennai-kalyani", "Lakshmi", "Narayanan", "Retail Manager"],
    ["kolkata-1", "kolkata-artisan", "Anirban", "Banerjee", "Workshop Head"],
    ["hyderabad-1", "hyderabad-nizami", "Zoya", "Mirza", "Showroom Director"],
    ["bengaluru-1", "bengaluru-lumina", "Nikhil", "Rao", "Founder"],
    ["pune-1", "pune-suvarna", "Sneha", "Deshmukh", "Accounts Head"],
    ["kochi-1", "kochi-malabar", "Akhil", "Menon", "Store Lead"],
    ["indore-1", "indore-shree", "Dev", "Tiwari", "Partner"],
    ["rajkot-1", "rajkot-foundry", "Bhavin", "Vora", "Plant Manager"]
  ];

  const contactBySlug = {};
  const contacts = contactSpecs.map(([slug, compSlug, firstName, lastName, designation], idx) => {
    const _id = deterministicObjectId(`contact:${slug}`);
    const phoneSuffix = String(idx + 1).padStart(5, "0");
    const doc = {
      _id,
      firstName,
      lastName,
      email: `${slug}@demo.marketpulse.invalid`,
      phone: `+91-00000-${phoneSuffix}`,
      designation,
      companyId: companyBySlug[compSlug]._id,
      createdBy: userIds.manager,
      archivedAt: null,
      lastEnquiryScoredAt: null,
      lastEnquiryScoredEventId: null,
      enquiryClaimLockId: null,
      enquiryClaimLeaseExpiresAt: null,
      createdAt: daysBefore(anchor, 125 - idx * 6),
      updatedAt: daysBefore(anchor, Math.max(1, 120 - idx * 6))
    };
    contactBySlug[slug] = doc;
    return doc;
  });

  const leadSpecs = [
    [
      "lead-jaipur-erp",
      "jaipur-heritage",
      "jaipur-1",
      userIds.rep1,
      "Multi-Store RFID Rollout",
      LEAD_STATUSES.NEGOTIATION,
      1850000,
      120
    ],
    [
      "lead-surat-erp",
      "surat-brilliants",
      "surat-1",
      userIds.manager,
      "Diamond Packet Ledger Suite",
      LEAD_STATUSES.PROPOSAL,
      2600000,
      108
    ],
    [
      "lead-mumbai-bullion",
      "mumbai-bullion",
      "mumbai-1",
      userIds.rep2,
      "Bullion Hedging Module",
      LEAD_STATUSES.QUALIFIED,
      3100000,
      92
    ],
    [
      "lead-ahmedabad-won",
      "ahmedabad-ornaments",
      "ahmedabad-1",
      userIds.rep1,
      "Enterprise GST & POS Upgrade",
      LEAD_STATUSES.CONVERTED,
      1400000,
      132
    ],
    [
      "lead-chennai-won",
      "chennai-kalyani",
      "chennai-1",
      userIds.rep2,
      "Showroom Inventory Modernization",
      LEAD_STATUSES.CONVERTED,
      2200000,
      84
    ],
    [
      "lead-kolkata-contacted",
      "kolkata-artisan",
      "kolkata-1",
      userIds.rep1,
      "Karigar Wastage Ledger Pilot",
      LEAD_STATUSES.CONTACTED,
      650000,
      62
    ],
    [
      "lead-hyderabad-qual",
      "hyderabad-nizami",
      "hyderabad-1",
      userIds.rep2,
      "Polki Vault Audit Suite",
      LEAD_STATUSES.QUALIFIED,
      1250000,
      48
    ],
    [
      "lead-bengaluru-new",
      "bengaluru-lumina",
      "bengaluru-1",
      userIds.rep1,
      "Boutique POS Evaluation",
      LEAD_STATUSES.NEW,
      480000,
      30
    ],
    [
      "lead-pune-lost",
      "pune-suvarna",
      "pune-1",
      userIds.rep2,
      "Annual Renewal Assessment",
      LEAD_STATUSES.LOST,
      720000,
      74
    ],
    [
      "lead-indore-prop",
      "indore-shree",
      "indore-1",
      userIds.manager,
      "Wholesale Rate-Lock Deployment",
      LEAD_STATUSES.PROPOSAL,
      1550000,
      18
    ],
    [
      "lead-rajkot-new",
      "rajkot-foundry",
      "rajkot-1",
      userIds.rep2,
      "Casting Yield Tracking",
      LEAD_STATUSES.NEW,
      890000,
      9
    ],
    [
      "lead-jaipur-won",
      "jaipur-heritage",
      "jaipur-2",
      userIds.rep1,
      "Scheme Maturity Automation",
      LEAD_STATUSES.CONVERTED,
      950000,
      15
    ]
  ];

  const leadBySlug = {};
  const leads = leadSpecs.map(
    ([slug, compSlug, contSlug, assignedTo, title, status, estimatedValue, ageDays]) => {
      const _id = deterministicObjectId(`lead:${slug}`);
      const createdAt = daysBefore(anchor, ageDays);
      const isConverted = status === LEAD_STATUSES.CONVERTED;
      const statusHistory =
        status === LEAD_STATUSES.NEW
          ? []
          : [
              {
                fromStatus: LEAD_STATUSES.NEW,
                toStatus: status,
                changedBy: assignedTo,
                changedAt: daysBefore(anchor, Math.max(1, ageDays - 4)),
                note: "Fictional demo stage progression"
              }
            ];

      const doc = {
        _id,
        title,
        companyId: companyBySlug[compSlug]._id,
        contactId: contactBySlug[contSlug]._id,
        assignedTo,
        status,
        estimatedValue,
        currency: "INR",
        nextFollowUpAt:
          status === LEAD_STATUSES.CONVERTED || status === LEAD_STATUSES.LOST
            ? null
            : daysBefore(anchor, -5),
        notes: [
          {
            _id: deterministicObjectId(`lead-note:${slug}`),
            text: `Demo discovery summary for ${companyBySlug[compSlug].name}.`,
            createdBy: assignedTo,
            createdAt: daysBefore(anchor, Math.max(1, ageDays - 2))
          }
        ],
        statusHistory,
        convertedAt: isConverted ? daysBefore(anchor, Math.max(1, ageDays - 6)) : null,
        createdBy: userIds.manager,
        archivedAt: null,
        createdAt,
        updatedAt: daysBefore(anchor, Math.max(1, ageDays - 2))
      };
      leadBySlug[slug] = doc;
      return doc;
    }
  );

  const campaignIds = {
    festiveRfid: deterministicObjectId("campaign:festive-rfid"),
    diamondExport: deterministicObjectId("campaign:diamond-export"),
    southernShowrooms: deterministicObjectId("campaign:southern-showrooms"),
    q1BullionDraft: deterministicObjectId("campaign:q1-bullion-draft")
  };

  const campaigns = [
    {
      _id: campaignIds.festiveRfid,
      name: "Festive RFID Audit Drive",
      description:
        "Targeted outreach for high-volume jewellery retailers adopting rapid RFID stock audits.",
      targetIndustry: "Bridal Gold Retail",
      targetLocation: { city: "", state: "Rajasthan", country: "India" },
      minimumIntentScore: 50,
      targetCompanySize: [COMPANY_SIZES.MEDIUM, COMPANY_SIZES.LARGE],
      startDate: daysBefore(anchor, 90),
      endDate: daysBefore(anchor, -30),
      status: CAMPAIGN_STATUSES.ACTIVE,
      targetCompanyCount: 5,
      createdBy: userIds.marketing,
      archivedAt: null,
      createdAt: daysBefore(anchor, 95),
      updatedAt: daysBefore(anchor, 5)
    },
    {
      _id: campaignIds.diamondExport,
      name: "Diamond Export Ledger Modernization",
      description:
        "Campaign focused on diamond manufacturers managing assortment packets and melting loss.",
      targetIndustry: "Diamond Manufacturing",
      targetLocation: { city: "Surat", state: "Gujarat", country: "India" },
      minimumIntentScore: 60,
      targetCompanySize: [COMPANY_SIZES.LARGE],
      startDate: daysBefore(anchor, 120),
      endDate: daysBefore(anchor, 10),
      status: CAMPAIGN_STATUSES.COMPLETED,
      targetCompanyCount: 4,
      createdBy: userIds.marketing,
      archivedAt: null,
      createdAt: daysBefore(anchor, 125),
      updatedAt: daysBefore(anchor, 10)
    },
    {
      _id: campaignIds.southernShowrooms,
      name: "South India Showroom Digitization",
      description: "Showroom POS, saving scheme, and multi-branch GST outreach across South India.",
      targetIndustry: "Temple Jewellery",
      targetLocation: { city: "", state: "", country: "India" },
      minimumIntentScore: 40,
      targetCompanySize: [COMPANY_SIZES.SMALL, COMPANY_SIZES.MEDIUM, COMPANY_SIZES.LARGE],
      startDate: daysBefore(anchor, 60),
      endDate: daysBefore(anchor, -45),
      status: CAMPAIGN_STATUSES.ACTIVE,
      targetCompanyCount: 6,
      createdBy: userIds.marketing,
      archivedAt: null,
      createdAt: daysBefore(anchor, 65),
      updatedAt: daysBefore(anchor, 3)
    },
    {
      _id: campaignIds.q1BullionDraft,
      name: "Q1 Bullion Rate-Lock Launch",
      description: "Draft campaign preparing bullion hedging demos for wholesale desks.",
      targetIndustry: "Bullion Wholesale",
      targetLocation: { city: "Mumbai", state: "Maharashtra", country: "India" },
      minimumIntentScore: 65,
      targetCompanySize: [COMPANY_SIZES.LARGE],
      startDate: null,
      endDate: null,
      status: CAMPAIGN_STATUSES.DRAFT,
      targetCompanyCount: 3,
      createdBy: userIds.marketing,
      archivedAt: null,
      createdAt: daysBefore(anchor, 10),
      updatedAt: daysBefore(anchor, 2)
    }
  ];

  const assocSpecs = [
    ["festive-jaipur", campaignIds.festiveRfid, "jaipur-heritage", 85],
    ["festive-ahmedabad", campaignIds.festiveRfid, "ahmedabad-ornaments", 82],
    ["festive-hyderabad", campaignIds.festiveRfid, "hyderabad-nizami", 70],
    ["export-surat", campaignIds.diamondExport, "surat-brilliants", 115],
    ["export-mumbai", campaignIds.diamondExport, "mumbai-bullion", 110],
    ["export-rajkot", campaignIds.diamondExport, "rajkot-foundry", 100],
    ["south-chennai", campaignIds.southernShowrooms, "chennai-kalyani", 58],
    ["south-bengaluru", campaignIds.southernShowrooms, "bengaluru-lumina", 50],
    ["south-kochi", campaignIds.southernShowrooms, "kochi-malabar", 45],
    ["draft-indore", campaignIds.q1BullionDraft, "indore-shree", 8]
  ];

  const campaignAccounts = assocSpecs.map(([slug, campaignId, compSlug, daysAgo]) => ({
    _id: deterministicObjectId(`camp-acc:${slug}`),
    campaignId,
    companyId: companyBySlug[compSlug]._id,
    targetedAt: daysBefore(anchor, daysAgo),
    addedBy: userIds.marketing,
    archivedAt: null,
    createdAt: daysBefore(anchor, daysAgo)
  }));

  const activities = [];
  const enquiries = [];

  const activitySpecs = [
    ["evt-jaipur-home", "jaipur-heritage", ACTIVITY_TYPES.HOMEPAGE_VISIT, "/", 5, 25],
    ["evt-jaipur-prod", "jaipur-heritage", ACTIVITY_TYPES.PRODUCT_PAGE_VISIT, "/product", 10, 24],
    ["evt-jaipur-price", "jaipur-heritage", ACTIVITY_TYPES.PRICING_PAGE_VISIT, "/pricing", 20, 22],
    ["evt-jaipur-broch", "jaipur-heritage", ACTIVITY_TYPES.BROCHURE_DOWNLOAD, "/product", 15, 20],
    ["evt-surat-price", "surat-brilliants", ACTIVITY_TYPES.PRICING_PAGE_VISIT, "/pricing", 20, 18],
    ["evt-surat-broch", "surat-brilliants", ACTIVITY_TYPES.BROCHURE_DOWNLOAD, "/pricing", 15, 16],
    ["evt-mumbai-prod", "mumbai-bullion", ACTIVITY_TYPES.PRODUCT_PAGE_VISIT, "/product", 10, 14],
    ["evt-chennai-price", "chennai-kalyani", ACTIVITY_TYPES.PRICING_PAGE_VISIT, "/pricing", 20, 11],
    ["evt-indore-repeat", "indore-shree", ACTIVITY_TYPES.REPEATED_VISIT, "/pricing", 10, 7]
  ];

  for (const [eventId, compSlug, eventType, page, pointsAwarded, daysAgo] of activitySpecs) {
    const occurredAt = daysBefore(anchor, daysAgo);
    activities.push({
      _id: deterministicObjectId(`activity:${eventId}`),
      eventId: `demo_${eventId}`,
      companyId: companyBySlug[compSlug]._id,
      enquiryId: null,
      visitorId: `vis_demo_${compSlug}`,
      sessionId: `ses_demo_${compSlug}_${daysAgo}`,
      eventType,
      page,
      metadata: { demoSeedVersion: DEMO_SEED_VERSION },
      pointsAwarded,
      processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORED,
      processingError: "",
      occurredAt,
      processedAt: occurredAt,
      scoredAt: occurredAt,
      cooldownClaimState: "not_applicable",
      scoringGenerationPending: false,
      createdAt: occurredAt
    });
  }

  const enquirySpecs = [
    [
      "enq-jaipur-1",
      "jaipur-heritage",
      "jaipur-1",
      "lead-jaipur-erp",
      "Requesting multi-store RFID walkthrough.",
      19
    ],
    [
      "enq-surat-1",
      "surat-brilliants",
      "surat-1",
      "lead-surat-erp",
      "Need diamond packet ledger demo.",
      15
    ],
    [
      "enq-chennai-1",
      "chennai-kalyani",
      "chennai-1",
      "lead-chennai-won",
      "Evaluating showroom POS migration.",
      10
    ]
  ];

  for (const [eventId, compSlug, contSlug, leadSlug, message, daysAgo] of enquirySpecs) {
    const company = companyBySlug[compSlug];
    const contact = contactBySlug[contSlug];
    const lead = leadBySlug[leadSlug];
    const submittedAt = daysBefore(anchor, daysAgo);
    const enqId = deterministicObjectId(`enquiry:${eventId}`);
    const actId = deterministicObjectId(`activity:${eventId}`);

    enquiries.push({
      _id: enqId,
      eventId: `demo_${eventId}`,
      visitorId: `vis_demo_${compSlug}`,
      sessionId: `ses_demo_${compSlug}_enq`,
      firstName: contact.firstName,
      lastName: contact.lastName,
      email: contact.email,
      phone: contact.phone,
      designation: contact.designation,
      companyName: company.name,
      companyWebsite: company.website,
      message,
      matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
      matchReason: "demo_seed_matched",
      processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
      companyId: company._id,
      contactId: contact._id,
      leadId: lead._id,
      activityId: actId,
      submittedAt,
      createdAt: submittedAt,
      updatedAt: submittedAt
    });

    activities.push({
      _id: actId,
      eventId: `demo_${eventId}_act`,
      companyId: company._id,
      enquiryId: enqId,
      visitorId: `vis_demo_${compSlug}`,
      sessionId: `ses_demo_${compSlug}_enq`,
      eventType: ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION,
      page: "/contact",
      metadata: { demoSeedVersion: DEMO_SEED_VERSION },
      pointsAwarded: 30,
      processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORED,
      processingError: "",
      occurredAt: submittedAt,
      processedAt: submittedAt,
      scoredAt: submittedAt,
      cooldownClaimState: "not_applicable",
      scoringGenerationPending: false,
      createdAt: submittedAt
    });
  }

  return {
    version: DEMO_SEED_VERSION,
    users,
    companies,
    contacts,
    leads,
    campaigns,
    campaignAccounts,
    activities,
    enquiries
  };
}

/**
 * Validate every generated seed document against its intended Mongoose schema
 * without opening a database connection or mutating production models.
 */
export function validateDemoDatasetSchemas(dataset) {
  const schemaPairs = [
    ["DemoUser", dataset.users, User.schema],
    ["Company", dataset.companies, Company.schema],
    ["Contact", dataset.contacts, Contact.schema],
    ["Lead", dataset.leads, Lead.schema],
    ["Campaign", dataset.campaigns, Campaign.schema],
    ["CampaignAccount", dataset.campaignAccounts, CampaignAccount.schema],
    ["Activity", dataset.activities, Activity.schema],
    ["Enquiry", dataset.enquiries, Enquiry.schema]
  ];

  for (const [label, docs, schema] of schemaPairs) {
    for (const doc of docs) {
      const tempDoc = new mongoose.Document(doc, schema);
      const validationError = tempDoc.validateSync();
      if (validationError) {
        const details = Object.values(validationError.errors || {})
          .map((err) => `${err.path}: ${err.message}`)
          .join("; ");
        throw new Error(`Demo seed schema validation failed for ${label}: ${details}`);
      }
    }
  }
}

/**
 * Validate referential integrity and safety invariants of a generated demo dataset
 * before performing any database writes.
 */
export function validateDemoDatasetIntegrity(dataset) {
  const userIds = new Set(dataset.users.map((u) => String(u._id)));
  const companyIds = new Set(dataset.companies.map((c) => String(c._id)));
  const contactById = new Map(dataset.contacts.map((c) => [String(c._id), c]));
  const campaignIds = new Set(dataset.campaigns.map((c) => String(c._id)));
  const leadById = new Map(dataset.leads.map((l) => [String(l._id), l]));
  const activityById = new Map(dataset.activities.map((a) => [String(a._id), a]));
  const enquiryById = new Map(dataset.enquiries.map((e) => [String(e._id), e]));

  for (const user of dataset.users) {
    if (user.role === ROLES.ADMIN) {
      throw new Error(`Demo dataset safety violation: Admin user seeded (${user.email})`);
    }
    if (!String(user.email).endsWith(".invalid")) {
      throw new Error(`Demo dataset safety violation: non-.invalid email (${user.email})`);
    }
    if (user.passwordHash !== DEMO_PASSWORD_SENTINEL) {
      throw new Error(
        "Demo dataset safety violation: demo user must use unusable password sentinel"
      );
    }
    if (user.managerId && !userIds.has(String(user.managerId))) {
      throw new Error(`Invalid managerId reference on demo user ${user.email}`);
    }
    if (user.invitedBy && !userIds.has(String(user.invitedBy))) {
      throw new Error(`Invalid invitedBy reference on demo user ${user.email}`);
    }
  }

  for (const company of dataset.companies) {
    if (!COMPANY_STATUS_VALUES.includes(company.status)) {
      throw new Error(
        `Demo dataset safety violation: invalid company status (${String(company.status)}) on ${company.name}`
      );
    }
    if (!userIds.has(String(company.assignedTo)) || !userIds.has(String(company.createdBy))) {
      throw new Error(`Invalid user reference on company ${company.name}`);
    }
  }

  for (const contact of dataset.contacts) {
    if (!companyIds.has(String(contact.companyId))) {
      throw new Error(`Invalid companyId on contact ${contact.email}`);
    }
    if (!userIds.has(String(contact.createdBy))) {
      throw new Error(`Invalid createdBy reference on contact ${contact.email}`);
    }
    if (!String(contact.email).endsWith(".invalid")) {
      throw new Error(
        `Demo dataset safety violation: non-.invalid contact email (${contact.email})`
      );
    }
  }

  for (const lead of dataset.leads) {
    if (!companyIds.has(String(lead.companyId))) {
      throw new Error(`Invalid companyId on lead ${lead.title}`);
    }
    if (!userIds.has(String(lead.assignedTo)) || !userIds.has(String(lead.createdBy))) {
      throw new Error(`Invalid user reference on lead ${lead.title}`);
    }
    if (lead.contactId) {
      const contact = contactById.get(String(lead.contactId));
      if (!contact || String(contact.companyId) !== String(lead.companyId)) {
        throw new Error(`Lead ${lead.title} references missing or cross-company contact`);
      }
    }
    for (const note of lead.notes || []) {
      if (!userIds.has(String(note.createdBy))) {
        throw new Error(`Invalid note createdBy reference on lead ${lead.title}`);
      }
    }
    for (const entry of lead.statusHistory || []) {
      if (!userIds.has(String(entry.changedBy))) {
        throw new Error(`Invalid statusHistory changedBy reference on lead ${lead.title}`);
      }
    }
  }

  for (const campaign of dataset.campaigns) {
    if (!userIds.has(String(campaign.createdBy))) {
      throw new Error(`Invalid createdBy reference on campaign ${campaign.name}`);
    }
  }

  const activePairs = new Set();
  for (const assoc of dataset.campaignAccounts) {
    if (!campaignIds.has(String(assoc.campaignId)) || !companyIds.has(String(assoc.companyId))) {
      throw new Error("Invalid campaignAccount reference");
    }
    if (!userIds.has(String(assoc.addedBy))) {
      throw new Error("Invalid addedBy reference on campaignAccount");
    }
    const pairKey = `${assoc.campaignId}:${assoc.companyId}`;
    if (activePairs.has(pairKey)) {
      throw new Error(`Duplicate campaignAccount pair detected: ${pairKey}`);
    }
    activePairs.add(pairKey);
  }

  const seenEventIds = new Set();
  for (const activity of dataset.activities) {
    if (!companyIds.has(String(activity.companyId))) {
      throw new Error(`Invalid companyId on activity ${activity.eventId}`);
    }
    if (activity.enquiryId) {
      const enquiry = enquiryById.get(String(activity.enquiryId));
      if (!enquiry || String(enquiry.companyId) !== String(activity.companyId)) {
        throw new Error(`Invalid or cross-company enquiryId on activity ${activity.eventId}`);
      }
    }
    if (seenEventIds.has(activity.eventId)) {
      throw new Error(`Duplicate activity eventId detected: ${activity.eventId}`);
    }
    seenEventIds.add(activity.eventId);
  }

  const seenEnquiryEvents = new Set();
  for (const enquiry of dataset.enquiries) {
    const contact = contactById.get(String(enquiry.contactId));
    const lead = leadById.get(String(enquiry.leadId));
    const activity = activityById.get(String(enquiry.activityId));

    if (!companyIds.has(String(enquiry.companyId)) || !contact || !lead || !activity) {
      throw new Error(`Invalid reference on enquiry ${enquiry.eventId}`);
    }
    if (String(contact.companyId) !== String(enquiry.companyId)) {
      throw new Error(`Enquiry ${enquiry.eventId} references cross-company contact`);
    }
    if (String(lead.companyId) !== String(enquiry.companyId)) {
      throw new Error(`Enquiry ${enquiry.eventId} references cross-company lead`);
    }
    if (String(activity.companyId) !== String(enquiry.companyId)) {
      throw new Error(`Enquiry ${enquiry.eventId} references cross-company activity`);
    }
    if (seenEnquiryEvents.has(enquiry.eventId)) {
      throw new Error(`Duplicate enquiry eventId detected: ${enquiry.eventId}`);
    }
    seenEnquiryEvents.add(enquiry.eventId);
  }

  validateDemoDatasetSchemas(dataset);

  return {
    version: dataset.version,
    users: dataset.users.length,
    companies: dataset.companies.length,
    contacts: dataset.contacts.length,
    leads: dataset.leads.length,
    campaigns: dataset.campaigns.length,
    campaignAccounts: dataset.campaignAccounts.length,
    activities: dataset.activities.length,
    enquiries: dataset.enquiries.length
  };
}

async function upsertById(Model, docs) {
  let upserted = 0;
  for (const doc of docs) {
    const result = await Model.collection.updateOne(
      { _id: doc._id },
      { $setOnInsert: doc },
      { upsert: true }
    );
    if (result.upsertedCount > 0) {
      upserted += 1;
    }
  }
  return upserted;
}

function shallowEqualObjects(a, b) {
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) => Object.prototype.hasOwnProperty.call(b, key) && a[key] === b[key]);
}

/**
 * Verify critical unique, TTL, and partial-unique indexes AND their security
 * properties exist on the isolated demo collections (fail-closed).
 */
export async function verifyDemoIndexes(models) {
  const checks = [
    {
      name: "DemoSession",
      model: models.DemoSession,
      expected: [
        { name: "sessionId_1", key: { sessionId: 1 }, unique: true },
        { name: "sessionTokenHash_1", key: { sessionTokenHash: 1 }, unique: true },
        { name: "expiresAt_1", key: { expiresAt: 1 }, expireAfterSeconds: 0 }
      ]
    },
    {
      name: "DemoHandoffTicket",
      model: models.DemoHandoffTicket,
      expected: [
        { name: "ticketHash_1", key: { ticketHash: 1 }, unique: true },
        { name: "expiresAt_1", key: { expiresAt: 1 }, expireAfterSeconds: 0 }
      ]
    },
    {
      name: "Activity",
      model: models.Activity,
      expected: [{ name: "eventId_1", key: { eventId: 1 }, unique: true }]
    },
    {
      name: "Enquiry",
      model: models.Enquiry,
      expected: [{ name: "eventId_1", key: { eventId: 1 }, unique: true }]
    },
    {
      name: "CampaignAccount",
      model: models.CampaignAccount,
      expected: [
        {
          name: "campaignId_1_companyId_1",
          key: { campaignId: 1, companyId: 1 },
          unique: true,
          partialFilterExpression: { archivedAt: null }
        }
      ]
    }
  ];

  const report = {};
  for (const check of checks) {
    const indexes = await check.model.collection.indexes();
    const byName = new Map(indexes.map((idx) => [idx.name, idx]));

    for (const req of check.expected) {
      const actual = byName.get(req.name);
      if (!actual) {
        throw new Error(`Missing required demo index "${req.name}" on ${check.name}`);
      }
      if (req.key && !shallowEqualObjects(actual.key, req.key)) {
        throw new Error(`Demo index "${req.name}" on ${check.name} has unexpected key definition`);
      }
      if (req.unique === true && actual.unique !== true) {
        throw new Error(`Demo index "${req.name}" on ${check.name} must have unique: true`);
      }
      if (
        typeof req.expireAfterSeconds === "number" &&
        actual.expireAfterSeconds !== req.expireAfterSeconds
      ) {
        throw new Error(
          `Demo index "${req.name}" on ${check.name} must have expireAfterSeconds: ${req.expireAfterSeconds}`
        );
      }
      if (
        req.partialFilterExpression &&
        !shallowEqualObjects(actual.partialFilterExpression, req.partialFilterExpression)
      ) {
        throw new Error(
          `Demo index "${req.name}" on ${check.name} has unexpected partialFilterExpression`
        );
      }
    }

    report[check.name] = indexes.map((idx) => idx.name);
  }
  return report;
}

/**
 * Idempotently seed the isolated `marketpulse_demo` database.
 * NEVER reads or falls back to `MONGODB_URI`.
 * Refuses production/system/test database targets unconditionally.
 */
export async function seedDemoDatabase({
  uri = process.env.MONGODB_DEMO_URI || "",
  productionUri = process.env.MONGODB_URI || "",
  allowTestDemoDb = false,
  dryRun = false,
  reset = false,
  anchorDate = new Date(DEMO_SEED_ANCHOR_ISO)
} = {}) {
  if (!uri || typeof uri !== "string" || !uri.trim()) {
    throw new Error(
      "MONGODB_DEMO_URI must be explicitly provided; refusing to fall back to MONGODB_URI"
    );
  }

  const uriInfo = assertSafeDemoMongoUri(uri, { productionUri, allowTestDemoDb });
  const dataset = buildDemoDataset({ anchorDate });
  const counts = validateDemoDatasetIntegrity(dataset);

  if (dryRun) {
    logger.info(
      { version: DEMO_SEED_VERSION, dryRun: true, reset, targetDb: uriInfo.dbName, counts },
      "Demo seed dry-run validated dataset and target guard without connecting"
    );
    return { dryRun: true, reset, version: DEMO_SEED_VERSION, dbName: uriInfo.dbName, counts };
  }

  const conn = mongoose.createConnection(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    await conn.asPromise();
    assertSafeDemoConnectionDbName(conn, { allowTestDemoDb });

    const models = createDemoModelRegistry(conn, { allowTestDemoDb });

    if (reset) {
      const collections = [
        models.DemoHandoffTicket,
        models.DemoSession,
        models.Enquiry,
        models.Activity,
        models.CampaignAccount,
        models.Campaign,
        models.Lead,
        models.Contact,
        models.Company,
        models.DemoUser
      ];
      for (const Model of collections) {
        await Model.collection.deleteMany({});
      }
      logger.info({ dbName: conn.name }, "Cleared existing collections in demo database (--reset)");
    }

    await Promise.all(Object.values(models).map((Model) => Model.init()));
    const indexReport = await verifyDemoIndexes(models);

    const inserted = {
      users: await upsertById(models.DemoUser, dataset.users),
      companies: await upsertById(models.Company, dataset.companies),
      contacts: await upsertById(models.Contact, dataset.contacts),
      leads: await upsertById(models.Lead, dataset.leads),
      campaigns: await upsertById(models.Campaign, dataset.campaigns),
      campaignAccounts: await upsertById(models.CampaignAccount, dataset.campaignAccounts),
      activities: await upsertById(models.Activity, dataset.activities),
      enquiries: await upsertById(models.Enquiry, dataset.enquiries)
    };

    logger.info(
      { version: DEMO_SEED_VERSION, dbName: conn.name, reset, counts, inserted },
      "Demo database seed completed"
    );

    return {
      dryRun: false,
      reset,
      version: DEMO_SEED_VERSION,
      dbName: conn.name,
      counts,
      inserted,
      indexesVerified: Object.keys(indexReport)
    };
  } finally {
    await conn.close().catch(() => {});
  }
}

/**
 * Determine whether this module is being executed directly from the CLI,
 * handling both relative and absolute paths safely.
 */
export function isDirectScriptExecution(importMetaUrl = import.meta.url, argv1 = process.argv[1]) {
  if (!argv1 || typeof argv1 !== "string") {
    return false;
  }
  return importMetaUrl === pathToFileURL(path.resolve(argv1)).href;
}

if (isDirectScriptExecution()) {
  const dryRun = process.argv.includes("--dry-run");
  const reset = process.argv.includes("--reset");

  seedDemoDatabase({ dryRun, reset })
    .then((result) => {
      // eslint-disable-next-line no-console
      console.log(JSON.stringify(result, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      logger.error({ err: err.message }, "Demo database seed failed");
      // eslint-disable-next-line no-console
      console.error(err.message);
      process.exit(1);
    });
}
