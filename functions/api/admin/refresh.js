const SUPABASE_URL = "https://wltkdgllwypvdnsvrdmu.supabase.co";
const SUPABASE_KEY = "sb_publishable_3opHBq7faUEklfrHD56JxQ_M6hMIzDY";

export async function onRequestPost({ request }) {
  try {
    const cookie = request.headers.get("Cookie") || "";
    const match = cookie.match(/(?:^|;\s*)admin_refresh=([^;]+)/);
    const refreshToken = match?.[1];

    if (!refreshToken) {
      return Response.json(
        { ok: false, error: "请重新登录" },
        { status: 401 }
      );
    }

    const response = await fetch(
      `${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`,
      {
        method: "POST",
        headers: {
          "apikey": SUPABASE_KEY,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          refresh_token: refreshToken
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return Response.json(
        { ok: false, error: "登录已过期，请重新登录" },
        { status: 401 }
      );
    }

    const adminResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/rpc/is_archive_admin`,
      {
        method: "POST",
        headers: {
          "apikey": SUPABASE_KEY,
          "Authorization": `Bearer ${data.access_token}`,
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

    const headers = new Headers({
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    });

    headers.append(
      "Set-Cookie",
      `admin_access=${data.access_token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${data.expires_in}`
    );

    headers.append(
      "Set-Cookie",
      `admin_refresh=${data.refresh_token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000`
    );

    return new Response(
      JSON.stringify({ ok: true }),
      { status: 200, headers }
    );

  } catch {
    return Response.json(
      { ok: false, error: "服务器处理失败" },
      { status: 500 }
    );
  }
}
