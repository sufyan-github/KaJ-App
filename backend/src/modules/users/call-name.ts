const TITLES =
  /^(মো|মোঃ|মোহাম্মদ|মুহাম্মদ|মোছা|মোছাঃ|মোসাঃ|মোসা|মিসেস|জনাব|শ্রী|ডা|ড|md|mohammad|mohammed|muhammad|mst|mosammat|mrs?|ms|dr|engr|sk|sheikh)[.:ঃ]*$/iu;

/**
 * What to call somebody in a sentence: "Rahima" of "Mst. Rahima Khatun".
 * Never more of the name than the masked public name shows.
 */
export function callName(displayName: string | null | undefined): string {
  const parts = (displayName ?? "").trim().split(/\s+/).filter(Boolean);
  return parts.find((part) => !TITLES.test(part)) ?? parts[0] ?? "";
}
