import { AuthApiError } from "@supabase/supabase-js";

export function getAuthErrorMessage(error: unknown) {
  if (error instanceof AuthApiError) {
    if (error.status === 400) return "Ellenőrizd az e-mail-címet és a jelszót.";
    if (error.status === 429) return "Túl sok próbálkozás. Várj egy kicsit, majd próbáld újra.";
    return error.message;
  }
  return error instanceof Error ? error.message : "Ismeretlen hitelesítési hiba történt.";
}
