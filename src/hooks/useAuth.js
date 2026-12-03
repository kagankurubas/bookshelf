import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabaseClient';
import { clearUserDataCache, syncUserDataCacheOwner } from '../lib/userDataCache';
import { removeBooksOwnedByOthers } from '../lib/offlineBookQueue';
import { isDemoUser } from '../lib/demoMode';

export function useAuth() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession);
      // Cached REST reads must not outlive the session on a shared device.
      // The offline queue is different: SIGNED_OUT also fires for an expired
      // session, so the queue is only cleared by the sign-out button; here a
      // different user signing in drops the previous owner's records.
      if (event === 'SIGNED_OUT') {
        clearUserDataCache();
      } else if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && newSession?.user) {
        syncUserDataCacheOwner(newSession.user.id);
        // A demo visitor must not cost a regular user the unsent books they
        // left behind; the demo session never reads or syncs them.
        if (!isDemoUser(newSession.user)) {
          removeBooksOwnedByOthers(newSession.user.id).catch((err) => console.error(err));
        }
      }
    });

    return () => subscription.subscription.unsubscribe();
  }, []);

  const signUp = useCallback(async (email, password) => {
    // If we don't pass a redirect explicitly, Supabase falls back to the
    // Site URL in the Dashboard, which can be inconsistent between prod/dev
    // and send the user to a 404. window.location.origin is always correct
    // for the current environment (localhost, Netlify).
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/` },
    });
    if (error) throw error;
    return data;
  }, []);

  const signIn = useCallback(async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  }, []);

  // The demo account is shared: a global sign-out would end every visitor's
  // session, so it only signs this browser out.
  const signOut = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const { error } = isDemoUser(data.session?.user)
      ? await supabase.auth.signOut({ scope: 'local' })
      : await supabase.auth.signOut();
    if (error) throw error;
  }, []);

  return {
    session,
    user: session?.user ?? null,
    isDemo: isDemoUser(session?.user),
    loading,
    signUp,
    signIn,
    signOut,
  };
}
