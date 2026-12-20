"use client";

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  runTransaction,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { INITIAL_COUNTRIES } from "./countries";
import { db, handleFirestoreError, isFirebaseConfigured, OperationType } from "./firebase";
import { loadUserProfile, normalizeUserProfile, saveUserProfile } from "./storage";

export interface FirestoreSyncDeps {
  db: typeof db;
  isFirebaseConfigured: boolean;
  collection: typeof collection;
  doc: typeof doc;
  getDoc: typeof getDoc;
  getDocs: typeof getDocs;
  setDoc: typeof setDoc;
  updateDoc: typeof updateDoc;
  deleteDoc: typeof deleteDoc;
  runTransaction: typeof runTransaction;
  onSnapshot: typeof onSnapshot;
}

const defaultDeps: FirestoreSyncDeps = {
  db,
  isFirebaseConfigured,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  runTransaction,
  onSnapshot,
};

let activeDeps: FirestoreSyncDeps = defaultDeps;

export function __setFirestoreSyncDepsForTest(
  overrides: Partial<FirestoreSyncDeps> | null
): void {
  activeDeps = overrides ? { ...defaultDeps, ...overrides } : defaultDeps;
}
import {
  CategoryId,
  CountryStats,
  DailyEntry,
  MatchRecord,
  PartyPlayer,
  PartyRoom,
  UserProfile,
} from "./types";

function sanitizeDisplayName(
  name: string | null | undefined,
  fallback = "Brain Challenger"
): string {
  const trimmed = typeof name === "string" ? name.trim() : "";
  return (trimmed || fallback).slice(0, 60);
}

