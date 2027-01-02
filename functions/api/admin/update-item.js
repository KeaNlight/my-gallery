
const SUPABASE_URL = "https://wltkdgllwypvdnsvrdmu.supabase.co";
const SUPABASE_KEY = "sb_publishable_3opHBq7faUEklfrHD56JxQ_M6hMIzDY";

const BUCKET = "archive-images";
const MAX_FILE_SIZE = 30 * 1024 * 1024;
const MAX_GALLERY_FILES = 20;

function jsonError(message, status = 400) {
  return Response.json({ error: message }, { status });
}

function getExtension(type) {
  const extensions = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif"
  };
  return extensions[type] || null;
}

async function validateImage(file) {
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("图片文件无效");
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error("单张图片不能超过 30 MB");
  }

  const ext = getExtension(file.type);
  if (!ext) {
    throw new Error("只支持 JPG、PNG、WEBP 和 GIF 图片");
  }

  const bytes = new Uint8Array(
    await file.slice(0, 12).arrayBuffer()
  );

  const isJpeg =
    bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

  const isPng =
    bytes[0] === 0x89 && bytes[1] === 0x50 &&
    bytes[2] === 0x4e && bytes[3] === 0x47;

  const isGif =
    bytes[0] === 0x47 && bytes[1] === 0x49 &&
    bytes[2] === 0x46;

  const isWebp =
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";

  if (!(isJpeg || isPng || isGif || isWebp)) {
    throw new Error("图片文件内容与格式不匹配");
  }

  return ext;
}

async function uploadImage(file, token, itemId, folder) {
  const ext = await validateImage(file);

  const path = `${itemId}/${folder}-${crypto.randomUUID()}.${ext}`;

  const response = await fetch(
    `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`,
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
    throw new Error("图片上传失败");
  }

  return path;
}

async function deleteStorageImage(path, token) {
  await fetch(
    `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`,
    {
      method: "DELETE",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${token}`
      }
    }
  );
}

export async function onRequestPost({ request }) {
  const uploadedPaths = [];
  const insertedImageIds = [];

  let token = "";

  try {
    const cookie = request.headers.get("Cookie") || "";
    token = cookie.match(/(?:^|;\s*)admin_access=([^;]+)/)?.[1];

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

    let id, title, description, category, external_url, status;
    let coverFile = null;
    let galleryFiles = [];
let imageOrder = null;
    const contentType = request.headers.get("Content-Type") || "";

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();

      id = form.get("id");
      title = form.get("title");
      description = form.get("description");
      category = form.get("category");
      external_url = form.get("external_url");
      status = form.get("status");

      const cover = form.get("coverImage");
      if (cover instanceof File && cover.size > 0) {
        coverFile = cover;
      }

      galleryFiles = form.getAll("galleryImages")
        .filter(file => file instanceof File && file.size > 0);
   const orderValue = form.get("imageOrder");

if (orderValue) {
  imageOrder = JSON.parse(orderValue);
}
    } else {
      const data = await request.json();

      ({ id, title, description, category, external_url, status } = data);
    }

    if (!id || !title?.trim() || !category) {
      return jsonError("请填写标题和分类");
    }

    if (!["draft", "published"].includes(status)) {
      return jsonError("状态无效");
    }

    if (galleryFiles.length > MAX_GALLERY_FILES) {
      return jsonError("一次最多添加 20 张附加图片");
    }

    const safeUrl = external_url?.trim() || null;

    if (safeUrl) {
      try {
        if (!["http:", "https:"].includes(new URL(safeUrl).protocol)) {
          return jsonError("外链地址无效");
        }
      } catch {
        return jsonError("外链地址无效");
      }
    }

    // 先上传新图片，原有图片不会被删除
    let newCoverPath = null;

    if (coverFile) {
      newCoverPath = await uploadImage(
        coverFile, token, id, "cover"
      );
      uploadedPaths.push(newCoverPath);
    }

    const galleryPaths = [];

    for (const file of galleryFiles) {
      const path = await uploadImage(
        file, token, id, "gallery"
      );
      uploadedPaths.push(path);
      galleryPaths.push(path);
    }

    // 新增附加图片记录
    if (galleryPaths.length) {
      const imageRows = galleryPaths.map((path, index) => ({
        item_id: id,
        storage_path: path,
        sort_order: 1000 + index
      }));

      const imageResponse = await fetch(
        `${SUPABASE_URL}/rest/v1/item_images`,
        {
          method: "POST",
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Prefer: "return=representation"
          },
          body: JSON.stringify(imageRows)
        }
      );

      if (!imageResponse.ok) {
        throw new Error("附加图片信息保存失败");
      }

      const inserted = await imageResponse.json();
      inserted.forEach(row => insertedImageIds.push(row.id));
    }
// 更新已有附加图片的排序
// 更新附加图片排序
if (Array.isArray(imageOrder)) {
  const uniqueIds = [...new Set(imageOrder)];

  if (uniqueIds.length !== imageOrder.length) {
    throw new Error("图片顺序数据无效");
  }

  const existingResponse = await fetch(
    `${SUPABASE_URL}/rest/v1/item_images?item_id=eq.${encodeURIComponent(id)}&select=id`,
    {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${token}`
      }
    }
  );

  if (!existingResponse.ok) {
    throw new Error("读取图片列表失败");
  }

  const existingImages = await existingResponse.json();
  const existingIds = existingImages.map(image => image.id);

  const newIds = insertedImageIds;

const finalOrder = imageOrder.map(value => {
  if (typeof value === "string") {
    return value;
  }

  if (
    value &&
    typeof value === "object" &&
    value.type === "new" &&
    Number.isInteger(value.index)
  ) {
    return newIds[value.index];
  }

  return null;
});
  if (
    finalOrder.length !== existingIds.length ||
    new Set(finalOrder).size !== existingIds.length ||
    existingIds.some(imageId => !finalOrder.includes(imageId))
  ) {
    throw new Error("图片列表已变化，请重新打开编辑页面");
  }

  for (let index = 0; index < finalOrder.length; index++) {
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/item_images?id=eq.${encodeURIComponent(finalOrder[index])}&item_id=eq.${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          sort_order: index + 1
        })
      }
    );

    if (!response.ok) {
      throw new Error("保存图片顺序失败");
    }
  }
}
    const updateData = {
      title: title.trim(),
      description: description || "",
      category,
      external_url: safeUrl,
      status,
      updated_at: new Date().toISOString()
    };

    if (newCoverPath) {
      updateData.cover_path = newCoverPath;
    }

    const updateResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/items?id=eq.${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Prefer: "return=representation"
        },
        body: JSON.stringify(updateData)
      }
    );

    if (!updateResponse.ok) {
      throw new Error("保存修改失败");
    }

    const result = await updateResponse.json();

    if (!result.length) {
      throw new Error("没有找到这条记录");
    }

    return Response.json({
      ok: true,
      galleryCount: galleryPaths.length,
      coverUpdated: Boolean(newCoverPath)
    });

  } catch (error) {
    // 出错时清理本次新上传的文件
    for (const id of insertedImageIds) {
      await fetch(
        `${SUPABASE_URL}/rest/v1/item_images?id=eq.${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${token}`
          }
        }
      );
    }

    for (const path of uploadedPaths) {
      await deleteStorageImage(path, token);
    }

    return jsonError(error.message || "服务器处理失败", 500);
  }
}
