import { connectDatabase, disconnectDatabase } from "../config/database.js";
import logger from "../config/logger.js";
import CampaignAccount from "../modules/campaigns/campaignAccount.model.js";

const TARGET_INDEX_NAME = "campaignId_1_companyId_1";

function isCompliantPartialUniqueIndex(indexDoc) {
  if (!indexDoc || indexDoc.unique !== true) {
    return false;
  }
  const pfe = indexDoc.partialFilterExpression;
  if (!pfe || typeof pfe !== "object") {
    return false;
  }
  const keys = Object.keys(pfe);
  return keys.length === 1 && keys[0] === "archivedAt" && pfe.archivedAt === null;
}

/**
 * Targeted, idempotent migration replacing the legacy unconditional `campaignId_1_companyId_1`
 * unique index on `campaignaccounts` with Option B's partial unique index (`archivedAt: null`).
 *
 * Does NOT drop `companyId_1` or `campaignId_1_targetedAt_-1` automatically and does NOT use
 * `syncIndexes()`. Preserves all CampaignAccount documents.
 */
export async function migrateCampaignAccountPartialIndex({
  dryRun = false,
  collection = CampaignAccount.collection
} = {}) {
  const preDocumentCount = await collection.countDocuments({});
  const preIndexes = await collection.indexes();

  const duplicateActivePairs = await collection
    .aggregate([
      { $match: { archivedAt: null } },
      {
        $group: {
          _id: { campaignId: "$campaignId", companyId: "$companyId" },
          count: { $sum: 1 }
        }
      },
      { $match: { count: { $gt: 1 } } }
    ])
    .toArray();

  if (duplicateActivePairs.length > 0) {
    throw new Error(
      `Migration aborted: found ${duplicateActivePairs.length} duplicate active (campaignId, companyId) pair(s)`
    );
  }

  const existingTargetIndex = preIndexes.find((idx) => idx.name === TARGET_INDEX_NAME) || null;
  const alreadyCompliant = isCompliantPartialUniqueIndex(existingTargetIndex);
  const observedLegacyIndexes = {
    companyId_1: preIndexes.some((idx) => idx.name === "companyId_1"),
    "campaignId_1_targetedAt_-1": preIndexes.some(
      (idx) => idx.name === "campaignId_1_targetedAt_-1"
    )
  };

  if (alreadyCompliant) {
    logger.info(
      { preDocumentCount, observedLegacyIndexes },
      "CampaignAccount partial unique index is already compliant; no changes needed"
    );
    return {
      dryRun,
      status: "already_compliant",
      preDocumentCount,
      postDocumentCount: preDocumentCount,
      duplicateActivePairCount: 0,
      droppedObsoleteIndex: false,
      createdPartialIndex: false,
      observedLegacyIndexes,
      preIndexes,
      postIndexes: preIndexes
    };
  }

  if (dryRun) {
    logger.info(
      {
        preDocumentCount,
        hasObsoleteTargetIndex: Boolean(existingTargetIndex),
        observedLegacyIndexes
      },
      "Dry-run: would replace obsolete campaignId_1_companyId_1 index with partial unique index"
    );
    return {
      dryRun: true,
      status: "dry_run_pending",
      preDocumentCount,
      postDocumentCount: preDocumentCount,
      duplicateActivePairCount: 0,
      droppedObsoleteIndex: false,
      createdPartialIndex: false,
      observedLegacyIndexes,
      preIndexes,
      postIndexes: preIndexes
    };
  }

  let droppedObsoleteIndex = false;
  if (existingTargetIndex) {
    await collection.dropIndex(TARGET_INDEX_NAME);
    droppedObsoleteIndex = true;
    logger.info({ indexName: TARGET_INDEX_NAME }, "Dropped obsolete unconditional unique index");
  }

  await collection.createIndex(
    { campaignId: 1, companyId: 1 },
    {
      name: TARGET_INDEX_NAME,
      unique: true,
      partialFilterExpression: { archivedAt: null },
      background: true
    }
  );
  logger.info(
    { indexName: TARGET_INDEX_NAME },
    "Created Option B partial unique index (archivedAt: null)"
  );

  const postDocumentCount = await collection.countDocuments({});
  if (postDocumentCount !== preDocumentCount) {
    throw new Error(
      `Post-migration verification failed: document count changed from ${preDocumentCount} to ${postDocumentCount}`
    );
  }

  const postIndexes = await collection.indexes();
  const verifiedIndex = postIndexes.find((idx) => idx.name === TARGET_INDEX_NAME) || null;
  if (!isCompliantPartialUniqueIndex(verifiedIndex)) {
    throw new Error(
      `Post-migration verification failed: ${TARGET_INDEX_NAME} does not have expected partial unique options`
    );
  }

  return {
    dryRun: false,
    status: "migrated",
    preDocumentCount,
    postDocumentCount,
    duplicateActivePairCount: 0,
    droppedObsoleteIndex,
    createdPartialIndex: true,
    observedLegacyIndexes,
    preIndexes,
    postIndexes
  };
}

const isDirectExecution =
  process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;

if (isDirectExecution) {
  const dryRun = process.argv.includes("--dry-run");
  connectDatabase()
    .then(() => migrateCampaignAccountPartialIndex({ dryRun }))
    .then(async (result) => {
      // eslint-disable-next-line no-console
      console.log(
        JSON.stringify(
          {
            dryRun: result.dryRun,
            status: result.status,
            preDocumentCount: result.preDocumentCount,
            postDocumentCount: result.postDocumentCount,
            duplicateActivePairCount: result.duplicateActivePairCount,
            droppedObsoleteIndex: result.droppedObsoleteIndex,
            createdPartialIndex: result.createdPartialIndex,
            observedLegacyIndexes: result.observedLegacyIndexes,
            postIndexNames: result.postIndexes.map((idx) => ({
              name: idx.name,
              unique: Boolean(idx.unique),
              partialFilterExpression: idx.partialFilterExpression || null
            }))
          },
          null,
          2
        )
      );
      await disconnectDatabase();
      process.exit(0);
    })
    .catch(async (error) => {
      logger.error({ err: error.message }, "CampaignAccount index migration failed");
      // eslint-disable-next-line no-console
      console.error(error.message);
      await disconnectDatabase().catch(() => {});
      process.exit(1);
    });
}
