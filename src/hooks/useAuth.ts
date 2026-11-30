import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { User } from '@supabase/supabase-js';

/** Sesión del usuario: indica quién ha iniciado sesión y permite entrar, registrarse y salir. */
export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (cancelled) return;
        setUser(session?.user ?? null);
        setLoading(false);
      },
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return;
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
    };
  }, []);

  /** Inicia sesión con email y contraseña. Devuelve el error, o null si fue bien. */
  const signInWithEmail = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error;
  };

  /** Crea una cuenta nueva con email y contraseña. Devuelve el error, o null si fue bien. */
  const signUpWithEmail = async (email: string, password: string) => {
    const { error } = await supabase.auth.signUp({ email, password });
    return error;
  };

  /** Inicia sesión con Google y vuelve a la app al terminar. */
  const signInWithGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });
    return error;
  };

  /** Cierra la sesión. */
  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const isAnonymous = user?.is_anonymous === true;

  return { user, loading, isAnonymous, signInWithEmail, signUpWithEmail, signInWithGoogle, signOut };
}
