import { z } from "zod";

// Check public Thai listings only. A build uploaded for review is not a release.
const apple = "https://itunes.apple.com/lookup?id=6792759847&country=th";
const play = "https://play.google.com/store/apps/details?id=com.jaothui.mobile&hl=th&gl=TH";
const lookupSchema = z.object({
  results: z.tuple([z.object({
    trackId: z.literal(6792759847),
    bundleId: z.literal("com.jaothui.mobile"),
    version: z.string().regex(/^\d{1,4}\.\d{1,4}\.\d{1,4}$/),
  })]),
});

export function appleVersion(data: unknown) {
  const parsed = lookupSchema.safeParse(data);
  return parsed.success ? parsed.data.results[0].version : null;
}

export function playVersion(page: string) {
  // Play's public metadata format can change. Never infer versions from notes or related apps.
  if (!/<link rel="canonical" href="https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.jaothui\.mobile(?:&amp;[^"]*)?"/.test(page)) return null;
  const matches = Array.from(page.matchAll(/"141":\[\[\["(\d{1,4}\.\d{1,4}\.\d{1,4})"\]\],\[\[\[\d+\]/g));
  return matches.length === 1 ? matches[0][1] : null;
}

async function readVersion(source: typeof apple | typeof play) {
  try {
    const response = await fetch(source, { signal: AbortSignal.timeout(3500), redirect: "error" });
    if (!response.ok) return null;
    if (source === apple) return appleVersion(await response.json());
    return playVersion(await response.text());
  } catch {
    return null;
  }
}

type Versions = { ios: string | null; android: string | null };
let cache: { until: number; promise: Promise<Versions> } | undefined;
export function publishedVersions() {
  if (!cache || cache.until < Date.now()) {
    const promise = Promise.all([readVersion(apple), readVersion(play)]).then(([ios, android]) => {
      if (!ios || !android) console.warn("Store version unavailable", { ios: !ios, android: !android });
      return { ios, android };
    });
    cache = { until: Date.now() + 300_000, promise };
  }
  return cache.promise;
}
