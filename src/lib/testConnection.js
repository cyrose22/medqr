
import { supabase } from "./supabase";

export async function testSupabaseConnection() {
  try {
    const { error } = await supabase.auth.getSession();

    if (error) {
      console.error("Supabase connection error:", error.message);
      return;
    }

    console.log("Supabase client initialized and Auth request completed.");
  } catch (error) {
    console.error("Supabase connection failed:", error.message);
  }
}
