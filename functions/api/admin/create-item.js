
const SUPABASE_URL = "https://wltkdgllwypvdnsvrdmu.supabase.co";
const SUPABASE_KEY = "sb_publishable_3opHBq7faUEklfrHD56JxQ_M6hMIzDY";

export async function onRequestPost({ request }) {
  let uploadedPath = null;
  let token = null;

  try {
    const cookie = request.headers.get("Cookie") || "";
    const match = cookie.match(/(?:^|;\s*)admin_access=([^;]+)/);
    token = match?.[1];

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

    const form = await request.formData();

    const title = form.get("title");
    const description = form.get("description");
    const category = form.get("category");
    const external_url = form.get("externalUrl");
    const status = form.get("status");
    const file = form.get("coverImage");

    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.length > 200
    ) {
      return Response.json({ error: "请输入有效标题（最多200字）" }, { status: 400 });
    }

    if (
      typeof description !== "string" ||
      description.length > 10000
    ) {
      return Response.json({ error: "说明内容过长或格式不正确" }, { status: 400 });
    }

    if (
      typeof category !== "string" ||
      !category.trim() ||
      category.length > 100
    ) {
      return Response.json({ error: "请选择有效分类" }, { status: 400 });
    }

    if (!["draft", "published"].includes(status)) {
      return Response.json({ error: "内容状态不正确" }, { status: 400 });
    }

    let safeUrl = null;

    if (external_url) {
      try {
        const parsed = new URL(external_url);
        if (!["http:", "https:"].includes(parsed.protocol)) {
          throw new Error();
        }
        safeUrl = parsed.href;
      } catch {
        return Response.json({ error: "外部链接格式不正确" }, { status: 400 });
      }
    }

    let coverPath = null;

    if (file && file.size > 0) {
      if (!(file instanceof File)) {
        return Response.json({ error: "图片文件格式不正确" }, { status: 400 });
      }

      if (file.size > 20 * 1024 * 1024) {
        return Response.json({ error: "图片不能超过20MB" }, { status: 400 });
      }

      const types = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
        "image/gif": "gif"
      };

      const extension = types[file.type];

      if (!extension) {
        return Response.json({ error: "只支持 JPG、PNG、WEBP、GIF 图片" }, { status: 400 });
      }

      const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());

      const signatures = {
        "image/jpeg": bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
        "image/png": bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47,
        "image/gif": String.fromCharCode(...bytes.slice(0, 6)).startsWith("GIF8"),
        "image/webp": String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
          String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
      };

      if (!signatures[file.type]) {
        return Response.json({ error: "图片文件内容与格式不匹配" }, { status: 400 });
      }

      uploadedPath = `${crypto.randomUUID()}.${extension}`;

      const uploadResponse = await fetch(
        `${SUPABASE_URL}/storage/v1/object/archive-images/${uploadedPath}`,
        {
          method: "POST",
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${token}`,
            "Content-Type": file.type,
            "x-upsert": "false"
          },
          body: file
        }
      );

      if (!uploadResponse.ok) {
        uploadedPath = null;
        return Response.json({ error: "图片上传失败，请检查 Storage 权限" }, { status: 500 });
      }

      coverPath = uploadedPath;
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
          description: description.trim(),
          category: category.trim(),
          external_url: safeUrl,
          cover_path: coverPath,
          status
        })
      }
    );

    if (!saveResponse.ok) {
      if (uploadedPath) {
        await fetch(
          `${SUPABASE_URL}/storage/v1/object/archive-images/${uploadedPath}`,
          {
            method: "DELETE",
            headers: {
              apikey: SUPABASE_KEY,
              Authorization: `Bearer ${token}`
            }
          }
        );
        uploadedPath = null;
      }

      return Response.json({ error: "保存失败，请检查数据库权限" }, { status: 500 });
    }

    const items = await saveResponse.json();

    return Response.json({ ok: true, item: items[0] });

  } catch (error) {
    if (uploadedPath && token) {
      await fetch(
        `${SUPABASE_URL}/storage/v1/object/archive-images/${uploadedPath}`,
        {
          method: "DELETE",
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${token}`
          }
        }
      ).catch(() => {});
    }

    return Response.json({ error: "服务器处理失败" }, { status: 500 });
  }
}

    
