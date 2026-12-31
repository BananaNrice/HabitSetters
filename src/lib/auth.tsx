import * as Linking from 'expo-linking';
import { createContext, use, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { Alert } from 'react-native';

import { isNetworkError, LINK_OFFLINE_MESSAGE, LINK_USED_MESSAGE, retryOnNetwork } from './auth-errors';
import { parseAuthLink } from './auth-link';

import { clearMemberData } from './store';
import { forgetPushToken } from './notifications';
import { myChatFilePaths } from './chat';
import { removeChatFiles, removeChatFolder } from './chat-files';
import { deleteAllPhotos } from './photos';
import { sessionStorageKey, storedUser } from './stored-session';
import { supabase } from './supabase';

/** saved: signed in from the session saved on the phone, until Supabase confirms it over the network. */
type User = { id: string; name: string; saved?: boolean };

export type SignUpInput = {
  name: string;
  email: string;
  password: string;
  dateOfBirth: string; // YYYY-MM-DD
  marketing: boolean;
};

type Auth = {
  user: User | null;
  loading: boolean;
  demo: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  /** Resolves to true when the member must confirm their email before logging in. */
  signUp: (input: SignUpInput) => Promise<boolean>;
  /** True when the session ended without the member logging out. */
  expired: boolean;
  clearExpired: () => void;
  /** Emails a link to choose a new password. Says nothing about whether the email has an account. */
  resetPassword: (email: string) => Promise<void>;
  /** True after a reset-password link opened the app: the person chooses a new password before anything else. */
  recovering: boolean;
  /** Ends the reset, after the new password is saved. */
  finishRecovery: () => void;
  signOut: () => Promise<void>;
  changePassword: (password: string) => Promise<void>;
  deleteAccount: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

// Demo mode lets you click through the app before Supabase exists. Never in release builds,
// except the shareable browser preview, which is built with EXPO_PUBLIC_PREVIEW=1 (see README).
const demo = !supabase && (__DEV__ || process.env.EXPO_PUBLIC_PREVIEW === '1');

// Keeps the demo user signed in between restarts.
const DEMO_USER = 'demo-user';

// How long the app waits for Supabase's first answer about the session before it opens
// with the session saved on the phone.
const SESSION_WAIT_MS = 6000;

/** The member signed in on this phone, read from the saved session with no network. */
function savedUser(): User | null {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!supabase || !url) return null;
  try {
    const found = storedUser(localStorage.getItem(sessionStorageKey(url)));
    return found ? { ...found, saved: true } : null;
  } catch {
    return null;
  }
}

function readDemoUser(): User | null {
  const name = demo ? localStorage.getItem(DEMO_USER) : null;
  return name ? { id: 'demo', name } : null;
}

function requireClient() {
  if (!supabase) throw new Error('Supabase is not configured. See .env.example.');
  return supabase;
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(readDemoUser);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [expired, setExpired] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const signedIn = useRef(false);
  const leaving = useRef(false);

  useEffect(() => {
    if (!supabase) return;
    let answered = false;
    // With no connection, Supabase can take a long time to answer. Open with the saved session
    // instead of keeping the member on the splash screen.
    const wait = setTimeout(() => {
      if (answered) return;
      const saved = savedUser();
      signedIn.current = Boolean(saved);
      setUser(saved);
      setLoading(false);
    }, SESSION_WAIT_MS);
    // Fires once with the stored session, then on every change.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      answered = true;
      clearTimeout(wait);
      // Signed out by the server or an expired token, not by the member.
      if (event === 'SIGNED_OUT' && signedIn.current && !leaving.current) setExpired(true);
      // No session at start can just mean the token could not be refreshed without a connection.
      // The saved session is still on the phone and refreshes once the connection is back.
      const fallback = !session && event === 'INITIAL_SESSION' ? savedUser() : null;
      signedIn.current = Boolean(session ?? fallback);
      if (session) {
        leaving.current = false;
        setExpired(false);
      }
      setUser(
        session ? { id: session.user.id, name: session.user.user_metadata.display_name ?? 'friend' } : fallback,
      );
      setLoading(false);
    });
    return () => {
      clearTimeout(wait);
      data.subscription.unsubscribe();
    };
  }, []);

  // Links in Supabase emails (reset password, confirm email) open the app with the session in the
  // link. Without this the link only shows a blank page.
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const handled = new Set<string>();
    const open = async (url: string | null) => {
      if (!url || handled.has(url)) return;
      const link = parseAuthLink(url);
      if (link.kind === 'none') return;
      handled.add(url);
      if (link.kind === 'error') {
        Alert.alert('This link can’t be used', link.message);
        return;
      }
      // Set first, so the app goes straight to the new-password screen once the session is in.
      if (link.type === 'recovery') setRecovering(true);
      const finish = async () => {
        // The link's one-time code was already spent when the browser opened it, so this is the
        // only chance to sign in with it. A phone that has just woken the app often has no
        // connection for a moment, so try a few times before giving up.
        const { error } = await retryOnNetwork(async (): Promise<{ error: unknown }> => {
          try {
            return await client.auth.setSession({ access_token: link.accessToken, refresh_token: link.refreshToken });
          } catch (e) {
            return { error: e };
          }
        });
        if (!error) return;
        if (isNetworkError(error)) {
          Alert.alert('No connection', LINK_OFFLINE_MESSAGE, [
            { text: 'Cancel', style: 'cancel', onPress: () => setRecovering(false) },
            { text: 'Try again', onPress: () => void finish() },
          ]);
          return;
        }
        setRecovering(false);
        Alert.alert('This link can’t be used', LINK_USED_MESSAGE);
      };
      await finish();
    };
    Linking.getInitialURL().then(open).catch(() => undefined);
    const sub = Linking.addEventListener('url', ({ url }) => void open(url));
    return () => sub.remove();
  }, []);

  function startDemo(name: string) {
    localStorage.setItem(DEMO_USER, name);
    setUser({ id: 'demo', name });
  }

  function endDemo() {
    localStorage.removeItem(DEMO_USER);
    setUser(null);
  }

  const value: Auth = {
    user,
    loading,
    demo,
    expired,
    clearExpired: () => setExpired(false),
    recovering,
    finishRecovery: () => setRecovering(false),
    async signIn(email, password) {
      if (demo) return startDemo('Jamie');
      const { error } = await requireClient().auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
    },
    async signUp(input) {
      if (demo) {
        startDemo(input.name.trim());
        return false;
      }
      const { data, error } = await requireClient().auth.signUp({
        email: input.email.trim(),
        password: input.password,
        options: {
          // The confirmation link opens the app and signs the person in.
          emailRedirectTo: Linking.createURL('/'),
          data: {
            display_name: input.name.trim(),
            date_of_birth: input.dateOfBirth,
            accepted_terms: true,
            marketing: input.marketing,
          },
        },
      });
      if (error) throw error;
      return !data.session;
    },
    async resetPassword(email) {
      if (demo) return;
      // The link opens the app on the screen to choose a new password. This address must be in
      // Supabase's Redirect URLs (Authentication, URL Configuration), or Supabase sends people to
      // the Site URL instead.
      const { error } = await requireClient().auth.resetPasswordForEmail(email.trim(), { redirectTo: Linking.createURL('reset-password') });
      if (error) throw error;
    },
    async signOut() {
      if (demo) return endDemo();
      leaving.current = true;
      setRecovering(false);
      await forgetPushToken(requireClient());
      const { error } = await requireClient().auth.signOut();
      if (error) throw error;
    },
    async changePassword(password) {
      if (demo) return;
      const { error } = await requireClient().auth.updateUser({ password });
      if (error) throw error;
    },
    async deleteAccount() {
      if (demo) {
        clearMemberData('demo');
        return endDemo();
      }
      const client = requireClient();
      // Photo and chat files are not removed with the account row, so delete them first. The chats
      // go with the account, so the files in them go too, including ones the other person sent.
      if (user) {
        await deleteAllPhotos(client, user.id);
        await removeChatFiles(client, await myChatFilePaths(client, user.id));
        await removeChatFolder(client, user.id);
      }
      const { error } = await client.rpc('delete_my_account');
      if (error) throw error;
      if (user) clearMemberData(user.id);
      leaving.current = true;
      await client.auth.signOut({ scope: 'local' });
    },
  };

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const auth = use(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside AuthProvider');
  return auth;
}
