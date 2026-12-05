import mongoose from "mongoose";
import { describe, expect, it } from "vitest";
import {
  canTransitionLeadStatus,
  getAllowedNextLeadStatuses,
  LEAD_STATUS_VALUES,
  LEAD_STATUSES
} from "../../src/constants/lead.js";
import { ROLES } from "../../src/constants/roles.js";
import Contact from "../../src/modules/contacts/contact.model.js";
import {
  createContactSchema,
  listContactsQuerySchema,
  updateContactSchema
} from "../../src/modules/contacts/contact.validation.js";
import Lead from "../../src/modules/leads/lead.model.js";
import {
  addLeadNoteSchema,
  assignLeadSchema,
  createLeadSchema,
  listLeadsQuerySchema,
  transitionLeadStatusSchema,
  updateLeadSchema
} from "../../src/modules/leads/lead.validation.js";
import {
  canCreateLead,
  canManageContact,
  canModifyLead
} from "../../src/services/authorization/ownership.service.js";

const id = () => new mongoose.Types.ObjectId();

describe("P4-02 Contact & Lead Constants, Schemas, Validation & RBAC", () => {
  const validCompanyId = id().toString();
  const validContactId = id().toString();
  const validUserId = id().toString();

  describe("LEAD-01 Statuses & Transition Policy", () => {
    it("defines exactly the seven PRD Title Case statuses", () => {
      expect(LEAD_STATUS_VALUES).toEqual([
        "New",
        "Contacted",
        "Qualified",
        "Proposal",
        "Negotiation",
        "Converted",
        "Lost"
      ]);
    });

    it("permits all valid forward and reopen transitions", () => {
      expect(canTransitionLeadStatus(LEAD_STATUSES.NEW, LEAD_STATUSES.CONTACTED)).toBe(true);
      expect(canTransitionLeadStatus(LEAD_STATUSES.NEW, LEAD_STATUSES.LOST)).toBe(true);
      expect(canTransitionLeadStatus(LEAD_STATUSES.CONTACTED, LEAD_STATUSES.QUALIFIED)).toBe(true);
      expect(canTransitionLeadStatus(LEAD_STATUSES.CONTACTED, LEAD_STATUSES.LOST)).toBe(true);
      expect(canTransitionLeadStatus(LEAD_STATUSES.QUALIFIED, LEAD_STATUSES.PROPOSAL)).toBe(true);
      expect(canTransitionLeadStatus(LEAD_STATUSES.QUALIFIED, LEAD_STATUSES.LOST)).toBe(true);
      expect(canTransitionLeadStatus(LEAD_STATUSES.PROPOSAL, LEAD_STATUSES.NEGOTIATION)).toBe(true);
      expect(canTransitionLeadStatus(LEAD_STATUSES.PROPOSAL, LEAD_STATUSES.LOST)).toBe(true);
      expect(canTransitionLeadStatus(LEAD_STATUSES.NEGOTIATION, LEAD_STATUSES.CONVERTED)).toBe(
        true
      );
      expect(canTransitionLeadStatus(LEAD_STATUSES.NEGOTIATION, LEAD_STATUSES.LOST)).toBe(true);
      expect(canTransitionLeadStatus(LEAD_STATUSES.LOST, LEAD_STATUSES.CONTACTED)).toBe(true);
    });

    it("blocks skipping stages, same-status transitions, and any transition from Converted", () => {
      expect(canTransitionLeadStatus(LEAD_STATUSES.NEW, LEAD_STATUSES.QUALIFIED)).toBe(false);
      expect(canTransitionLeadStatus(LEAD_STATUSES.NEW, LEAD_STATUSES.CONVERTED)).toBe(false);
      expect(canTransitionLeadStatus(LEAD_STATUSES.NEW, LEAD_STATUSES.NEW)).toBe(false);
      expect(canTransitionLeadStatus(LEAD_STATUSES.LOST, LEAD_STATUSES.QUALIFIED)).toBe(false);
      expect(canTransitionLeadStatus(LEAD_STATUSES.LOST, LEAD_STATUSES.NEW)).toBe(false);
      expect(getAllowedNextLeadStatuses(LEAD_STATUSES.CONVERTED)).toEqual([]);
      for (const target of LEAD_STATUS_VALUES) {
        expect(canTransitionLeadStatus(LEAD_STATUSES.CONVERTED, target)).toBe(false);
      }
    });
  });

  describe("Contact Mongoose Model", () => {
    it("validates a valid contact with defaults", () => {
      const contact = new Contact({
        firstName: "Riya",
        lastName: "Sharma",
        email: "Riya.Sharma@Aurelia.example.com",
        phone: "+91-9876543210",
        designation: "Head of IT",
        companyId: validCompanyId,
        createdBy: validUserId
      });

      expect(contact.validateSync()).toBeUndefined();
      expect(contact.email).toBe("riya.sharma@aurelia.example.com");
      expect(contact.archivedAt).toBeNull();
    });

    it("requires firstName, lastName, email, companyId, and createdBy", () => {
      const empty = new Contact({});
      const errors = empty.validateSync()?.errors;
      expect(errors?.firstName).toBeDefined();
      expect(errors?.lastName).toBeDefined();
      expect(errors?.email).toBeDefined();
      expect(errors?.companyId).toBeDefined();
      expect(errors?.createdBy).toBeDefined();
    });
  });

  describe("Lead Mongoose Model", () => {
    it("validates a valid lead with defaults", () => {
      const lead = new Lead({
        title: "Aurelia ERP Rollout",
        companyId: validCompanyId,
        contactId: validContactId,
        assignedTo: validUserId,
        estimatedValue: 1500000,
        createdBy: validUserId
      });

      expect(lead.validateSync()).toBeUndefined();
      expect(lead.status).toBe(LEAD_STATUSES.NEW);
      expect(lead.currency).toBe("INR");
      expect(lead.nextFollowUpAt).toBeNull();
      expect(lead.convertedAt).toBeNull();
      expect(lead.archivedAt).toBeNull();
    });

    it("rejects negative estimatedValue and invalid status", () => {
      const lead = new Lead({
        title: "Invalid Lead",
        companyId: validCompanyId,
        assignedTo: validUserId,
        estimatedValue: -50,
        status: "Archived",
        createdBy: validUserId
      });

      const errors = lead.validateSync()?.errors;
      expect(errors?.estimatedValue).toBeDefined();
      expect(errors?.status).toBeDefined();
    });
  });

  describe("Zod Validation & Mass-Assignment Protection", () => {
    it("rejects server-owned fields in createContactSchema and updateContactSchema", () => {
      const badCreate = createContactSchema.safeParse({
        firstName: "Riya",
        lastName: "Sharma",
        email: "riya@example.com",
        companyId: validCompanyId,
        archivedAt: new Date().toISOString()
      });
      expect(badCreate.success).toBe(false);

      const emptyUpdate = updateContactSchema.safeParse({});
      expect(emptyUpdate.success).toBe(false);
    });

    it("rejects server-owned fields in createLeadSchema and updateLeadSchema", () => {
      const badCreate = createLeadSchema.safeParse({
        title: "Deal",
        companyId: validCompanyId,
        status: "Converted"
      });
      expect(badCreate.success).toBe(false);

      const badUpdate = updateLeadSchema.safeParse({
        status: "Qualified"
      });
      expect(badUpdate.success).toBe(false);

      const badReassign = updateLeadSchema.safeParse({
        assignedTo: validUserId
      });
      expect(badReassign.success).toBe(false);
    });

    it("validates transitionLeadStatusSchema, assignLeadSchema, addLeadNoteSchema, and list queries", () => {
      expect(
        transitionLeadStatusSchema.safeParse({ status: "Contacted", note: "Called prospect" })
          .success
      ).toBe(true);
      expect(transitionLeadStatusSchema.safeParse({ status: "contacted" }).success).toBe(false);
      expect(assignLeadSchema.safeParse({ assignedTo: validUserId }).success).toBe(true);
      expect(addLeadNoteSchema.safeParse({ text: "Follow up scheduled" }).success).toBe(true);
      expect(addLeadNoteSchema.safeParse({ text: "   " }).success).toBe(false);

      const contactsQuery = listContactsQuerySchema.safeParse({ page: "2", limit: "50" });
      expect(contactsQuery.success).toBe(true);

      const leadsQuery = listLeadsQuerySchema.safeParse({
        status: "Qualified",
        sortBy: "estimatedValue",
        sortOrder: "asc"
      });
      expect(leadsQuery.success).toBe(true);

      const badSort = listLeadsQuerySchema.safeParse({ sortBy: "passwordHash" });
      expect(badSort.success).toBe(false);
    });
  });

  describe("RBAC-02 Contact & Lead Ownership Helpers", () => {
    const admin = { _id: id(), role: ROLES.ADMIN };
    const managerA = { _id: id(), role: ROLES.SALES_MANAGER };
    const repA1 = { _id: id(), role: ROLES.SALES_REPRESENTATIVE };
    const repB1 = { _id: id(), role: ROLES.SALES_REPRESENTATIVE };
    const marketing = { _id: id(), role: ROLES.MARKETING_MANAGER };
    const teamAIds = [String(managerA._id), String(repA1._id)];

    const companyRepA1 = { _id: id(), assignedTo: repA1._id };
    const companyRepB1 = { _id: id(), assignedTo: repB1._id };

    it("enforces canManageContact across roles and company assignment boundaries", () => {
      expect(canManageContact(admin, companyRepB1)).toBe(true);
      expect(canManageContact(managerA, companyRepA1, { teamIds: teamAIds })).toBe(true);
      expect(canManageContact(managerA, companyRepB1, { teamIds: teamAIds })).toBe(false);
      expect(canManageContact(repA1, companyRepA1)).toBe(true);
      expect(canManageContact(repA1, companyRepB1)).toBe(false);
      expect(canManageContact(marketing, companyRepA1)).toBe(false);
    });

    it("enforces canCreateLead and canModifyLead across roles and team/assigned scopes", () => {
      expect(canCreateLead(admin, companyRepB1, { assignedTo: repB1._id })).toBe(true);
      expect(
        canCreateLead(managerA, companyRepA1, { assignedTo: repA1._id, teamIds: teamAIds })
      ).toBe(true);
      expect(
        canCreateLead(managerA, companyRepA1, { assignedTo: repB1._id, teamIds: teamAIds })
      ).toBe(false);
      expect(canCreateLead(repA1, companyRepA1, { assignedTo: repA1._id })).toBe(true);
      expect(canCreateLead(repA1, companyRepA1, { assignedTo: repB1._id })).toBe(false);
      expect(canCreateLead(repA1, companyRepB1, { assignedTo: repA1._id })).toBe(false);
      expect(canCreateLead(marketing, companyRepA1)).toBe(false);

      const leadRepA1 = { _id: id(), assignedTo: repA1._id };
      const leadRepB1 = { _id: id(), assignedTo: repB1._id };
      expect(canModifyLead(admin, leadRepB1)).toBe(true);
      expect(canModifyLead(managerA, leadRepA1, { teamIds: teamAIds })).toBe(true);
      expect(canModifyLead(managerA, leadRepB1, { teamIds: teamAIds })).toBe(false);
      expect(canModifyLead(repA1, leadRepA1)).toBe(true);
      expect(canModifyLead(repA1, leadRepB1)).toBe(false);
      expect(canModifyLead(marketing, leadRepA1)).toBe(false);
    });
  });
});
