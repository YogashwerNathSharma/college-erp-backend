import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import axios from "axios";

import { getFullUrl } from "../utils/url";

//////////////////////////////////////////////////////
// 🏫 TENANT CONTEXT
//////////////////////////////////////////////////////

interface Tenant {
  id: string;
  name: string;
  code: string;
  type?: string; // school | coaching | college | university
  // Only present right after login, for ADMIN of a non-school tenant (Phase T2).
  setupComplete?: boolean;
  logo?: string;
  logoUrl?: string;
  primaryColor?: string;
  address: any;
  contact: any;
  settings?: any;
  // Additive — sent by /api/tenant/profile since Phase T1 of the Multi-Tenant
  // Multi-SaaS plan. Optional so older cached `tenant` localStorage blobs
  // (saved before this field existed) don't break anything on load.
  terminology?: {
    class: string;
    section: string;
    subject: string;
    student: string;
    admission: string;
    academicYear: string;
    classTeacher: string;
    hasPromotion: boolean;
    hasDepartmentLevel: boolean;
  };
}

interface TenantContextType {
  tenant: Tenant | null;
  loading: boolean;
  setTenant: (tenant: Tenant) => void;
  refreshTenant: () => Promise<void>;
}

const TenantContext = createContext<TenantContextType | null>(null);

export function TenantProvider({ children }: { children: ReactNode }) {
  const [tenant, setTenantState] = useState<Tenant | null>(() => {
    const stored = localStorage.getItem("tenant");
    if (!stored) return null;
    try {
      return JSON.parse(stored);
    } catch {
      // Corrupted/partial localStorage value would otherwise crash the
      // whole app on boot (this runs in useState's initializer). Drop it.
      localStorage.removeItem("tenant");
      return null;
    }
  });
  const [loading, setLoading] = useState(false);

  const setTenant = (data: Tenant) => {
    localStorage.setItem("tenant", JSON.stringify(data));
    setTenantState(data);
  };

  const refreshTenant = async () => {
    setLoading(true);
    try {
      const res = await axios.get(getFullUrl("/api/tenant/profile"));
      const raw = res.data.data;
      // Normalize: backend sends logoUrl, some components use logo
      const data = {
        ...raw,
        logo: raw.logoUrl || raw.logo || "",
        logoUrl: raw.logoUrl || raw.logo || "",
        code: raw.code || raw.id || "",
      };
      setTenant(data);
    } catch (error) {
      console.error("Tenant refresh error:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Only fetch the tenant profile when the user is actually logged in —
    // otherwise this fires a doomed-to-401 request on every logged-out page.
    if (!tenant && localStorage.getItem("token")) {
      refreshTenant();
    }
  }, []);

  return (
    <TenantContext.Provider value={{ tenant, loading, setTenant, refreshTenant }}>
      {children}
    </TenantContext.Provider>
  );
}

export function useTenantContext() {
  const context = useContext(TenantContext);
  if (!context) throw new Error("useTenantContext must be used within TenantProvider");
  return context;
}
