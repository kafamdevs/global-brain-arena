"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  User,
} from "firebase/auth";
import { auth, isFirebaseConfigured } from "@/lib/firebase";
import { migrateLocalProfileIfNeeded } from "@/lib/firestore-sync";

export interface FirebaseContextValue {
  user: User | null;
  authLoading: boolean;
  isConfigured: boolean;
  authError: string | null;
  isEmbeddedIframe: boolean;
  standaloneUrl: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  authLoading: false,
  isConfigured: false,
  authError: null,
  isEmbeddedIframe: false,
  standaloneUrl: null,
  signInWithGoogle: async () => {},
  signOut: async () => {},
  clearAuthError: () => {},
});

const POPUP_FALLBACK_CODES = new Set([
  "auth/popup-blocked",
  "auth/popup-closed-by-user",
  "auth/cancelled-popup-request",
  "auth/unauthorized-domain",
]);

export function FirebaseProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isEmbeddedIframe, setIsEmbeddedIframe] = useState<boolean>(false);
  const [standaloneUrl, setStandaloneUrl] = useState<string | null>(null);
  const migratedUidRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      setIsEmbeddedIframe(window.self !== window.top);
    } catch {
      setIsEmbeddedIframe(true);
    }
    const url = new URL(window.location.href);
    if (url.hostname === "127.0.0.1") {
      url.hostname = "localhost";
    }
    setStandaloneUrl(url.toString());
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);

      if (nextUser) {
        if (migratedUidRef.current !== nextUser.uid) {
          migratedUidRef.current = nextUser.uid;
          try {
            await migrateLocalProfileIfNeeded(
              nextUser.uid,
              nextUser.displayName
            );
          } catch (err) {
            console.error("Profile migration error:", err);
          }
        }
      } else {
        migratedUidRef.current = null;
      }
    });

    return () => unsubscribe();
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);

    if (!isFirebaseConfigured || !auth) {
      setAuthError("Firebase project provisioning pending ToS acceptance");
      return;
    }

    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.hostname === "127.0.0.1") {
        url.hostname = "localhost";
        window.location.replace(url.toString());
        return;
      }
      setStandaloneUrl(url.toString());
    }

    if (isEmbeddedIframe) {
      setAuthError(
        "Sign-in popups may be blocked inside embedded previews. Open in a standalone browser tab to sign in."
      );
      return;
    }

    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error: unknown) {
      const code =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        typeof (error as { code?: unknown }).code === "string"
          ? (error as { code: string }).code
          : "";

      if (POPUP_FALLBACK_CODES.has(code)) {
        setAuthError(
          "Google sign-in popup was blocked or closed. Open in a standalone browser tab to sign in."
        );
      } else {
        setAuthError(
          error instanceof Error ? error.message : "Failed to sign in with Google."
        );
      }
    }
  }, [isEmbeddedIframe]);

  const signOut = useCallback(async () => {
    setAuthError(null);
    if (!isFirebaseConfigured || !auth) return;
    try {
      await firebaseSignOut(auth);
    } catch (error: unknown) {
      setAuthError(
        error instanceof Error ? error.message : "Failed to sign out."
      );
    }
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authLoading,
        isConfigured: isFirebaseConfigured,
        authError,
        isEmbeddedIframe,
        standaloneUrl,
        signInWithGoogle,
        signOut,
        clearAuthError,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase(): FirebaseContextValue {
  return useContext(FirebaseContext);
}
