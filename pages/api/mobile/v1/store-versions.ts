import type { NextApiRequest, NextApiResponse } from "next";
import { requireMethod } from "../../../../server/mobile/response";
import { publishedVersions } from "../../../../server/mobile/store-versions";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireMethod(req, res, "GET")) return;
  // Shared public result with no user data, cookies or request identifiers.
  const data = await publishedVersions();
  res.setHeader("Cache-Control", "public, max-age=60, s-maxage=900");
  res.setHeader("Access-Control-Allow-Origin", "*");
  return res.status(200).json({ ok: true, data });
}
