const SUPABASE_URL = "https://wltkdgllwypvdnsvrdmu.supabase.co";
const SUPABASE_KEY = "sb_publishable_3opHBq7faUEklfrHD56JxQ_M6hMIzDY";

export async function onRequestGet({ request }) {
  try {
    const cookie = request.headers.get("Cookie") || "";
    const match = cookie.match(/(?:^|;\s*)admin_access=([^;]+)/);
    const accessToken = match?.[1];

    if (!accessToken) {
      return Response.json(
        { ok: false, error: "未登录" },
        { status: 401 }
      );
    }

    const userResponse = await fetch(
      `${SUPABASE_URL}/auth/v1/user`,
      {
        headers: {
          "apikey": SUPABASE_KEY,
          "Authorization": `Bearer ${accessToken}`
        }
      }
    );

    if (!userResponse.ok) {
      return Response.json(
        { ok: false, error: "登录已失效" },
        { status: 401 }
      );
    }

    const adminResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/rpc/is_archive_admin`,
      {
        method: "POST",
        headers: {
          "apikey": SUPABASE_KEY,
          "Authorization": `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body: "{}"
      }
    );

    if (!adminResponse.ok) {
      return Response.json(
        { ok: false, error: "管理员验证失败" },
        { status: 500 }
      );
    }

    const isAdmin = await adminResponse.json();

    if (isAdmin !== true) {
      return Response.json(
        { ok: false, error: "没有管理员权限" },
        { status: 403 }
      );
    }

    return Response.json(
      { ok: true, isAdmin: true },
      { headers: { "Cache-Control": "no-store" } }
    );

  } catch {
    return Response.json(
      { ok: false, error: "服务器处理失败" },
      { status: 500 }
    );
  }
}
