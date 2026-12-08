export type MergeCandidate = {
  type: "PRODUCT" | "COMBO";
  productId: string | null;
  comboId: string | null;
};

const keyOf = (item: MergeCandidate) =>
  item.productId ?? item.comboId ?? "";

/** Guest rows arrive newest first; skip saved duplicates and stop at the limit. */
export const mergeWishlistItems = <T extends MergeCandidate>(
  saved: readonly T[],
  guest: readonly T[],
  max: number,
): T[] => {
  const keys = new Set(saved.map(keyOf));
  const additions: T[] = [];
  for (const item of guest) {
    if (saved.length + additions.length >= max) break;
    const key = keyOf(item);
    if (!key || keys.has(key)) continue;
    keys.add(key);
    additions.push(item);
  }
  return additions;
};
