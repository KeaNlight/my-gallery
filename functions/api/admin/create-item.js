
const SUPABASE_URL = "https://wltkdgllwypvdnsvrdmu.supabase.co";
const SUPABASE_KEY = "sb_publishable_3opHBq7faUEklfrHD56JxQ_M6hMIzDY";

const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif"
};

async function validateImage(file) {
  if (!(file instanceof File) || file.size <= 0) {
    throw new Error("图片文件格式不正确");
  }

  if (file.size > 30 * 1024 * 1024) {
    throw new Error("单张图片不能超过30MB");
  }

  const extension = IMAGE_TYPES[file.type];

  if (!extension) {
    throw new Error("只支持 JPG、PNG、WEBP、GIF 图片");
  }

  const bytes = new Uint8Array(
    await file.slice(0, 12).arrayBuffer()
  );

  const signatures = {
    "image/jpeg":
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff,

    "image/png":
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47,

    "image/gif":
      String.fromCharCode(...bytes.slice(0, 6)).startsWith("GIF8"),

    "image/webp":
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  };

  if (!signatures[file.type]) {
    throw new Error("图片文件内容与格式不匹配");
  }

  return extension;
}

async function uploadImage(file, token) {
  const extension = await validateImage(file);
  const path = `${crypto.randomUUID()}.${extension}`;

  const response = await fetch(
    `${SUPABASE_URL}/storage/v1/object/archive-images/${path}`,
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

  if (!response.ok) {
    throw new Error("图片上传失败，请检查 Storage 权限");
  }

  return path;
}

async function deleteUploadedImages(paths, token) {
  for (const path of paths) {
    await fetch(
      `${SUPABASE_URL}/storage/v1/object/archive-images/${path}`,
      {
        method: "DELETE",
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`
        }
      }
    ).catch(() => {});
  }
}

export async function onRequestPost({ request }) {
  const uploadedPaths = [];
  let token = null;
  let savedItemId = null;

  try {
    const cookie = request.headers.get("Cookie") || "";
    const match = cookie.match(/(?:^|;\s*)admin_access=([^;]+)/);
    token = match?.[1];

    if (!token) {
      return Response.json(
        { error: "请先登录" },
        { status: 401 }
      );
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
      return Response.json(
        { error: "登录已失效" },
        { status: 401 }
      );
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
      return Response.json(
        { error: "没有管理员权限" },
        { status: 403 }
      );
    }

    const form = await request.formData();

    const title = form.get("title");
    const description = form.get("description");
    const category = form.get("category");
    const external_url = form.get("externalUrl");
    const status = form.get("status");
    const coverFile = form.get("coverImage");

    const galleryFiles = form
      .getAll("galleryImages")
      .filter(file => file instanceof File && file.size > 0);

    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.length > 200
    ) {
      return Response.json(
        { error: "请输入有效标题（最多200字）" },
        { status: 400 }
      );
    }

    if (
      typeof description !== "string" ||
      description.length > 10000
    ) {
      return Response.json(
        { error: "说明内容过长或格式不正确" },
        { status: 400 }
      );
    }

    if (
      typeof category !== "string" ||
      !category.trim() ||
      category.length > 100
    ) {
      return Response.json(
        { error: "请选择有效分类" },
        { status: 400 }
      );
    }

    if (!["draft", "published"].includes(status)) {
      return Response.json(
        { error: "内容状态不正确" },
        { status: 400 }
      );
    }

    if (galleryFiles.length > 20) {
      return Response.json(
        { error: "附加图片最多选择20张" },
        { status: 400 }
      );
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
        return Response.json(
          { error: "外部链接格式不正确" },
          { status: 400 }
        );
      }
    }

    let coverPath = null;

    if (coverFile instanceof File && coverFile.size > 0) {
      coverPath = await uploadImage(coverFile, token);
      uploadedPaths.push(coverPath);
    }

    const galleryPaths = [];

    for (const file of galleryFiles) {
      const path = await uploadImage(file, token);
      uploadedPaths.push(path);
      galleryPaths.push(path);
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
      throw new Error("保存归档记录失败，请检查数据库权限");
    }

    const items = await saveResponse.json();
    const item = items[0];

    if (!item?.id) {
      throw new Error("记录保存后未能取得记录编号");
    }

    savedItemId = item.id;

    if (galleryPaths.length > 0) {
      const imageRows = galleryPaths.map((path, index) => ({
        item_id: item.id,
        storage_path: path,
        sort_order: index
      }));

      const imageResponse = await fetch(
        `${SUPABASE_URL}/rest/v1/item_images`,
        {
          method: "POST",
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Prefer: "return=minimal"
          },
          body: JSON.stringify(imageRows)
        }
      );

      if (!imageResponse.ok) {
        throw new Error("附加图片信息保存失败");
      }
    }

    return Response.json({
      ok: true,
      item,
      galleryCount: galleryPaths.length
    });

  } catch (error) {
    if (savedItemId && token) {
      await fetch(
        `${SUPABASE_URL}/rest/v1/items?id=eq.${savedItemId}`,
        {
          method: "DELETE",
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${token}`
          }
        }
      ).catch(() => {});
    }

    if (token) {
      await deleteUploadedImages(uploadedPaths, token);
    }

    return Response.json(
      { error: error.message || "服务器处理失败" },
      { status: 500 }
    );
  }
}
