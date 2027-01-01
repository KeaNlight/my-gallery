const SUPABASE_URL = "https://wltkdgllwypvdnsvrdmu.supabase.co";
const SUPABASE_KEY = "sb_publishable_3opHBq7faUEklfrHD56JxQ_M6hMIzDY";

const BUCKET = "archive-images";

function jsonError(message, status = 400) {
  return Response.json({ error: message }, { status });
}

export async function onRequestPost({ request }) {
  try {
    // 验证管理员登录
    const cookie = request.headers.get("Cookie") || "";
    const token = cookie.match(/(?:^|;\s*)admin_access=([^;]+)/)?.[1];

    if (!token) {
      return jsonError("请先登录", 401);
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
      return jsonError("登录已失效", 401);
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
      return jsonError("没有管理员权限", 403);
    }

    // 获取图片信息
    const { id, item_id } = await request.json();

    if (!id || !item_id) {
      return jsonError("图片信息不完整");
    }

    const imageResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/item_images?id=eq.${encodeURIComponent(id)}&item_id=eq.${encodeURIComponent(item_id)}&select=id,item_id,storage_path`,
      {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`
        }
      }
    );

    if (!imageResponse.ok) {
      throw new Error("读取图片信息失败");
    }

    const images = await imageResponse.json();

    if (!images.length) {
      return jsonError("找不到这张图片", 404);
    }

    const image = images[0];

    // 删除 Storage 中的实际图片
    const storageResponse = await fetch(
      `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${image.storage_path}`,
      {
        method: "DELETE",
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`
        }
      }
    );

    if (!storageResponse.ok) {
      throw new Error("图片文件删除失败");
    }

    // 删除数据库中的图片记录
    const deleteResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/item_images?id=eq.${encodeURIComponent(id)}&item_id=eq.${encodeURIComponent(item_id)}`,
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
      throw new Error("图片记录删除失败");
    }

    return Response.json({
      ok: true,
      message: "图片删除成功"
    });

  } catch (error) {
    return jsonError(error.message || "服务器处理失败", 500);
  }
}
