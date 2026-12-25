import prisma from "../../utils/prisma";
import { Prisma } from "@prisma/client";

function listRealCollections(): { model: string; collection: string }[] {
  try {
    const models: any[] = (Prisma as any).dmmf?.datamodel?.models || [];
    return models.map((m: any) => ({ model: m.name, collection: m.dbName || m.name }));
  } catch {
    return [];
  }
}

export const getDatabaseHealthService = async () => {
  const startTime = Date.now();
  let dbStats: any = {};
  let serverStatus: any = {};
  let collections: any[] = [];

  try {
    dbStats = await prisma.$runCommandRaw({ dbStats: 1 });
  } catch (e) {
    console.error("[Database] dbStats failed (non-fatal):", e);
    dbStats = {};
  }

  try {
    serverStatus = await prisma.$runCommandRaw({ serverStatus: 1 });
  } catch (e) {
    console.error("[Database] serverStatus failed (non-fatal):", e);
    serverStatus = {};
  }

  try {
    const realCollections = listRealCollections().slice(0, 12);
    collections = await Promise.all(
      realCollections.map(async ({ model, collection }) => {
        try {
          const stats: any = await prisma.$runCommandRaw({ collStats: collection });
          return {
            name: model,
            size: stats?.size ?? 0,
            count: stats?.count ?? 0,
            avgObjSize: stats?.avgObjSize ?? 0,
            storageSize: stats?.storageSize ?? 0,
            indexSize: stats?.totalIndexSize ?? 0,
            indexes: stats?.nindexes ?? 0,
          };
        } catch {
          return { name: model, size: 0, count: 0, avgObjSize: 0, storageSize: 0, indexSize: 0, indexes: 0 };
        }
      })
    );
  } catch (e) {
    console.error("[Database] collection stats failed (non-fatal):", e);
    collections = [];
  }

  const responseTime = Date.now() - startTime;
  const connections = serverStatus?.connections || {};

  return {
    status: responseTime < 100 ? "healthy" : responseTime < 500 ? "degraded" : "critical",
    responseTime,
    uptime: serverStatus?.uptime ?? 0,
    version: serverStatus?.version ?? "unknown",
    stats: {
      dataSize: dbStats?.dataSize ?? 0,
      storageSize: dbStats?.storageSize ?? 0,
      indexSize: dbStats?.indexSize ?? 0,
      totalObjects: dbStats?.objects ?? 0,
      totalCollections: dbStats?.collections ?? 0,
    },
    connections: {
      current: connections.current ?? 0,
      available: connections.available ?? 0,
      totalCreated: connections.totalCreated ?? 0,
      utilization: connections.current != null && connections.available != null
        ? Math.round((connections.current / Math.max(1, connections.current + connections.available)) * 100)
        : 0,
    },
    collections,
  };
};

export const getSlowQueriesService = async () => {
  try {
    const result: any = await prisma.$runCommandRaw({
      find: "system.profile",
      filter: {},
      sort: { ts: -1 },
      limit: 20,
    });
    const docs: any[] = result?.cursor?.firstBatch || [];
    if (!docs.length) return [];

    return docs.map((doc: any, i: number) => ({
      id: `sq-${i}`,
      query: JSON.stringify(doc.command || doc.query || {}).slice(0, 200),
      collection: String(doc.ns || "").split(".").slice(1).join(".") || "unknown",
      duration: doc.millis ?? 0,
      timestamp: doc.ts?.$date || doc.ts || new Date().toISOString(),
      planSummary: doc.planSummary || "n/a",
      docsExamined: doc.docsExamined ?? doc.keysExamined ?? 0,
      docsReturned: doc.nreturned ?? 0,
    }));
  } catch (e) {
    console.error("[Database] slow query profiler read failed (non-fatal - profiling may be disabled):", e);
    return [];
  }
};

// Short in-memory cache -- the real index scan below is dozens of real
// network round-trips (this schema has 280+ collections). Re-running it
// on every tab switch/page load was the actual cause of the slowdown.
// A 60s cache keeps data real while making the page feel instant on
// repeat views. Worst case is up to 60s-stale index stats, never
// wrong/fabricated data, and it's wiped on server restart.
let indexesCache: { at: number; data: any[] } | null = null;
const INDEXES_CACHE_MS = 60000;

