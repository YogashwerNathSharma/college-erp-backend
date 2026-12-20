import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import axios from "axios";
import { getFullUrl } from "../utils/url";

/**
 * 🏠 Portal Context
 * 
 * Manages which portal layout/sidebar the user sees based on their role.
 * Fetched from /api/auth/portal-config after login.
 * 
 * Super Admin & Admin use existing layouts.
 * Other roles get custom sidebar + restricted routes.
 */

export interface PortalConfig {
  portalId: string;
  portalName: string;
  homeRoute: string;
  layout: "super-admin" | "admin" | "teacher" | "student" | "parent" | "staff-workspace";
  sidebarSections: SidebarSection[];
  features: string[];
}

interface SidebarSection {
  section: string;
  items: SidebarItem[];
}

interface SidebarItem {
  name: string;
  icon: string;
  path?: string;
  children?: { name: string; icon: string; path: string }[];
}

interface PortalContextType {
  portal: PortalConfig | null;
  loading: boolean;
  isFeatureAllowed: (feature: string) => boolean;
  refreshPortal: () => void;
}

const PortalContext = createContext<PortalContextType>({
  portal: null,
  loading: true,
  isFeatureAllowed: () => true,
  refreshPortal: () => {},
});

export const usePortal = () => useContext(PortalContext);

export function PortalProvider({ children }: { children: ReactNode }) {
  const [portal, setPortal] = useState<PortalConfig | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchPortal = useCallback(async (force: boolean = false) => {
    try {
      const token = localStorage.getItem("token");
      if (!token) {
        setPortal(null);
        setLoading(false);
        return;
      }

      // Paint instantly from whatever we have cached (fast first render)...
      const cachedPortal = localStorage.getItem("portalConfig");
      if (cachedPortal && !force) {
        try {
          setPortal(JSON.parse(cachedPortal));
          setLoading(false);
        } catch {
          // Invalid cache, ignore — the fetch below still runs
        }
      }

      // ...but ALWAYS revalidate against the server too. This is what keeps a logged-in
      // user's sidebar in sync after a role/portal definition changes on the backend
      // (e.g. a new report page added), without needing to log out and back in.
      const res = await axios.get(getFullUrl("/api/auth/portal-config"), {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 5000,
      });

      if (res.data?.success && res.data?.data) {
        const fresh = JSON.stringify(res.data.data);
        if (fresh !== cachedPortal) {
          setPortal(res.data.data);
          localStorage.setItem("portalConfig", fresh);
        }
      }
    } catch (error) {
      console.warn("Failed to fetch portal config:", error);
      if (localStorage.getItem("portalConfig")) return; // keep whatever cache we already painted
      // Default to admin layout
      setPortal({
        portalId: "admin",
        portalName: "Admin",
        homeRoute: "/dashboard",
        layout: "admin",
        sidebarSections: [],
        features: ["*"],
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPortal();
    // Same-tab login/logout does not fire the "storage" event, so watch token + user ourselves.
    const authKey = () => (localStorage.getItem("token") || "") + "|" + (localStorage.getItem("user") || "");
    let last = authKey();
    const t = window.setInterval(() => {
      const k = authKey();
      if (k !== last) { last = k; setPortal(null); setLoading(true); fetchPortal(true); }
    }, 1000);
    return () => window.clearInterval(t);
  }, [fetchPortal]);

  const isFeatureAllowed = useCallback(
    (feature: string) => {
      if (!portal) return true;
      if (portal.features.includes("*")) return true;
      if (portal.features.includes(feature)) return true;
      // Check module-level (e.g., "fees" matches "fees.collect")
      const module = feature.split(".")[0];
      return portal.features.includes(module);
    },
    [portal]
  );

  return (
    <PortalContext.Provider value={{ portal, loading, isFeatureAllowed, refreshPortal: () => { fetchPortal(true); } }}>
      {children}
    </PortalContext.Provider>
  );
}
