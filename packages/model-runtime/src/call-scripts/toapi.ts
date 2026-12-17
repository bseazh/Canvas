import type { CallScript } from "@infinite-canvas/shared/models";
import { createCallScriptSource } from "./template.js";
import { createVideoProtocolScript } from "./video-template.js";

export const toapiScripts: CallScript[] = [
    {
        id: "toapi-image",
        name: "ToAPI 协议生图",
        description: "异步生图：POST /v1/images/generations + 轮询 GET /v1/images/generations/{id}\n本地参考图自动经对象存储（COS）转为公开链接。",
        logo: "/icons/openai.svg",
        invertInDark: true,
        capability: "image",
        source: createCallScriptSource("image", String.raw`const { model, prompt, images, options, utils } = params;
const body = {
    model,
    prompt,
    n: options.count || 1,
    size: options.ratio || "1:1",
};
if (options.resolution) {
    body.resolution = options.resolution.toLowerCase();
}
if (["low", "medium", "high"].includes(options.quality)) {
    body.quality = options.quality;
}
if (images.length) {
    body.image_urls = await Promise.all(images.map((src) => utils.toPublicUrl(src)));
}
const created = await utils.http.post("/images/generations", body);
if (created.error || !created.id) {
    const detail = typeof created.error === "string" ? created.error : created.error?.message || created.message;
    throw new Error(detail ? "image request failed: " + detail : "image request failed");
}
return await utils.poll(
    () => utils.http.get("/images/generations/" + encodeURIComponent(created.id)),
    (state) => {
        if (state.status === "completed") {
            const list = state.result?.data || state.data || [];
            if (!list.length) throw new Error("image result missing");
            return list;
        }
        if (state.status === "failed" || state.error) {
            const detail = typeof state.error === "string" ? state.error : state.error?.message || state.message;
            throw new Error(detail ? "image request failed: " + detail : "image request failed");
        }
        return null;
    },
    { intervalMs: 2500, timeoutMs: 300000 },
);`),
    },
    createVideoProtocolScript(
        "toapi-video",
        "ToAPI 协议视频",
        "/v1/videos",
        "POST {root}/generations + 轮询 {root}/generations/{id}\n本地参考图与参考视频自动经对象存储（COS）转为公开链接；自动适配 Seedance 2.x 的 image_role_mode 与分辨率。",
        { logo: "/icons/openai.svg", invertInDark: true },
        {
            query: String.raw`if (taskId) {
    const endpoint = root + "/generations/" + encodeURIComponent(taskId);
    const state = await utils.request({
        method: "get",
        url: endpoint,
        headers,
    });
    if (state.status === "completed") {
        const url = state.result?.data?.[0]?.url || state.result?.url || state.video?.url || state.metadata?.url;
        if (url) {
            return {
                status: "completed",
                result: { url },
            };
        }
    }
    if (["", "queued", "pending", "in_progress", "processing"].includes(state.status || "")) {
        return { status: "pending" };
    }
    return { status: "failed", message: state.error?.message || state.message };
}`,
            create: String.raw`const endpoint = root + "/generations";
const rawRes = String(options.resolution || "720p").toLowerCase();
let resolution = /^\d+$/.test(rawRes) ? rawRes + "p" : rawRes;
const lowerModel = model.toLowerCase();
if (lowerModel.includes("magi-2")) {
    resolution = "1080p";
} else if ((lowerModel.includes("ext") || lowerModel.includes("kling") || lowerModel.includes("viduq4")) && resolution === "480p") {
    resolution = "720p";
}
const body = {
    model,
    prompt,
    duration: Number(options.seconds) || 5,
    aspect_ratio: options.ratio || "16:9",
    resolution,
};
if (images.length) {
    body.image_urls = await Promise.all(images.map((src) => utils.toPublicUrl(src)));
}
if (videos.length) {
    body.video_urls = await Promise.all(videos.map((src) => utils.toPublicUrl(src)));
}
if (lowerModel.includes("magi-2")) {
    body.video_generation_mode = (images.length || videos.length) ? "reference_to_video" : "text_to_video";
} else if (lowerModel.includes("seedance")) {
    if (videos.length || options.mode === "reference") {
        body.metadata = { image_role_mode: "reference" };
    } else if (images.length >= 2) {
        body.metadata = { image_role_mode: "first_last_frame" };
    } else if (images.length === 1) {
        body.metadata = { image_role_mode: "first_frame" };
    }
}
const created = await utils.request({
    method: "post",
    url: endpoint,
    headers,
    data: body,
});
return { id: created.id };`,
        },
    ),
];
