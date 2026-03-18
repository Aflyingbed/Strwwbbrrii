import { Redis } from "@upstash/redis";

export interface MediaItem {
  src: string;
  name: string;
  timestamp: string;
  hashtags?: string[];
  caption?: string; 
}

const redis = new Redis({
  url: process.env.KV_REST_API_URL!,
  token: process.env.KV_REST_API_TOKEN!,
});

export async function getGalleryMedia(folder: "gallery" | "commissions") {
  try {
    const key = folder === "gallery" ? "gallery_media" : "commissions_media";
    const data = await redis.get<MediaItem[]>(key);
    
    return data || [];
  } catch (error) {
    console.error(`Error fetching ${folder} media from Redis:`, error);
    return [];
  }
}
