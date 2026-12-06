// Edge Function «ai-food»: розпізнає їжу за текстом і/або фото через Gemini та повертає ккал і БЖВ.
// Ключ Gemini лежить ТІЛЬКИ тут, у Secrets (Supabase -> Edge Functions -> Secrets), у телефон не потрапляє.
// Налаштування: Verify JWT = ВИМКНЕНО (як у push і line-login; вхід користувача функція перевіряє сама нижче); секрет GEMINI_API_KEY;
// необов'язково: GEMINI_MODEL (за замовчуванням gemini-flash-lite-latest). Ліміт запитів на годину рахує телефон (src/lib/ai.js), база для цього не потрібна.
// Потрібен SQL supabase-ai.sql (ліміти).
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

const SYSTEM = `Ти — дієтолог. За описом і/або фото страви оціни калорійність і БЖВ усієї порції, яку з'їла людина.
Якщо вказано вагу чи кількість — використай її; якщо ні — візьми типову порцію. Відповідай ТІЛЬКИ JSON.
Поле "name" — коротка назва страви мовою користувача. Якщо на вході немає їжі — поверни "ok": false.
Значення цілі: kcal, protein, fat, carbs (грами). "fiber" — клітковина в грамах (одна цифра після коми). "nova": 1 — цілісна або мінімально оброблена їжа (овочі, фрукти, крупи, м'ясо, риба, яйця), 2 — помірно оброблена (хліб, сир, консерви, соуси, олія), 3 — ультрапереоброблена (снеки, солодощі, ковбаси, фастфуд, солодкі напої, готові суміші). Для змішаної страви обери клас, що переважає за калоріями.
Якщо це напій — у "drink" вкажи тип (water, tea, coffee, juice, milk, soda, isotonic, beer, wine; інше — найближчий тип) і в "ml" — об'єм у мілілітрах (якщо не вказано — типовий: чашка 250, склянка 250, банка 330, пляшка 500). Для їжі "drink":"none", "ml":0. Чиста вода має kcal 0.
Якщо в запиті є блок "Масштаб": фото зроблене зверху; діаметр посуду відомий, і це головна опора для оцінки розміру порції (порівняй площу їжі з площею посуду, врахуй висоту гори їжі). Якщо вказана банківська картка (85,6×54 мм) — знайди її в кадрі й скористайся нею як другою міркою; у "card_found" поверни true, якщо картку справді видно. "grams" — оцінена вага всієї порції в грамах (для напою — мл).`;

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    ok: { type: 'BOOLEAN' },
    name: { type: 'STRING' },
    kcal: { type: 'INTEGER' },
    protein: { type: 'INTEGER' },
    fat: { type: 'INTEGER' },
    carbs: { type: 'INTEGER' },
    fiber: { type: 'NUMBER' },
    nova: { type: 'INTEGER' },
    drink: { type: 'STRING', enum: ['none', 'water', 'tea', 'coffee', 'juice', 'milk', 'soda', 'isotonic', 'beer', 'wine'] },
    ml: { type: 'INTEGER' },
    grams: { type: 'INTEGER' },
    card_found: { type: 'BOOLEAN' }
  },
  required: ['ok', 'name', 'kcal', 'protein', 'fat', 'carbs', 'fiber', 'nova', 'drink', 'ml', 'grams', 'card_found']
};

type Ctx = { plate_cm?: number; plate_name?: string; card?: boolean; adj?: number };
function scaleBlock(c: Ctx | undefined) {
  if (!c || (!c.plate_cm && !c.card)) return '';
  let s = '\nМасштаб: фото зверху.';
  if (c.plate_cm) {
    const cm = Math.max(8, Math.min(50, Number(c.plate_cm) || 0));
    s += ` Посуд "${String(c.plate_name || '').slice(0, 30)}" діаметром ${cm} см.`;
  } else {
    s += ' Діаметр посуду невідомий (може бути прямокутний): орієнтуйся лише на картку.';
  }
  if (c.card) s += ' Поруч на столі лежить банківська картка 85,6×54 мм для масштабу: виміряй по ній розмір страви.';
  const a = Math.round(Number(c.adj) || 0);
  if (a && Math.abs(a) <= 50) s += ` Ця людина зазвичай коригує твою оцінку для цього посуду на ${a > 0 ? '+' : ''}${a}%.`;
  return s;
}

async function gemini(text: string, image: string, mime: string, lang: string, ctx?: Ctx) {
  const parts: unknown[] = [{ text: `Мова відповіді: ${lang}.\n${text || 'Оціни страву на фото.'}${scaleBlock(ctx)}` }];
  if (image) parts.push({ inline_data: { mime_type: mime, data: image } });
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: 'user', parts }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0.2 }
  });
  // при 429/503 кілька спроб із паузою; якщо не вийшло — «зайнято», телефон повторить сам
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!KEY) return json({ error: 'not_configured' });
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u } = await db.auth.getUser(token);
  if (!u || !u.user) return json({ error: 'auth' }, 401);
  let b: { text?: string; image?: string; mime?: string; lang?: string; ctx?: Ctx } = {};
  try {
    b = await req.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const text = String(b.text || '').slice(0, 500);
  const image = String(b.image || '');
  if (!text.trim() && !image) return json({ error: 'empty' }, 400);
  if (image.length > 1_400_000) return json({ error: 'too_big' }, 413);

  const { data: okf, error: okErr } = await db.rpc('feature_ok', { p_user: u.user.id, p_feature: 'ai_food' });
  if (!okErr && okf === false) return json({ error: 'no_access' });
  const { data: ban } = await db.rpc('ai_ban_check', { p_user: u.user.id });
  if (ban && ban.banned) return json({ error: 'banned', until: ban.until });

  const res = await gemini(text, image, String(b.mime || 'image/jpeg'), String(b.lang || 'uk'), b.ctx);
  if (res.error || !res.data) {
    return json(res.error === 'busy' ? { error: 'busy', retry_after: 15 } : { error: res.error || 'failed' });
  }
  const d = res.data;
  if (!d.ok) {
    // «не їжа»: талон не повертаємо, рахуємо порушення (1-й — попередження, далі бани)
    const { data: st } = await db.rpc('ai_strike', { p_user: u.user.id });
    return json({ error: 'no_food', strike: st ? st.n : 1, until: st ? st.until : null });
  }
  return json({ ok: true, grams: Math.max(0, Math.min(3000, d.grams | 0)), card_found: !!d.card_found, name: String(d.name || ''), kcal: d.kcal | 0, protein: d.protein | 0, fat: d.fat | 0, carbs: d.carbs | 0, fiber: Math.max(0, Math.min(150, Math.round((Number(d.fiber) || 0) * 10) / 10)), nova: d.nova === 1 || d.nova === 2 || d.nova === 3 ? d.nova : 0, drink: d.drink && d.drink !== 'none' ? String(d.drink) : '', ml: d.drink && d.drink !== 'none' ? Math.min(2000, Math.max(0, d.ml | 0)) : 0 });
});
