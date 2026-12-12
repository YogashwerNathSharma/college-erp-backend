// Shared list of sidebar modules (already filtered by role / portal / tenant modules).
// Sidebar writes it, the global search reads it — so search never shows a module the user can't open.
export type MenuEntry = { name: string; path: string; parent?: string };

let entries: MenuEntry[] = [];

export const setMenuIndex = (list: MenuEntry[]) => { entries = list; };
export const getMenuIndex = (): MenuEntry[] => entries;
