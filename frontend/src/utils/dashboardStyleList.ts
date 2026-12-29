// Dashboard card styles — SINGLE list used by the navbar menu, Settings → Desktop Style and the dashboard.
// To add a style: add a line here + a matching block in src/dashboardStyles.css (see its header).
export const DASH_STYLES: { id: string; name: string; hint: string }[] = [
  { id: "basic", name: "Basic", hint: "Default flat look" },
  { id: "extrude", name: "Extruded Block", hint: "Thick solid 3D edge" },
  { id: "raised", name: "Raised Button", hint: "Pressable 3D slab" },
  { id: "gloss", name: "Glossy Blue", hint: "Shiny 3D glass" },
  { id: "tiltl", name: "Tilt Side", hint: "Perspective turn" },
  { id: "tiltup", name: "Tilt Back", hint: "Leaning panel" },
  { id: "stack", name: "Stacked Cards", hint: "Layers of paper" },
  { id: "emboss", name: "Embossed", hint: "Soft pillow 3D" },
  { id: "neon", name: "Neon Extrude", hint: "Glowing 3D edge" },
  { id: "gold", name: "Gold Slab", hint: "Metallic 3D" },
  { id: "pillow", name: "Pillow", hint: "Puffy soft 3D" },
  { id: "ocean", name: "Ocean Slab", hint: "Blue extruded edge" },
  { id: "forest", name: "Forest Block", hint: "Green extruded edge" },
  { id: "rose", name: "Rose Slab", hint: "Pink raised slab" },
  { id: "midnight", name: "Midnight Glow", hint: "Slate slab, blue glow" },
  { id: "copper", name: "Copper Plate", hint: "Metallic copper" },
  { id: "ice", name: "Ice Glass", hint: "Frozen thick glass" },
  { id: "lava", name: "Lava Block", hint: "Orange hot edge" },
  { id: "mint", name: "Mint Tilt", hint: "Fresh tilted panel" },
  { id: "royal", name: "Royal Purple", hint: "Deep purple slab" },
  // Added 26 Dec 2026 — richer, icon-forward looks (colorful glow / clean analytics-card feel)
  { id: "glow", name: "Aurora Glow", hint: "Vibrant cards with a soft colour glow" },
  { id: "neo-icons", name: "Analytics Pro", hint: "Crisp white cards, bold icon chips" },
  // Added 26 Dec 2026 — matches the Teacher Portal's default "Aurora" accent (indigo → violet)
  { id: "teacher-aurora", name: "Teacher Aurora", hint: "Same indigo-violet accent as the Teacher Portal" },
  // Added 26 Dec 2026 — full visual copy of the Teacher Portal's mobile dashboard (read from TeacherDashboardPage.tsx, file itself untouched)
  { id: "teacher-icons", name: "Teacher Icon Grid", hint: "Big floating gradient icons, no card border — exact Teacher Portal look" },
  { id: "teacher-cards", name: "Teacher Soft Cards", hint: "Rounded pastel cards like the Teacher Portal's stat tiles" },
  // Added 26 Dec 2026 — card header band coloured with the sidebar's own gradient
  { id: "sidebar-header", name: "Sidebar Header Cards", hint: "Card header band in your sidebar's colour" },
];
