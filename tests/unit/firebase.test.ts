import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { INITIAL_COUNTRIES } from "../../src/lib/countries";
import {
  app,
  auth,
  db,
  type FirestoreErrorInfo,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from "../../src/lib/firebase";
import {
  __setFirestoreSyncDepsForTest,
  createOrJoinPartyRoom,
  type FirestoreSyncDeps,
  leavePartyRoom,
  loadCountriesFromFirestore,
  loadProfileFromFirestore,
  migrateLocalProfileIfNeeded,
  recordDailyEntryToFirestore,
  recordMatchToFirestore,
  startPartyRoomMatch,
  subscribePartyRoom,
  syncCountryToFirestore,
  syncProfileToFirestore,
  updatePartyRoomCategory,
} from "../../src/lib/firestore-sync";
import { DEFAULT_PROFILE } from "../../src/lib/storage";

describe("firebase.ts when unconfigured", () => {
  test("isFirebaseConfigured is false and app/auth/db are null when NEXT_PUBLIC_FIREBASE_* env vars are absent", () => {
    expect(isFirebaseConfigured).toBe(false);
    expect(app).toBeNull();
    expect(auth).toBeNull();
    expect(db).toBeNull();
  });

  test("OperationType exposes expected CRUD/query enum values", () => {
    expect(OperationType.CREATE).toBe("create");
    expect(OperationType.UPDATE).toBe("update");
    expect(OperationType.DELETE).toBe("delete");
    expect(OperationType.LIST).toBe("list");
    expect(OperationType.GET).toBe("get");
    expect(OperationType.WRITE).toBe("write");
  });

  test("handleFirestoreError throws JSON-formatted FirestoreErrorInfo", () => {
    const errSpy = spyOn(console, "error").mockImplementation(() => {});
    try {
      let caught: Error | null = null;
      try {
        handleFirestoreError(
          new Error("permission-denied"),
          OperationType.WRITE,
          "users/u1"
        );
      } catch (e) {
        caught = e as Error;
      }

      expect(caught).not.toBeNull();
      const parsed = JSON.parse(caught!.message) as FirestoreErrorInfo;
      expect(parsed.error).toBe("permission-denied");
      expect(parsed.operationType).toBe(OperationType.WRITE);
      expect(parsed.path).toBe("users/u1");
      expect(parsed.authInfo).toBeDefined();
      expect(parsed.authInfo.providerInfo).toEqual([]);
      expect(errSpy).toHaveBeenCalledTimes(1);
    } finally {
      errSpy.mockRestore();
    }
  });
});

describe("firestore-sync.ts graceful fallback when unconfigured", () => {
  test("migrateLocalProfileIfNeeded returns local profile without throwing", async () => {
    const profile = await migrateLocalProfileIfNeeded("u1", "Test Player");
    expect(profile).toEqual(DEFAULT_PROFILE);
  });

  test("loadProfileFromFirestore returns null", async () => {
    await expect(loadProfileFromFirestore("u1")).resolves.toBeNull();
  });

  test("syncProfileToFirestore resolves cleanly", async () => {
    await expect(
      syncProfileToFirestore("u1", DEFAULT_PROFILE)
    ).resolves.toBeUndefined();
  });

  test("syncCountryToFirestore resolves cleanly", async () => {
    await expect(
      syncCountryToFirestore(INITIAL_COUNTRIES[0], 1)
    ).resolves.toBeUndefined();
  });

  test("loadCountriesFromFirestore returns null", async () => {
    await expect(loadCountriesFromFirestore()).resolves.toBeNull();
  });

  test("recordMatchToFirestore resolves cleanly", async () => {
    await expect(
      recordMatchToFirestore("u1", {
        id: "m-1",
        ownerId: "u1",
        opponentName: "Bot",
        opponentCountry: "JP",
        myScore: 4,
        oppScore: 2,
        result: "win",
        mode: "mixed",
        eloDelta: 16,
        playedAt: new Date().toISOString(),
      })
    ).resolves.toBeUndefined();
  });

  test("recordDailyEntryToFirestore resolves cleanly", async () => {
    await expect(
      recordDailyEntryToFirestore("u1", "2026-12-20", {
        uid: "u1",
        dateStr: "2026-12-20",
        score: 4,
        grid: ["hit", "hit", "hit", "hit", "miss"],
        countryCode: "IN",
        completedAt: new Date().toISOString(),
      })
    ).resolves.toBeUndefined();
  });

  test("createOrJoinPartyRoom returns null", async () => {
    await expect(
      createOrJoinPartyRoom({
        roomCode: "ROOM1",
        player: {
          uid: "u1",
          name: "Player 1",
          countryCode: "IN",
          flag: "🇮🇳",
          countryName: "India",
          ready: true,
          joinedAt: new Date().toISOString(),
        },
        defaultCategory: "mixed",
      })
    ).resolves.toBeNull();
  });

  test("subscribePartyRoom returns a no-op unsubscribe function", () => {
    const unsub = subscribePartyRoom("ROOM1", () => {});
    expect(typeof unsub).toBe("function");
    expect(() => unsub()).not.toThrow();
  });

  test("updatePartyRoomCategory, startPartyRoomMatch, and leavePartyRoom resolve cleanly", async () => {
    await expect(
      updatePartyRoomCategory("ROOM1", "logic")
    ).resolves.toBeUndefined();
    await expect(startPartyRoomMatch("ROOM1")).resolves.toBeUndefined();
    await expect(leavePartyRoom("ROOM1", "u1")).resolves.toBeUndefined();
  });
});

describe("firestore-sync.ts configured db paths (mocked Firestore)", () => {
  const store = new Map<string, Record<string, unknown>>();
  let deleteCalls: string[] = [];
  let updateCalls: Array<{ path: string; data: Record<string, unknown> }> = [];
  let setCalls: Array<{ path: string; data: Record<string, unknown> }> = [];

  beforeEach(() => {
    store.clear();
    deleteCalls = [];
    updateCalls = [];
    setCalls = [];

    const fakeDb = { __mockDb: true } as unknown as FirestoreSyncDeps["db"];
    const makeRef = (_db: unknown, ...segments: string[]) =>
      ({ path: segments.join("/") }) as unknown as ReturnType<
        FirestoreSyncDeps["doc"]
      >;

    __setFirestoreSyncDepsForTest({
      db: fakeDb,
      isFirebaseConfigured: true,
      collection: ((_db: unknown, name: string) => ({
        path: name,
      })) as unknown as FirestoreSyncDeps["collection"],
      doc: makeRef as unknown as FirestoreSyncDeps["doc"],
      getDoc: (async (ref: { path: string }) => ({
        exists: () => store.has(ref.path),
        data: () => store.get(ref.path),
      })) as unknown as FirestoreSyncDeps["getDoc"],
      getDocs: (async () => ({
        empty: true,
        forEach: () => {},
      })) as unknown as FirestoreSyncDeps["getDocs"],
      setDoc: (async (ref: { path: string }, data: Record<string, unknown>) => {
        setCalls.push({ path: ref.path, data });
        store.set(ref.path, data);
      }) as unknown as FirestoreSyncDeps["setDoc"],
      updateDoc: (async (ref: { path: string }, data: Record<string, unknown>) => {
        updateCalls.push({ path: ref.path, data });
        const prev = store.get(ref.path) ?? {};
        store.set(ref.path, { ...prev, ...data });
      }) as unknown as FirestoreSyncDeps["updateDoc"],
      deleteDoc: (async (ref: { path: string }) => {
        deleteCalls.push(ref.path);
        store.delete(ref.path);
      }) as unknown as FirestoreSyncDeps["deleteDoc"],
      runTransaction: (async (
        _db: unknown,
        fn: (tx: {
          get: (ref: { path: string }) => Promise<{
            exists: () => boolean;
            data: () => Record<string, unknown> | undefined;
          }>;
          set: (ref: { path: string }, data: Record<string, unknown>) => void;
          update: (ref: { path: string }, data: Record<string, unknown>) => void;
        }) => Promise<void>
      ) => {
        await fn({
          get: async (ref) => ({
            exists: () => store.has(ref.path),
            data: () => store.get(ref.path),
          }),
          set: (ref, data) => {
            setCalls.push({ path: ref.path, data });
            store.set(ref.path, data);
          },
          update: (ref, data) => {
            updateCalls.push({ path: ref.path, data });
            const prev = store.get(ref.path) ?? {};
            store.set(ref.path, { ...prev, ...data });
          },
        });
      }) as unknown as FirestoreSyncDeps["runTransaction"],
      onSnapshot: (() => () => {}) as unknown as FirestoreSyncDeps["onSnapshot"],
    });
  });

  afterEach(() => {
    __setFirestoreSyncDepsForTest(null);
  });

  test("migrateLocalProfileIfNeeded truncates >60 char displayName on create", async () => {
    const longName = "A".repeat(85);
    const profile = await migrateLocalProfileIfNeeded("u1", longName);
    expect(profile.name).toBe("A".repeat(60));
    expect(profile.name.length).toBe(60);
    expect(store.get("users/u1")?.name).toBe("A".repeat(60));
  });

  test("syncCountryToFirestore creates missing country and clamps delta/floor on update", async () => {
    const country = { ...INITIAL_COUNTRIES[0], h2h: { ...INITIAL_COUNTRIES[0].h2h } };
    await syncCountryToFirestore(country, 1);
    expect(store.get(`countries/${country.code}`)).toBeDefined();
    expect(setCalls.length).toBe(1);

    store.set(`countries/${country.code}`, {
      ...country,
      rawElo: 1201,
      games: 100,
    });

    // Delta -10 should clamp to -2 -> 1201 - 2 = 1199 -> floored at 1200
    await syncCountryToFirestore(country, -10);
    const updated = store.get(`countries/${country.code}`)!;
    expect(updated.rawElo).toBe(1200);
    expect(updated.games).toBe(101);

    // Delta +10 should clamp to +2 -> 1200 + 2 = 1202
    await syncCountryToFirestore(country, 10);
    expect(store.get(`countries/${country.code}`)!.rawElo).toBe(1202);
    expect(store.get(`countries/${country.code}`)!.games).toBe(102);
  });

  test("createOrJoinPartyRoom truncates hostName/player.name to 60 chars and enforces 50-player cap", async () => {
    const longName = "B".repeat(75);
    const created = await createOrJoinPartyRoom({
      roomCode: "ROOM99",
      player: {
        uid: "u1",
        name: longName,
        countryCode: "IN",
        flag: "🇮🇳",
        countryName: "India",
        ready: true,
        joinedAt: "2026-12-20T00:00:00.000Z",
      },
      defaultCategory: "logic",
    });

    expect(created).not.toBeNull();
    expect(created!.hostName).toBe("B".repeat(60));
    expect(created!.players[0].name).toBe("B".repeat(60));

    // Fill room to 50 players
    const fullPlayers = Array.from({ length: 50 }, (_, i) => ({
      uid: `p-${i}`,
      name: `Player ${i}`,
      countryCode: "US",
      flag: "🇺🇸",
      countryName: "United States",
      ready: true,
      joinedAt: "2026-12-20T00:00:00.000Z",
    }));
    store.set("partyRooms/FULL50", {
      roomCode: "FULL50",
      hostId: "p-0",
      hostName: "Player 0",
      category: "mixed",
      status: "waiting",
      players: fullPlayers,
      createdAt: "2026-12-20T00:00:00.000Z",
      updatedAt: "2026-12-20T00:00:00.000Z",
    });

    const afterCap = await createOrJoinPartyRoom({
      roomCode: "FULL50",
      player: {
        uid: "p-51",
        name: "   ",
        countryCode: "JP",
        flag: "🇯🇵",
        countryName: "Japan",
        ready: true,
        joinedAt: "2026-12-20T00:00:00.000Z",
      },
    });
    expect(afterCap!.players).toHaveLength(50);
  });

  test("leavePartyRoom updates remaining players and deletes room when last player leaves", async () => {
    store.set("partyRooms/ROOM2", {
      roomCode: "ROOM2",
      hostId: "u1",
      hostName: "Host",
      category: "mixed",
      status: "waiting",
      players: [
        {
          uid: "u1",
          name: "Host",
          countryCode: "IN",
          flag: "🇮🇳",
          countryName: "India",
          ready: true,
          joinedAt: "2026-12-20T00:00:00.000Z",
        },
        {
          uid: "u2",
          name: "Guest",
          countryCode: "JP",
          flag: "🇯🇵",
          countryName: "Japan",
          ready: true,
          joinedAt: "2026-12-20T00:00:00.000Z",
        },
      ],
      createdAt: "2026-12-20T00:00:00.000Z",
      updatedAt: "2026-12-20T00:00:00.000Z",
    });

    await leavePartyRoom("ROOM2", "u1");
    expect(updateCalls).toHaveLength(1);
    expect(deleteCalls).toHaveLength(0);
    expect((store.get("partyRooms/ROOM2")!.players as unknown[])).toHaveLength(1);

    await leavePartyRoom("ROOM2", "u2");
    expect(deleteCalls).toEqual(["partyRooms/ROOM2"]);
    expect(store.has("partyRooms/ROOM2")).toBe(false);
  });
});