// Runs fn over items with at most `concurrency` in flight at once --
// real parallelism instead of one-at-a-time, without opening 280+
// connections simultaneously.
async function mapWithConcurrency<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const current = index++;
      results[current] = await fn(items[current]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

export const getIndexesService = async () => {
  if (indexesCache && Date.now() - indexesCache.at < INDEXES_CACHE_MS) {
    return indexesCache.data;
  }

  const realCollections = listRealCollections();
  const perCollectionResults = await mapWithConcurrency(realCollections, 15, async ({ collection }) => {
    try {
      const listResult: any = await prisma.$runCommandRaw({ listIndexes: collection });
      const indexDefs: any[] = listResult?.cursor?.firstBatch || [];
      if (!indexDefs.length) return [] as any[];

      let statsByName = new Map<string, any>();
      try {
        const statsResult: any = await prisma.$runCommandRaw({
          aggregate: collection,
          pipeline: [{ $indexStats: {} }],
          cursor: {},
        });
        const statsDocs: any[] = statsResult?.cursor?.firstBatch || [];
        statsByName = new Map(statsDocs.map((s: any) => [s.name, s]));
      } catch {
        // usage stats unavailable - degrade below
      }

      const rows: any[] = [];
      for (const idx of indexDefs) {
        if (idx.name === "_id_") continue;
        const usageStat = statsByName.get(idx.name);
        rows.push({
          id: `${collection}-${idx.name}`,
          collection,
          name: idx.name,
          keys: idx.key || {},
          unique: !!idx.unique,
          size: 0,
          usage: usageStat?.accesses?.ops ?? 0,
          lastUsed: usageStat?.accesses?.since?.$date || usageStat?.accesses?.since || null,
        });
      }
      return rows;
    } catch {
      return [] as any[];
    }
  });

  const allIndexes = perCollectionResults.flat();
  indexesCache = { at: Date.now(), data: allIndexes };
  return allIndexes;
};

export const getOptimizationSuggestionsService = async () => {
  try {
    const indexes = await getIndexesService();
    const health = await getDatabaseHealthService();
    const suggestions: any[] = [];

    const indexedCollections = new Set(indexes.map((i) => i.collection));
    for (const coll of health.collections) {
      if (coll.count > 100 && !indexedCollections.has(coll.name) && !indexedCollections.has(coll.name.toLowerCase())) {
        suggestions.push({
          id: `opt-no-index-${coll.name}`,
          severity: coll.count > 10000 ? "high" : "medium",
          category: "index",
          title: `No secondary index on ${coll.name}`,
          description: `${coll.name} has ${coll.count.toLocaleString()} real documents and no index besides _id - queries filtering on any other field will scan the whole collection.`,
          action: `Review query patterns on ${coll.name} and add an index for the fields you filter/sort by most.`,
          impact: "Verify with real query patterns before adding - not auto-computed.",
        });
      }
    }

    for (const idx of indexes) {
      if (idx.usage === 0 && idx.lastUsed === null) continue;
      if (idx.usage === 0) {
        suggestions.push({
          id: `opt-unused-${idx.id}`,
          severity: "low",
          category: "index",
          title: `Index ${idx.name} on ${idx.collection} has 0 recorded uses`,
          description: `This index has not been used since MongoDB started tracking ($indexStats). It may be safe to remove, freeing storage and speeding up writes.`,
          action: `Confirm with your query patterns, then consider: db.${idx.collection}.dropIndex("${idx.name}")`,
          impact: "Removes unused index overhead on writes.",
        });
      }
    }

    return suggestions;
  } catch (e) {
    console.error("[Database] getOptimizationSuggestionsService failed (non-fatal):", e);
    return [];
  }
};

export const getBackupsService = async () => {
  try {
    const backups = await prisma.backup.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { tenant: { select: { name: true } } },
    });
    return backups.map((b) => ({
      id: b.id,
      name: `${b.tenant?.name || "Unknown tenant"} - ${b.type}`,
      type: b.type,
      status: b.status,
      size: b.size,
      duration: 0,
      createdAt: b.createdAt.toISOString(),
      expiresAt: "",
      location: b.filename,
    }));
  } catch (e) {
    console.error("[Database] getBackupsService failed (non-fatal):", e);
    return [];
  }
};

export const createBackupService = async (_type: string, _name: string) => {
  return {
    status: "not_supported_here",
    message: "Platform-wide backup isn't a single action - backups are per-tenant. Use that tenant's Backup Center (already a real, working feature) to create one.",
  };
};

export const getMigrationHistoryService = async () => {
  return [];
};

export const getQueryStatsService = async () => {
  return [];
};