export async function migrateLocalProfileIfNeeded(
  uid: string,
  displayName?: string | null
): Promise<UserProfile> {
  const localProfile = loadUserProfile();
  if (!activeDeps.db || !activeDeps.isFirebaseConfigured) {
    return localProfile;
  }

  const path = `users/${uid}`;
  const userRef = activeDeps.doc(activeDeps.db, "users", uid);
  try {
    const snap = await activeDeps.getDoc(userRef);
    if (!snap.exists()) {
      const migrated: UserProfile = {
        ...localProfile,
        name:
          localProfile.name === "Guest Challenger" && displayName?.trim()
            ? sanitizeDisplayName(displayName)
            : sanitizeDisplayName(localProfile.name, "Guest Challenger"),
      };
      await activeDeps.setDoc(userRef, migrated);
      saveUserProfile(migrated);
      return migrated;
    }

    const remote = normalizeUserProfile(snap.data() as Partial<UserProfile>);
    saveUserProfile(remote);
    return remote;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadProfileFromFirestore(
  uid: string
): Promise<UserProfile | null> {
  if (!activeDeps.db || !activeDeps.isFirebaseConfigured) return null;
  const path = `users/${uid}`;
  try {
    const snap = await activeDeps.getDoc(activeDeps.doc(activeDeps.db, "users", uid));
    if (!snap.exists()) return null;
    const remote = normalizeUserProfile(snap.data() as Partial<UserProfile>);
    saveUserProfile(remote);
    return remote;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncProfileToFirestore(
  uid: string,
  profile: UserProfile
): Promise<void> {
  if (!activeDeps.db || !activeDeps.isFirebaseConfigured) return;
  const path = `users/${uid}`;
  try {
    await activeDeps.setDoc(activeDeps.doc(activeDeps.db, "users", uid), profile, {
      merge: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncCountryToFirestore(
  country: CountryStats,
  rawEloDelta?: number
): Promise<void> {
  if (!activeDeps.db || !activeDeps.isFirebaseConfigured) return;
  const firestore = activeDeps.db;
  const path = `countries/${country.code}`;
  const countryRef = activeDeps.doc(firestore, "countries", country.code);

  try {
    await activeDeps.runTransaction(firestore, async (tx) => {
      const snap = await tx.get(countryRef);
      if (!snap.exists()) {
        tx.set(countryRef, country);
        return;
      }

      const remote = snap.data() as CountryStats;
      const baseElo =
        typeof remote.rawElo === "number" ? remote.rawElo : country.rawElo;
      const rawDelta =
        typeof rawEloDelta === "number"
          ? rawEloDelta
          : country.rawElo - baseElo;
      const clampedDelta = Math.max(-2, Math.min(2, rawDelta));
      const nextRawElo = Math.max(1200, baseElo + clampedDelta);
      const nextGames =
        (typeof remote.games === "number" ? remote.games : country.games) + 1;

      tx.update(countryRef, {
        code: remote.code ?? country.code,
        isoNumeric: remote.isoNumeric ?? country.isoNumeric,
        name: remote.name ?? country.name,
        flag: remote.flag ?? country.flag,
        region: remote.region ?? country.region,
        seasonTrophies:
          typeof remote.seasonTrophies === "number"
            ? remote.seasonTrophies
            : country.seasonTrophies,
        rawElo: nextRawElo,
        games: nextGames,
        accuracy: country.accuracy,
        topCategory: country.topCategory,
        h2h: country.h2h,
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCountriesFromFirestore(): Promise<CountryStats[] | null> {
  if (!activeDeps.db || !activeDeps.isFirebaseConfigured) return null;
  const path = "countries";
  try {
    const snap = await activeDeps.getDocs(activeDeps.collection(activeDeps.db, "countries"));
    if (snap.empty) return null;
    const byCode = new Map<string, CountryStats>();
    for (const c of INITIAL_COUNTRIES) {
      byCode.set(c.code, { ...c, h2h: { ...c.h2h } });
    }
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Partial<CountryStats>;
      if (data.code) {
        const base = byCode.get(data.code);
        byCode.set(data.code, {
          ...(base ?? ({} as CountryStats)),
          ...data,
          h2h: { ...(base?.h2h ?? {}), ...(data.h2h ?? {}) },
        } as CountryStats);
      }
    });
    return Array.from(byCode.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordMatchToFirestore(
  uid: string,
  match: MatchRecord
): Promise<void> {
  if (!activeDeps.db || !activeDeps.isFirebaseConfigured) return;
  const path = `matches/${match.id}`;
  try {
    await activeDeps.setDoc(activeDeps.doc(activeDeps.db, "matches", match.id), {
      ...match,
      ownerId: uid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function recordDailyEntryToFirestore(
  uid: string,
  dateStr: string,
  entry: DailyEntry
): Promise<void> {
  if (!activeDeps.db || !activeDeps.isFirebaseConfigured) return;
  const path = `daily/${dateStr}/entries/${uid}`;
  try {
    await activeDeps.setDoc(
      activeDeps.doc(activeDeps.db, "daily", dateStr, "entries", uid),
      {
        ...entry,
        uid,
        dateStr,
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createOrJoinPartyRoom(params: {
  roomCode: string;
  player: PartyPlayer;
  defaultCategory?: CategoryId;
}): Promise<PartyRoom | null> {
  if (!activeDeps.db || !activeDeps.isFirebaseConfigured) return null;
  const { roomCode, player, defaultCategory = "mixed" } = params;
  const path = `partyRooms/${roomCode}`;
  const roomRef = activeDeps.doc(activeDeps.db, "partyRooms", roomCode);

  try {
    const snap = await activeDeps.getDoc(roomRef);
    const now = new Date().toISOString();

    const safePlayer: PartyPlayer = {
      ...player,
      name: sanitizeDisplayName(player.name),
    };

    if (!snap.exists()) {
      const newRoom: PartyRoom = {
        roomCode,
        hostId: safePlayer.uid,
        hostName: safePlayer.name,
        category: defaultCategory,
        status: "waiting",
        players: [safePlayer],
        createdAt: now,
        updatedAt: now,
      };
      await activeDeps.setDoc(roomRef, newRoom);
      return newRoom;
    }

    const existing = snap.data() as PartyRoom;
    const players = Array.isArray(existing.players) ? [...existing.players] : [];
    const idx = players.findIndex((p) => p.uid === safePlayer.uid);

    if (idx >= 0) {
      players[idx] = { ...players[idx], ...safePlayer };
    } else if (players.length < 50) {
      players.push(safePlayer);
    }

    await activeDeps.updateDoc(roomRef, {
      players,
      updatedAt: now,
    });

    return {
      ...existing,
      players,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribePartyRoom(
  roomCode: string,
  onUpdate: (room: PartyRoom | null) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!activeDeps.db || !activeDeps.isFirebaseConfigured) {
    return () => {};
  }
  const path = `partyRooms/${roomCode}`;
  const roomRef = activeDeps.doc(activeDeps.db, "partyRooms", roomCode);

  return activeDeps.onSnapshot(
    roomRef,
    (snap) => {
      onUpdate(snap.exists() ? (snap.data() as PartyRoom) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

export async function updatePartyRoomCategory(
  roomCode: string,
  category: CategoryId
): Promise<void> {
  if (!activeDeps.db || !activeDeps.isFirebaseConfigured) return;
  const path = `partyRooms/${roomCode}`;
  try {
    await activeDeps.updateDoc(activeDeps.doc(activeDeps.db, "partyRooms", roomCode), {
      category,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function startPartyRoomMatch(roomCode: string): Promise<void> {
  if (!activeDeps.db || !activeDeps.isFirebaseConfigured) return;
  const path = `partyRooms/${roomCode}`;
  try {
    await activeDeps.updateDoc(activeDeps.doc(activeDeps.db, "partyRooms", roomCode), {
      status: "started",
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leavePartyRoom(
  roomCode: string,
  uid: string
): Promise<void> {
  if (!activeDeps.db || !activeDeps.isFirebaseConfigured) return;
  const path = `partyRooms/${roomCode}`;
  const roomRef = activeDeps.doc(activeDeps.db, "partyRooms", roomCode);
  let op = OperationType.UPDATE;
  try {
    const snap = await activeDeps.getDoc(roomRef);
    if (!snap.exists()) return;
    const existing = snap.data() as PartyRoom;
    const remaining = (existing.players ?? []).filter((p) => p.uid !== uid);
    if (remaining.length === 0) {
      op = OperationType.DELETE;
      await activeDeps.deleteDoc(roomRef);
      return;
    }
    await activeDeps.updateDoc(roomRef, {
      players: remaining,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, op, path);
  }
}
