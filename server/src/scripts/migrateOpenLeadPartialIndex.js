import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { LEAD_STATUSES } from "../constants/lead.js";
import Lead from "../modules/leads/lead.model.js";

const OPEN_LEAD_STATUSES = [
  LEAD_STATUSES.NEW,
  LEAD_STATUSES.CONTACTED,
  LEAD_STATUSES.QUALIFIED,
  LEAD_STATUSES.PROPOSAL,
  LEAD_STATUSES.NEGOTIATION
];

/**
 * Pre-flight check for duplicate active open Leads per (companyId, contactId).
 * Never auto-merges or deletes historical Leads; aborts if duplicates exist.
 */
export async function findDuplicateOpenLeads() {
  return Lead.aggregate([
    {
      $match: {
        archivedAt: null,
        contactId: { $type: "objectId" },
        status: { $in: OPEN_LEAD_STATUSES }
      }
    },
    {
      $group: {
        _id: { companyId: "$companyId", contactId: "$contactId" },
        count: { $sum: 1 },
        leadIds: { $push: "$_id" }
      }
    },
    { $match: { count: { $gt: 1 } } }
  ]);
}

async function run() {
  await connectDatabase();
  try {
    const duplicates = await findDuplicateOpenLeads();
    if (duplicates.length > 0) {
      // eslint-disable-next-line no-console
      console.error(
        JSON.stringify(
          {
            status: "ABORTED",
            reason: "Duplicate active open Leads detected; resolve manually before creating index.",
            duplicateGroups: duplicates.map((d) => ({
              companyId: String(d._id.companyId),
              contactId: String(d._id.contactId),
              count: d.count,
              leadIds: d.leadIds.map((id) => String(id))
            }))
          },
          null,
          2
        )
      );
      process.exitCode = 1;
      return;
    }

    await Lead.collection.createIndex(
      { companyId: 1, contactId: 1 },
      {
        unique: true,
        partialFilterExpression: {
          archivedAt: null,
          contactId: { $type: "objectId" },
          status: { $in: OPEN_LEAD_STATUSES }
        }
      }
    );

    // eslint-disable-next-line no-console
    console.info("Open-Lead partial unique index verified/created successfully.");
  } finally {
    await disconnectDatabase();
  }
}

if (
  import.meta.url === `file://${process.argv[1]}` &&
  mongoose.connection?.readyState !== undefined
) {
  run().catch((err) => {
    // eslint-disable-next-line no-console
    console.error("Migration failed:", err.message);
    process.exit(1);
  });
}
