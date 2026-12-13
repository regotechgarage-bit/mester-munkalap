import { AuthApiError } from "@supabase/supabase-js";

export function getAuthErrorMessage(error: unknown) {
  if (error instanceof AuthApiError) {
    if (error.status === 400) return "Ellenőrizd az e-mail-címet és a jelszót.";
    if (error.status === 429) return "Túl sok próbálkozás. Várj egy kicsit, majd próbáld újra.";
    return error.message;
  }
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") return error.message;
  return "Ismeretlen hitelesítési hiba történt.";
}
