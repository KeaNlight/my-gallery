
const SUPABASE_URL = "https://wltkdgllwypvdnsvrdmu.supabase.co";
const SUPABASE_KEY = "sb_publishable_3opHBq7faUEklfrHD56JxQ_M6hMIzDY";

export async function onRequestPost({ request }) {
  try {
    const { email, password } = await request.json();

    if (!email || !password) {
      return Response.json(
        { error: "请输入邮箱和密码" },
        { status: 400 }
      );
    }

    const loginResponse = await fetch(
      `${SUPABASE_URL}/auth/v1/token?grant_type=password`,
      {
        method: "POST",
        headers: {
          "apikey": SUPABASE_KEY,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ email, password })
      }
    );

    const loginData = await loginResponse.json();

    if (!loginResponse.ok) {
      return Response.json(
        { error: "邮箱或密码错误" },
        { status: 401 }
      );
    }

    const adminResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/rpc/is_archive_admin`,
      {
        method: "POST",
        headers: {
          "apikey": SUPABASE_KEY,
          "Authorization": `Bearer ${loginData.access_token}`,
          "Content-Type": "application/json"
        },
        body: "{}"
      }
    );

    if (!adminResponse.ok) {
      return Response.json(
        { error: "管理员身份验证失败" },
        { status: 500 }
      );
    }

    const isAdmin = await adminResponse.json();

    if (isAdmin !== true) {
      return Response.json(
        { error: "该账号没有管理员权限" },
        { status: 403 }
      );
    }

    const headers = new Headers({
      "Content-Type": "application/json"
    });

    headers.append(
      "Set-Cookie",
      `admin_access=${loginData.access_token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${loginData.expires_in}`
    );

    headers.append(
      "Set-Cookie",
      `admin_refresh=${loginData.refresh_token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000`
    );

    return new Response(
      JSON.stringify({ ok: true }),
      { status: 200, headers }
    );

  } catch {
    return Response.json(
      { error: "服务器处理失败" },
      { status: 500 }
    );
  }
}

