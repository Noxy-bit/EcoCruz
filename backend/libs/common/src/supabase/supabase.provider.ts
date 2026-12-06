import { createClient } from "@supabase/supabase-js";

export const SupabaseClient = {
  provide: "SUPABASE_CLIENT",
  useFactory: () => {
    return createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_KEY!,
    );
  },
};