import { createClient } from '@supabase/supabase-js';

// Cliente público (rol anon) del proyecto de Talento Humano.
// La URL y la anon key viven en variables de entorno; no van en el código.
const supabaseUrl = process.env.NEXT_PUBLIC_TALENTO_HUMANO_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_TALENTO_HUMANO_ANON_KEY || '';

if (!supabaseUrl || !supabaseAnonKey) {
  if (process.env.NODE_ENV === 'production') {
    console.warn('Warning: faltan NEXT_PUBLIC_TALENTO_HUMANO_URL o NEXT_PUBLIC_TALENTO_HUMANO_ANON_KEY.');
  }
}

export const supabaseTH = createClient(
  supabaseUrl || 'https://placeholder-url.supabase.co',
  supabaseAnonKey || 'placeholder-key'
);
