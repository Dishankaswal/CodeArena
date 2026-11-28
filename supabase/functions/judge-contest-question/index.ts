import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.78.0'
import { handleJudgeRequest } from './handler.js'

Deno.serve(request => handleJudgeRequest(request, {
  createClient,
  supabaseUrl: Deno.env.get('SUPABASE_URL'),
  anonKey: Deno.env.get('SUPABASE_ANON_KEY'),
  secretKey: Deno.env.get('JUDGE_SUPABASE_SECRET_KEY'),
  executorUrl: Deno.env.get('JUDGE_EXECUTOR_URL'),
  executorToken: Deno.env.get('JUDGE_EXECUTOR_TOKEN'),
}))
