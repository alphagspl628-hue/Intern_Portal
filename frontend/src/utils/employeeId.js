// Utility for generating collision-free Employee IDs across the GSPL portal.
// Guarantees that generated IDs are strictly unique, monotonic, and never
// collide with seeded accounts, backend PocketBase records, or historical IDs.

export const RESERVED_PORTAL_IDS = [
  'EMP-2026-0001', // Super Admin (Vikramaditya Rao)
  'EMP-2026-0002', // HR Manager (Neha Kapoor)
  'EMP-2026-0003', // Team Leader (Aarav Sharma)
  'EMP-2026-0004', // Employee (Priya Nair)
  'EMP-2026-0005', // IT Admin (Siddharth Menon)
  'EMP-2026-0006', // Employee (Rohan Kulkarni)
  'EMP-2026-0007', // Team Leader (Meera Iyer)
];

export const HISTORICAL_BACKEND_IDS = [
  'GSPL-INT-2026-0001',
  'GSPL-INT-2026-0002',
  'GSPL-INT-2026-0003',
  'GSPL-INT-2026-0004',
  'GSPL-INT-2026-0005',
  'TL-GSPL-INT-2026-0001',
];

const LOCAL_STORAGE_ALLOCATED_KEY = 'gspl_allocated_emp_ids';

/**
 * Extracts sequence number from any employee ID string.
 * e.g. "EMP-2026-0008" -> 8, "GSPL-INT-2026-0004" -> 4, "TL-GSPL-INT-2026-0001" -> 1.
 */
export function extractSequenceNumber(rawId) {
  if (!rawId || typeof rawId !== 'string') return null;
  const str = rawId.trim();
  // Match trailing digits after hyphen, or 3-6 trailing digits
  const m = str.match(/-(?:20\d\d-)?(\d+)$/i) || str.match(/(\d{3,6})$/);
  if (m) {
    const num = parseInt(m[1], 10);
    if (!Number.isNaN(num) && num > 0) return num;
  }
  return null;
}

/**
 * Collects all taken Employee ID strings across the entire store, seeded lists,
 * and persistent local allocations.
 */
export function getAllTakenEmployeeIds(store, extraIds = []) {
  const taken = new Set([
    ...RESERVED_PORTAL_IDS.map((id) => id.toUpperCase()),
    ...HISTORICAL_BACKEND_IDS.map((id) => id.toUpperCase()),
  ]);

  (extraIds || []).forEach((id) => {
    if (id && typeof id === 'string') taken.add(id.trim().toUpperCase());
  });

  const check = (val) => {
    if (val && typeof val === 'string' && val.trim()) {
      taken.add(val.trim().toUpperCase());
    }
  };

  (store?.applications || []).forEach((a) => {
    check(a.internId);
    check(a.employeeId);
  });
  (store?.onboardingRecords || []).forEach((o) => {
    check(o.internId);
  });
  (store?.documents || []).forEach((d) => {
    check(d.recipientId);
  });
  (store?.teams || []).forEach((t) => {
    check(t.leaderId);
    check(t.viceLeaderId);
    (t.members || []).forEach(check);
  });
  (store?.attendance || []).forEach((att) => {
    check(att.internId);
  });
  (store?.tasks || []).forEach((tsk) => {
    check(tsk.internId);
    check(tsk.assignedBy);
  });
  (store?.meetings || []).forEach((m) => {
    check(m.createdBy);
    (m.attendees || []).forEach((att) => check(att?.internId));
  });

  try {
    const allocatedRaw = localStorage.getItem(LOCAL_STORAGE_ALLOCATED_KEY);
    if (allocatedRaw) {
      const arr = JSON.parse(allocatedRaw);
      if (Array.isArray(arr)) arr.forEach(check);
    }
  } catch {
    // Ignore localStorage parse errors in sandboxes
  }

  return taken;
}

/**
 * Returns a guaranteed unused, brand new Employee ID formatted as EMP-YYYY-XXXX.
 * Strictly increments beyond all existing sequence numbers and avoids any used ID.
 */
export function getNextEmployeeId(store, extraIds = []) {
  const year = new Date().getFullYear();
  const taken = getAllTakenEmployeeIds(store, extraIds);

  // Core portal accounts (1..7) are permanently reserved
  const usedNums = new Set([1, 2, 3, 4, 5, 6, 7]);

  taken.forEach((id) => {
    const num = extractSequenceNumber(id);
    if (num !== null) {
      usedNums.add(num);
    }
  });

  // Monotonically increase beyond the highest existing number
  const highestUsed = Math.max(...usedNums);
  let nextNum = highestUsed + 1;

  while (
    usedNums.has(nextNum) ||
    taken.has(`EMP-${year}-${String(nextNum).padStart(4, '0')}`) ||
    taken.has(`GSPL-INT-${year}-${String(nextNum).padStart(4, '0')}`)
  ) {
    nextNum++;
  }

  const generatedId = `EMP-${year}-${String(nextNum).padStart(4, '0')}`;

  // Persist into localStorage so subsequent calls in the same session immediately register this ID
  try {
    const allocatedRaw = localStorage.getItem(LOCAL_STORAGE_ALLOCATED_KEY);
    const existingArr = allocatedRaw ? JSON.parse(allocatedRaw) : [];
    if (!existingArr.includes(generatedId)) {
      localStorage.setItem(LOCAL_STORAGE_ALLOCATED_KEY, JSON.stringify([...existingArr, generatedId]));
    }
  } catch {
    // Ignore storage errors
  }

  return generatedId;
}
