const PAGE = 1000;

type PageResult<T> = { data: T[] | null; error: unknown; count?: number | null };

/** Start offsets of the pages still to fetch once the first page and the total are known. */
export function remainingPageStarts(total: number, firstPageLength: number, size = PAGE) {
  if (firstPageLength < size) return [];
  const starts: number[] = [];
  for (let from = size; from < total; from += size) starts.push(from);
  return starts;
}

/**
 * Reads a whole table past the 1000-row page limit: the first page also asks for the total,
 * then every remaining page is requested at once. The query must have a stable order.
 */
export async function fetchAllPages<T>(
  page: (from: number, to: number, withCount: boolean) => PromiseLike<PageResult<T>>,
  size = PAGE,
): Promise<T[]> {
  const first = await page(0, size - 1, true);
  if (first.error) throw first.error;
  const out = [...(first.data ?? [])];
  const rest = await Promise.all(
    remainingPageStarts(first.count ?? 0, out.length, size).map((from) => page(from, from + size - 1, false)),
  );
  for (const next of rest) {
    if (next.error) throw next.error;
    out.push(...(next.data ?? []));
  }
  return out;
}
