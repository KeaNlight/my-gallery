export async function onRequestGet() {
  return Response.json({
    ok: true,
    service: "anzhula-archive",
    message: "API is running"
  });
}
