import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../../server/prisma";
import { requireMethod, sendMobileError, sendMobileOk } from "../../../../server/mobile/response";

export type PublicAnnouncement = {
  id: string;
  title: string;
  body: string;
  link: string | null;
  publishedAt: Date;
};

export async function listPublished(db: Pick<typeof prisma, "$queryRaw"> = prisma) {
  return db.$queryRaw<PublicAnnouncement[]>`
    SELECT id, title, body, link, published_at AS "publishedAt"
      FROM app_announcements.post
     WHERE published_at IS NOT NULL AND published_at <= now()
     ORDER BY published_at DESC, id DESC
     LIMIT 20`;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireMethod(req, res, "GET")) return;
  try {
    const items = await listPublished();
    return sendMobileOk(req, res, { items });
  } catch {
    return sendMobileError(req, res, 503, "SERVICE_UNAVAILABLE", "Announcements unavailable");
  }
}
