import { createContext, use, useEffect, useState, type PropsWithChildren } from 'react';

import { supabase } from './supabase';

type User = { id: string; name: string };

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
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

// Demo mode lets you click through the app before Supabase exists. Never in release builds.
const demo = !supabase && __DEV__;

function requireClient() {
  if (!supabase) throw new Error('Supabase is not configured. See .env.example.');
  return supabase;
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));

  useEffect(() => {
    if (!supabase) return;
    // Fires once with the stored session, then on every change.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(
        session ? { id: session.user.id, name: session.user.user_metadata.display_name ?? 'friend' } : null,
      );
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const value: Auth = {
    user,
    loading,
    demo,
    async signIn(email, password) {
      if (demo) return setUser({ id: 'demo', name: 'Jamie' });
      const { error } = await requireClient().auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
    },
    async signUp(input) {
      if (demo) {
        setUser({ id: 'demo', name: input.name.trim() });
        return false;
      }
      const { data, error } = await requireClient().auth.signUp({
        email: input.email.trim(),
        password: input.password,
        options: {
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
    async signOut() {
      if (demo) return setUser(null);
      const { error } = await requireClient().auth.signOut();
      if (error) throw error;
    },
    async deleteAccount() {
      if (demo) return setUser(null);
      const client = requireClient();
      const { error } = await client.rpc('delete_my_account');
      if (error) throw error;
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
