import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { isNoticeExpired, sortNotices, type AnnouncementInput } from '@shared/schemas/notices';
import type { Announcement } from '@shared/types';

function requireDb() {
  if (!db) throw new Error('Firestore is not initialized');
  return db;
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function listAllAnnouncements(): Promise<Announcement[]> {
  const firestore = requireDb();
  const snap = await getDocs(collection(firestore, 'announcements'));
  return sortNotices(
    snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) })),
  );
}

export async function listTeacherAnnouncements(): Promise<Announcement[]> {
  const firestore = requireDb();
  const snap = await getDocs(
    query(
      collection(firestore, 'announcements'),
      where('audienceKeys', 'array-contains-any', ['all', 'teachers']),
    ),
  );
  const today = todayISO();
  return sortNotices(
    snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) }))
      .filter((n) => !isNoticeExpired(n, today)),
  );
}

export async function listStudentAnnouncements(classId: string | null): Promise<Announcement[]> {
  const firestore = requireDb();
  const keys = classId ? ['all', 'students', `class:${classId}`] : ['all', 'students'];
  const snap = await getDocs(
    query(
      collection(firestore, 'announcements'),
      where('audienceKeys', 'array-contains-any', keys),
    ),
  );
  const today = todayISO();
  return sortNotices(
    snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) }))
      .filter((n) => !isNoticeExpired(n, today)),
  );
}

export async function saveAnnouncement(
  values: AnnouncementInput,
  createdBy: string,
  existingId?: string,
): Promise<string> {
  const firestore = requireDb();
  const payload = {
    title: values.title.trim(),
    body: values.body.trim(),
    audienceKeys: values.audienceKeys,
    pinned: Boolean(values.pinned),
    expiresAt: values.expiresAt?.trim() ? values.expiresAt.trim() : null,
  };

  if (existingId) {
    await updateDoc(doc(firestore, 'announcements', existingId), payload);
    return existingId;
  }

  const ref = await addDoc(collection(firestore, 'announcements'), {
    ...payload,
    createdBy,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function toggleAnnouncementPin(id: string, pinned: boolean): Promise<void> {
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'announcements', id), { pinned });
}

export async function deleteAnnouncement(id: string): Promise<void> {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, 'announcements', id));
}
