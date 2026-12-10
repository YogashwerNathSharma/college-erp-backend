import { useEffect, useRef, useState, RefObject } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { LayoutDashboard, Users, IndianRupee, ClipboardCheck, Menu } from "lucide-react";

/**
 * 📱 Teacher Portal — Mobile Bottom Navigation (same look as the admin MobileBottomNav)
 *
 * - Only on screens < 768px (md:hidden).
 * - Dashboard / Students / Fees / Attendance + "More" (opens the full sidebar menu).
 * - Hides when scrolling DOWN, comes back when scrolling UP (or near the top).
 * - Teacher portal scrolls inside <main>, not the window, so the scroll
 *   container is passed in as a ref.
 */

const ITEMS = [
  { label: "Dashboard", path: "/teacher/dashboard", icon: LayoutDashboard },
  { label: "Students", path: "/teacher/my-students", icon: Users },
  { label: "Fees", path: "/teacher/fees", icon: IndianRupee },
  { label: "Attendance", path: "/teacher/attendance", icon: ClipboardCheck },
];

export default function TeacherBottomNav({
  scrollRef,
  onMore,
  onPrefetch,
}: {
  scrollRef: RefObject<HTMLElement | null>;
  onMore: () => void;
  onPrefetch?: (path: string) => void;
}) {
  const location = useLocation();
  const [visible, setVisible] = useState(true);
  const lastY = useRef(0);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = el.scrollTop;
        const diff = y - lastY.current;
        // small threshold so tiny finger movements don't make it flicker
        if (y < 60) setVisible(true);
        else if (diff > 8) setVisible(false);
        else if (diff < -8) setVisible(true);
        lastY.current = y;
        ticking = false;
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [scrollRef]);

  // Always show again after changing page
  useEffect(() => {
    setVisible(true);
    lastY.current = 0;
  }, [location.pathname]);

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(path + "/");

  return (
    <nav
      className={`print:hidden fixed bottom-0 left-0 right-0 z-[35] md:hidden bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] transition-transform duration-300 ${
        visible ? "translate-y-0" : "translate-y-full"
      }`}
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="flex items-center justify-around px-1 py-1.5">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.path);
          return (
            <NavLink
              key={item.path}
              to={item.path}
              onTouchStart={() => onPrefetch?.(item.path)}
              className={`relative flex flex-col items-center justify-center min-w-[56px] py-1 px-2 rounded-xl transition ${
                active ? "text-indigo-600 dark:text-indigo-400" : "text-slate-500 dark:text-slate-400"
              }`}
            >
              {active && <span className="absolute -top-1.5 w-6 h-0.5 rounded-full bg-indigo-500" />}
              <Icon size={20} strokeWidth={active ? 2.5 : 1.8} />
              <span className={`text-[10px] mt-0.5 ${active ? "font-bold" : "font-medium"}`}>{item.label}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={onMore}
          className="flex flex-col items-center justify-center min-w-[56px] py-1 px-2 rounded-xl text-slate-500 dark:text-slate-400"
        >
          <Menu size={20} strokeWidth={1.8} />
          <span className="text-[10px] mt-0.5 font-medium">More</span>
        </button>
      </div>
    </nav>
  );
}
