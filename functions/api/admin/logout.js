const SUPABASE_URL = "https://wltkdgllwypvdnsvrdmu.supabase.co";
const SUPABASE_KEY = "sb_publishable_3opHBq7faUEklfrHD56JxQ_M6hMIzDY";

export async function onRequestPost({ request }) {
  const cookie = request.headers.get("Cookie") || "";

  const match = cookie.match(/(?:^|;\s*)admin_access=([^;]+)/);
  const accessToken = match?.[1];

  if (accessToken) {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: "POST",
      headers: {
        "apikey": SUPABASE_KEY,
        "Authorization": `Bearer ${accessToken}`
      }
    }).catch(() => {});
  }

  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  });

  headers.append(
    "Set-Cookie",
    "admin_access=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0"
  );

  headers.append(
    "Set-Cookie",
    "admin_refresh=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0"
  );

  return new Response(
    JSON.stringify({ ok: true }),
    { status: 200, headers }
  );
}
