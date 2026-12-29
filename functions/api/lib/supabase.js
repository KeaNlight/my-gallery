const SUPABASE_URL = "https://wltkdgllwypvdnsvrdmu.supabase.co";
const SUPABASE_KEY = "sb_publishable_3opHBq7faUEklfrHD56JxQ_M6hMIzDY";

const headers = {
  "apikey": SUPABASE_KEY,
  "Authorization": `Bearer ${SUPABASE_KEY}`,
  "Content-Type": "application/json"
};

export async function getPublishedItems() {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/items?select=*&status=eq.published&order=created_at.desc`,
    { headers }
  );

  if (!response.ok) {
    throw new Error("Failed to load archive items");
  }

  return response.json();
}
