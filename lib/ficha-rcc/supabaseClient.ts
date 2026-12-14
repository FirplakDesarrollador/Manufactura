// RRC (Respuesta Rápida Calidad) usa el MISMO proyecto de Supabase y la MISMA sesión que el resto de la app.
// Antes este archivo creaba un segundo cliente (otra instancia de GoTrueClient): aunque apuntaba al mismo proyecto,
// no compartía el login de la app principal y mandaba a /login, además de causar el aviso "Multiple GoTrueClient
// instances". Ahora reexporta el cliente principal para que haya una sola instancia y una sola sesión.
export { supabase } from '@/lib/supabase';
