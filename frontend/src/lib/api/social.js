import { requestAuthorized, requestJson, requestPublic } from "./client.js";

export async function toggleLike(token, videoId) {
  return requestJson(
    `/api/videos/${encodeURIComponent(videoId)}/like`,
    {},
    token,
  );
}

export async function getLikeStatus(token, videoId) {
  const response = await requestAuthorized(
    `/api/videos/${encodeURIComponent(videoId)}/like-status`,
    token,
  );
  return response.liked;
}

export async function getVideoLikes(videoId) {
  const response = await requestPublic(
    `/api/videos/${encodeURIComponent(videoId)}/likes`,
  );
  return response.count;
}

export async function toggleSubscription(token, userId) {
  return requestJson(
    `/api/users/${encodeURIComponent(userId)}/subscribe`,
    {},
    token,
  );
}

export async function getSubscriptionStatus(token, userId) {
  const response = await requestAuthorized(
    `/api/users/${encodeURIComponent(userId)}/subscription-status`,
    token,
  );
  return response.subscribed;
}

export async function getUserHistory(token) {
  return requestAuthorized("/api/user/history", token);
}
