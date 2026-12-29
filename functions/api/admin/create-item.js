
const SUPABASE_URL = "https://wltkdgllwypvdnsvrdmu.supabase.co";
const SUPABASE_KEY = "sb_publishable_3opHBq7faUEklfrHD56JxQ_M6hMIzDY";

export async function onRequestPost({ request }) {
  try {
    const cookie = request.headers.get("Cookie") || "";
    const match = cookie.match(/(?:^|;\s*)admin_access=([^;]+)/);
    const token = match?.[1];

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

    const { title, description, category, external_url, status } =
      await request.json();

    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.length > 200
    ) {
      return Response.json({ error: "请输入有效标题（最多200字）" }, { status: 400 });
    }

    if (description != null &&
        (typeof description !== "string" || description.length > 10000)) {
      return Response.json({ error: "说明内容过长或格式不正确" }, { status: 400 });
    }

    if (typeof category !== "string" || !category.trim() || category.length > 100) {
      return Response.json({ error: "请选择有效分类" }, { status: 400 });
    }

    let safeUrl = null;

    if (external_url) {
      try {
        const parsed = new URL(external_url);
        if (!["http:", "https:"].includes(parsed.protocol)) throw new Error();
        safeUrl = parsed.href;
      } catch {
        return Response.json({ error: "外部链接格式不正确" }, { status: 400 });
      }
    }

    if (!["draft", "published"].includes(status)) {
      return Response.json({ error: "内容状态不正确" }, { status: 400 });
    }

    const saveResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/items`,
      {
        method: "POST",
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Prefer: "return=representation"
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description?.trim() || "",
          category: category.trim(),
          external_url: safeUrl,
          status
        })
      }
    );

    if (!saveResponse.ok) {
      return Response.json({ error: "保存失败，请检查数据库权限" }, { status: 500 });
    }

    const items = await saveResponse.json();

    return Response.json({ ok: true, item: items[0] });

  } catch {
    return Response.json({ error: "服务器处理失败" }, { status: 500 });
  }
}

