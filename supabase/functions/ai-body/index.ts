// Edge Function «ai-body»: оцінює обхвати й % жиру за двома фото (спереду і збоку) через Gemini.
// Фото НЕ зберігається ніде: приходить, іде до Gemini, відповідь повертається в телефон.
// Налаштування як у ai-food: Verify JWT = ВИМКНЕНО, секрет GEMINI_API_KEY (той самий), необов'язково GEMINI_MODEL.
// Ліміт запитів (3 на добу) рахує телефон (src/lib/bodyAi.js). Потрібен supabase-ai-abuse.sql лише через ai_ban_check (бани).
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false }
});
const KEY = Deno.env.get('GEMINI_API_KEY') || '';
const MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-flash-lite-latest';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const SYSTEM = `Ти — фахівець із антропометрії. За двома фото однієї людини (1-е — спереду, 2-е — збоку), її зростом, статтю і вагою оціни обхвати тіла в сантиметрах і відсоток жиру.
Масштаб бери зі зросту. Оцінюй лише те, що видно; якщо зону не видно або не можна оцінити — став 0.
Якщо на фото немає однієї людини в повний зріст — "ok": false.
"quality": "good", якщо поза, світло й відстань придатні, інакше "poor".
Зони: waist (талія на рівні пупка), hip (стегна, найширше місце), chest (груди), shoulders (обхват плечей), arm (плече, у розслабленому стані), thigh (стегно, верхня частина), calf (литка, найширше місце), bf (% жиру, одна цифра після коми). Відповідай ТІЛЬКИ JSON.`;

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    ok: { type: 'BOOLEAN' },
    quality: { type: 'STRING', enum: ['good', 'poor'] },
    waist: { type: 'NUMBER' },
    hip: { type: 'NUMBER' },
    chest: { type: 'NUMBER' },
    shoulders: { type: 'NUMBER' },
    arm: { type: 'NUMBER' },
    thigh: { type: 'NUMBER' },
    calf: { type: 'NUMBER' },
    bf: { type: 'NUMBER' }
  },
  required: ['ok', 'quality', 'waist', 'hip', 'chest', 'shoulders', 'arm', 'thigh', 'calf', 'bf']
};

async function gemini(front: string, side: string, info: string) {
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: 'user', parts: [{ text: info }, { inline_data: { mime_type: 'image/jpeg', data: front } }, { inline_data: { mime_type: 'image/jpeg', data: side } }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0.1 }
  });
  for (let i = 0; i < 3; i += 1) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
      body
    });
    if (r.ok) {
      const j = await r.json();
      const txt = j?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      try {
        return { data: JSON.parse(txt) };
      } catch {
        return { error: 'bad' };
      }
    }
    if (r.status === 429 || r.status === 503 || r.status === 500) {
      if (i < 2) await sleep(1500 * (i + 1));
      else return { error: 'busy' };
    } else {
      console.error('gemini', r.status, (await r.text()).slice(0, 300));
      return { error: 'failed' };
    }
  }
  return { error: 'busy' };
}

const clamp = (v: unknown, lo: number, hi: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n * 10) / 10 : 0;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!KEY) return json({ error: 'not_configured' });
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u } = await db.auth.getUser(token);
  if (!u || !u.user) return json({ error: 'auth' }, 401);
  let b: { front?: string; side?: string; height?: number; gender?: string; weight?: number; lang?: string } = {};
  try {
    b = await req.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const front = String(b.front || '');
  const side = String(b.side || '');
  const height = Number(b.height) || 0;
  if (!front || !side || height < 100 || height > 230) return json({ error: 'empty' }, 400);
  if (front.length > 1_400_000 || side.length > 1_400_000) return json({ error: 'too_big' }, 413);

  const { data: okf, error: okErr } = await db.rpc('feature_ok', { p_user: u.user.id, p_feature: 'ai_body' });
  if (!okErr && okf === false) return json({ error: 'no_access' });
  const { data: ban } = await db.rpc('ai_ban_check', { p_user: u.user.id });
  if (ban && ban.banned) return json({ error: 'banned', until: ban.until });

  const info = `Зріст ${Math.round(height)} см, стать ${b.gender === 'female' ? 'жіноча' : 'чоловіча'}${Number(b.weight) > 0 ? `, вага ${Math.round(Number(b.weight))} кг` : ''}.`;
  const res = await gemini(front, side, info);
  if (res.error || !res.data) return json(res.error === 'busy' ? { error: 'busy', retry_after: 15 } : { error: res.error || 'failed' });
  const d = res.data;
  if (!d.ok) return json({ error: 'no_person' });
  return json({
    ok: true,
    quality: d.quality === 'good' ? 'good' : 'poor',
    waist: clamp(d.waist, 40, 200), hip: clamp(d.hip, 50, 220), chest: clamp(d.chest, 50, 220), shoulders: clamp(d.shoulders, 70, 220),
    arm: clamp(d.arm, 15, 70), thigh: clamp(d.thigh, 30, 100), calf: clamp(d.calf, 20, 70), bf: clamp(d.bf, 3, 60)
  });
});
