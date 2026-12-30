export async function onRequestGet({ env }) {
  const SUPABASE_URL = env.SUPABASE_URL;
  const SUPABASE_KEY = env.SUPABASE_ANON_KEY;

  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return Response.json(
      { ok: false, error: "服务器配置不完整" },
      { status: 500 }
    );
  }

  try {
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/items?select=id,title,description,category,external_url,cover_path,created_at&status=eq.published&order=created_at.desc`,
      {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`
        }
      }
    );

    if (!response.ok) {
      return Response.json(
        { ok: false, error: "读取归档内容失败" },
        { status: 502 }
      );
    }

    const items = await response.json();

    return Response.json(
      { ok: true, items },
      {
        headers: {
          "Cache-Control": "public, max-age=60"
        }
      }
    );

  } catch (error) {
    return Response.json(
      { ok: false, error: "服务器暂时无法读取内容" },
      { status: 500 }
    );
  }
}
