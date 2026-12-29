const SUPABASE_URL = "https://wltkdgllwypvdnsvrdmu.supabase.co";
const SUPABASE_KEY = "sb_publishable_3opHBq7faUEklfrHD56JxQ_M6hMIzDY";

export async function onRequestPost({ request }) {
  try {
    const cookie = request.headers.get("Cookie") || "";
    const token = cookie.match(/(?:^|;\s*)admin_access=([^;]+)/)?.[1];

    if (!token) {
      return Response.json({ error: "请先登录" }, { status: 401 });
    }

    const userResponse = await fetch(
      `${SUPABASE_URL}/auth/v1/user`,
      {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`
        }
      }
    );

    if (!userResponse.ok) {
      return Response.json({ error: "登录已失效" }, { status: 401 });
    }

    const adminResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/rpc/is_archive_admin`,
      {
        method: "POST",
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: "{}"
      }
    );

    if (!adminResponse.ok || await adminResponse.json() !== true) {
      return Response.json({ error: "没有管理员权限" }, { status: 403 });
    }

    const { id, title, description, category, external_url, status } =
      await request.json();

    if (!id || !title?.trim() || !category) {
      return Response.json(
        { error: "请填写标题和分类" },
        { status: 400 }
      );
    }

    if (!["draft", "published"].includes(status)) {
      return Response.json({ error: "状态无效" }, { status: 400 });
    }

    const safeUrl = external_url?.trim() || null;

    if (safeUrl && !["http:", "https:"].includes(new URL(safeUrl).protocol)) {
      return Response.json({ error: "外链地址无效" }, { status: 400 });
    }

    const updateResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/items?id=eq.${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Prefer: "return=representation"
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description || "",
          category,
          external_url: safeUrl,
          status,
          updated_at: new Date().toISOString()
        })
      }
    );

    if (!updateResponse.ok) {
      return Response.json({ error: "保存修改失败" }, { status: 500 });
    }

    const result = await updateResponse.json();

    if (!result.length) {
      return Response.json({ error: "没有找到这条记录" }, { status: 404 });
    }

    return Response.json({ ok: true });

  } catch {
    return Response.json({ error: "服务器处理失败" }, { status: 500 });
  }
}
