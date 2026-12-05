import { describe, expect, it } from 'vitest';
import { announcementSchema, isNoticeExpired, sortNotices } from './notices.js';
import type { Announcement } from '../types.js';

describe('notices schema and helpers', () => {
  it('validates announcement payload', () => {
    expect(
      announcementSchema.safeParse({
        title: 'Winter Break',
        body: 'School will remain closed from 25 Dec to 5 Jan.',
        audienceKeys: ['all'],
        pinned: true,
        expiresAt: '2027-01-05',
      }).success,
    ).toBe(true);

    expect(
      announcementSchema.safeParse({
        title: '',
        body: 'Body',
        audienceKeys: [],
        pinned: false,
      }).success,
    ).toBe(false);
  });

  it('checks expiry dates properly', () => {
    expect(isNoticeExpired({ expiresAt: null }, '2026-12-05')).toBe(false);
    expect(isNoticeExpired({ expiresAt: '2026-12-05' }, '2026-12-05')).toBe(false);
    expect(isNoticeExpired({ expiresAt: '2026-12-04' }, '2026-12-05')).toBe(true);
  });

  it('sorts pinned notices before unpinned ones', () => {
    const list: Announcement[] = [
      {
        id: '1',
        title: 'Regular',
        body: '...',
        audienceKeys: ['all'],
        pinned: false,
        expiresAt: null,
        createdBy: 'admin',
      },
      {
        id: '2',
        title: 'Pinned',
        body: '...',
        audienceKeys: ['all'],
        pinned: true,
        expiresAt: null,
        createdBy: 'admin',
      },
    ];
    expect(sortNotices(list).map((n) => n.id)).toEqual(['2', '1']);
  });
});
