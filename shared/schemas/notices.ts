import { z } from 'zod';
import type { Announcement } from '../types.js';

export const announcementSchema = z.object({
  title: z.string().trim().min(2, 'Title is required').max(120),
  body: z.string().trim().min(2, 'Message is required').max(3000),
  audienceKeys: z.array(z.string().trim().min(1)).min(1, 'Select at least one audience'),
  pinned: z.boolean().default(false),
  expiresAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format')
    .nullable()
    .optional()
    .or(z.literal('')),
});

export type AnnouncementInput = z.infer<typeof announcementSchema>;

export function isNoticeExpired(
  notice: Pick<Announcement, 'expiresAt'>,
  todayISO: string,
): boolean {
  if (!notice.expiresAt) return false;
  return notice.expiresAt < todayISO;
}

export function sortNotices(notices: Announcement[]): Announcement[] {
  return [...notices].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    const ta =
      a.createdAt && typeof a.createdAt === 'object' && 'toMillis' in a.createdAt
        ? (a.createdAt as { toMillis: () => number }).toMillis()
        : 0;
    const tb =
      b.createdAt && typeof b.createdAt === 'object' && 'toMillis' in b.createdAt
        ? (b.createdAt as { toMillis: () => number }).toMillis()
        : 0;
    return tb - ta;
  });
}
