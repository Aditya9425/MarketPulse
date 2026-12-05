import mongoose from "mongoose";
import { describe, expect, it } from "vitest";
import { ROLES } from "../../src/constants/roles.js";
import {
  assertAuthorized,
  canAccessCompany,
  canAccessContact,
  canAccessLead,
  canAccessTask,
  canArchiveCompany,
  canArchiveRecord,
  canAssignLead,
  canCreateCompany,
  canModifyCompany
} from "../../src/services/authorization/ownership.service.js";

const id = () => new mongoose.Types.ObjectId();

describe("P2-02 RBAC-02 Ownership & IDOR Prevention", () => {
  const admin = { _id: id(), role: ROLES.ADMIN, isActive: true };
  const managerA = { _id: id(), role: ROLES.SALES_MANAGER, isActive: true };
  const managerB = { _id: id(), role: ROLES.SALES_MANAGER, isActive: true };
  const repA1 = {
    _id: id(),
    role: ROLES.SALES_REPRESENTATIVE,
    managerId: managerA._id,
    isActive: true
  };
  const repA2 = {
    _id: id(),
    role: ROLES.SALES_REPRESENTATIVE,
    managerId: managerA._id,
    isActive: true
  };
  const repB1 = {
    _id: id(),
    role: ROLES.SALES_REPRESENTATIVE,
    managerId: managerB._id,
    isActive: true
  };
  const marketing = { _id: id(), role: ROLES.MARKETING_MANAGER, isActive: true };

  const teamAIds = [String(managerA._id), String(repA1._id), String(repA2._id)];

  const companyRepA1 = { _id: id(), assignedTo: repA1._id };
  const companyRepB1 = { _id: id(), assignedTo: repB1._id };
  const leadRepA1 = { _id: id(), companyId: companyRepA1._id, assignedTo: repA1._id };
  const leadRepB1 = { _id: id(), companyId: companyRepB1._id, assignedTo: repB1._id };
  const taskRepA1 = { _id: id(), assignedTo: repA1._id, createdBy: managerA._id };
  const taskRepB1 = { _id: id(), assignedTo: repB1._id, createdBy: managerB._id };

  it("prevents Sales Representative from accessing another representative's company, contact, lead, or task", () => {
    expect(canAccessCompany(repA1, companyRepA1)).toBe(true);
    expect(canAccessCompany(repA1, companyRepB1)).toBe(false);
    expect(canAccessCompany(repA1, { _id: id(), assignedTo: repA2._id })).toBe(false);

    expect(canAccessLead(repA1, leadRepA1)).toBe(true);
    expect(canAccessLead(repA1, leadRepB1)).toBe(false);

    expect(canAccessContact(repA1, { companyId: companyRepA1._id }, companyRepA1)).toBe(true);
    expect(canAccessContact(repA1, { companyId: companyRepB1._id }, companyRepB1)).toBe(false);

    expect(canAccessTask(repA1, taskRepA1)).toBe(true);
    expect(canAccessTask(repA1, taskRepB1)).toBe(false);
  });

  it("allows Sales Representative to edit assigned companies but blocks creation, cross-rep editing, lead reassignment, and archival", () => {
    expect(canCreateCompany(repA1)).toBe(false);
    expect(canModifyCompany(repA1, companyRepA1)).toBe(true);
    expect(canModifyCompany(repA1, companyRepB1)).toBe(false);
    expect(canAssignLead(repA1, leadRepA1, repA2)).toBe(false);
    expect(canArchiveCompany(repA1, companyRepA1)).toBe(false);
    expect(canArchiveRecord(repA1)).toBe(false);
  });

  it("restricts Sales Manager to their own team scope and blocks cross-team access", () => {
    expect(canAccessCompany(managerA, companyRepA1, { teamIds: teamAIds })).toBe(true);
    expect(canAccessCompany(managerA, companyRepB1, { teamIds: teamAIds })).toBe(false);

    expect(canCreateCompany(managerA, { assignedTo: repA1._id, teamIds: teamAIds })).toBe(true);
    expect(canCreateCompany(managerA, { assignedTo: repB1._id, teamIds: teamAIds })).toBe(false);

    expect(canModifyCompany(managerA, companyRepA1, { teamIds: teamAIds })).toBe(true);
    expect(canModifyCompany(managerA, companyRepB1, { teamIds: teamAIds })).toBe(false);

    expect(canArchiveCompany(managerA, companyRepA1, { teamIds: teamAIds })).toBe(true);
    expect(canArchiveCompany(managerA, companyRepB1, { teamIds: teamAIds })).toBe(false);

    expect(canAccessLead(managerA, leadRepA1, { teamIds: teamAIds })).toBe(true);
    expect(canAccessLead(managerA, leadRepB1, { teamIds: teamAIds })).toBe(false);

    expect(canAssignLead(managerA, leadRepA1, repA2, { teamIds: teamAIds })).toBe(true);
    expect(canAssignLead(managerA, leadRepA1, repB1, { teamIds: teamAIds })).toBe(false);
    expect(canAssignLead(managerA, leadRepB1, repA1, { teamIds: teamAIds })).toBe(false);
    expect(canArchiveRecord(managerA)).toBe(false);
  });

  it("restricts Marketing Manager to campaign-scoped companies/contacts and blocks sales leads/tasks", () => {
    const campaignCompanyIds = [String(companyRepA1._id)];
    expect(canAccessCompany(marketing, companyRepA1, { campaignCompanyIds })).toBe(true);
    expect(canAccessCompany(marketing, companyRepB1, { campaignCompanyIds })).toBe(false);

    expect(
      canAccessContact(marketing, { companyId: companyRepA1._id }, companyRepA1, {
        campaignCompanyIds
      })
    ).toBe(true);
    expect(
      canAccessContact(marketing, { companyId: companyRepB1._id }, companyRepB1, {
        campaignCompanyIds
      })
    ).toBe(false);

    expect(canAccessLead(marketing, leadRepA1)).toBe(false);
    expect(canCreateCompany(marketing)).toBe(false);
    expect(canModifyCompany(marketing, companyRepA1)).toBe(false);
    expect(canArchiveCompany(marketing, companyRepA1)).toBe(false);
    expect(canAccessTask(marketing, taskRepA1)).toBe(false);
    expect(canArchiveRecord(marketing)).toBe(false);
  });

  it("grants Admin full access and exclusive archive permission, and rejects unauthorized bulk/export items", () => {
    expect(canAccessCompany(admin, companyRepB1)).toBe(true);
    expect(canCreateCompany(admin)).toBe(true);
    expect(canArchiveCompany(admin, companyRepB1)).toBe(true);
    expect(canArchiveRecord(admin)).toBe(true);

    // Simulating bulk/export record filtering: repA1 cannot export repB1's lead
    const exportCandidates = [leadRepA1, leadRepB1];
    const authorizedExport = exportCandidates.filter((lead) => canAccessLead(repA1, lead));
    expect(authorizedExport).toEqual([leadRepA1]);

    expect(() => assertAuthorized(false)).toThrowError(/forbidden/i);
  });
});
