import { useMemo } from "react";
import { ROLES, hasCapability } from "../utils/roles.js";
import { useAuth } from "./useAuth.js";

export function usePermissions() {
  const { user } = useAuth();
  const role = user?.role ?? null;

  return useMemo(
    () => ({
      role,
      can: (capability) => hasCapability(role, capability),
      hasRole: (...roles) => Boolean(role && roles.includes(role)),
      isAdmin: role === ROLES.ADMIN,
      isSalesManager: role === ROLES.SALES_MANAGER,
      isSalesRep: role === ROLES.SALES_REPRESENTATIVE,
      isMarketingManager: role === ROLES.MARKETING_MANAGER
    }),
    [role]
  );
}
