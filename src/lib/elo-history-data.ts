/** Keep both URL length and response row count safe, without a preliminary count request. */
export async function fetchHistoryBatches<T>(
  gameIds: string[],
  query: (ids: string[]) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const ids = [...new Set(gameIds)];
  const batches: string[][] = [];
  for (let i = 0; i < ids.length; i += 100) batches.push(ids.slice(i, i + 100));
  const rows = await Promise.all(batches.map(async (batch) => {
    const result = await query(batch);
    if (result.error) throw result.error;
    return result.data ?? [];
  }));
  return rows.flat();
}