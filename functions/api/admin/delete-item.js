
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

    const { id } = await request.json();

    if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return Response.json({ error: "记录编号无效" }, { status: 400 });
    }

    const deleteResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/items?id=eq.${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`,
          Prefer: "return=representation"
        }
      }
    );

    if (!deleteResponse.ok) {
      return Response.json({ error: "删除失败" }, { status: 500 });
    }

    const deleted = await deleteResponse.json();

    if (!deleted.length) {
      return Response.json({ error: "没有找到这条记录" }, { status: 404 });
    }

    return Response.json({ ok: true });

  } catch {
    return Response.json({ error: "服务器处理失败" }, { status: 500 });
  }
}

