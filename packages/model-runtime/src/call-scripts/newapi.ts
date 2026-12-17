import type { CallScript } from "@infinite-canvas/shared/models";
import { createVideoProtocolScript } from "./video-template.js";

export const newapiScripts: CallScript[] = [
    createVideoProtocolScript(
        "newapi-video",
        "NewAPI 协议视频",
        "/v1/videos",
        "POST {root} + 查询 {root}/{id} + 下载 {root}/{id}/content\n适用于智回 NewAPI、BigApple 等 NewAPI 网关；本地参考图/视频自动经 COS 转公网 URL。",
        { logo: "/icons/openai.svg", invertInDark: true },
        {
            query: String.raw`if (taskId) {
    const raw = await utils.request({
        method: "get",
        url: root + "/" + encodeURIComponent(taskId),
        headers,
    });
    const state = raw?.data && typeof raw.data === "object" ? raw.data : raw;
    if (state.status === "completed") {
        const directUrl = state.url || state.video_url || state.result?.url || state.result?.data?.[0]?.url;
        if (directUrl) {
            return { status: "completed", result: { url: directUrl } };
        }
        const blob = await utils.request({
            method: "get",
            url: root + "/" + encodeURIComponent(taskId) + "/content",
            headers,
            responseType: "blob",
        });
        return { status: "completed", result: blob };
    }
    if (["", "queued", "pending", "in_progress", "processing"].includes(state.status || "")) {
        return { status: "pending" };
    }
    return { status: "failed", message: state.error?.message || state.message };
}`,
            create: String.raw`const rawRes = String(options.resolution || "720p").toLowerCase();
let resolution = /^\d+$/.test(rawRes) ? rawRes + "p" : rawRes;
if (model.toLowerCase().includes("kling-4.0") && resolution === "480p") {
    resolution = "720p";
}
const metadata = { resolution };
const body = {
    model,
    prompt,
    seconds: Number(options.seconds) || 5,
    metadata,
};
const isSeedance25 = model.toLowerCase().includes("seedance-2-5");
if (!isSeedance25 || !images.length) {
    body.size = options.size || "1280x720";
} else {
    metadata.ratio = "adaptive";
}
if (images.length) {
    const imageUrls = await Promise.all(images.map((src) => utils.toPublicUrl(src)));
    if (imageUrls.length === 1 && !videos.length && options.mode !== "reference") {
        body.input_reference = imageUrls[0];
    } else {
        body.images = imageUrls;
    }
}
if (videos.length) {
    metadata.videos = await Promise.all(videos.map((src) => utils.toPublicUrl(src)));
}
if (audios.length) {
    metadata.audios = await Promise.all(audios.map((src) => utils.toPublicUrl(src)));
}
const raw = await utils.request({
    method: "post",
    url: root,
    headers,
    data: body,
});
const created = raw?.data && typeof raw.data === "object" ? raw.data : raw;
return { id: created.id };`,
        },
    ),
];
