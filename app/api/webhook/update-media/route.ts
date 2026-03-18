import { NextResponse } from "next/server";
import { Redis } from "@upstash/redis";
import { MediaItem } from "@/app/_utils/gallery";

const redis = new Redis({
  url: process.env.KV_REST_API_URL!,
  token: process.env.KV_REST_API_TOKEN!,
});

export async function POST(request: Request) {
  try {
    // 1. Validate Secret Token
    const authHeader = request.headers.get("authorization");
    const secret = process.env.WEBHOOK_SECRET;

    if (!secret) {
      console.error("WEBHOOK_SECRET is not configured in environment variables");
      return NextResponse.json(
        { success: false, error: "Server misconfiguration" },
        { status: 500 }
      );
    }

    if (authHeader !== `Bearer ${secret}`) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    // 2. Parse payload from n8n (Apify)
    const body = await request.json();
    
    // Make sure we got an array
    if (!Array.isArray(body)) {
        return NextResponse.json(
            { success: false, error: "Invalid payload format. Expected an array of media objects." },
            { status: 400 }
        );
    }

    const items: MediaItem[] = [];
    for (const item of body) {
      items.push({
        src: item.displayUrl || item.url || item.src || "",
        name: item.shortCode || item.id || item.name || "unknown",
        hashtags: Array.isArray(item.hashtags) 
          ? item.hashtags 
          : typeof item.hashtags === "string" 
            ? item.hashtags.split(",").map((s: string) => s.trim()) 
            : [],
        // Strip quotation marks to ignore them in matching/filtering
        caption: (item.caption || "").replace(/['"‘’“”]/g, ""),
        timestamp: item.timestamp || new Date().toISOString(),
      });
    }

    // Deduplicate by name (shortCode) to prevent saving all images from a carousel post
    const uniqueItems: MediaItem[] = [];
    const seenNames = new Set<string>();
    for (const item of items) {
      if (!seenNames.has(item.name)) {
        seenNames.add(item.name);
        uniqueItems.push(item);
      }
    }

    const gallery: MediaItem[] = [];
    const commissions: MediaItem[] = [];

    // 3. Filter and split
    uniqueItems.forEach((item) => {
      const lowerCaption = (item.caption || "").toLowerCase();
      const lowerHashtags = (item.hashtags || []).map(t => t.toLowerCase());

      // Check hashtags for "commission"
      const hasCommissionHashtag = lowerHashtags.some(tag => tag.includes("commission"));
      
      // Refined check: only category as commission if keywords are linked to a mention
      // 1. Matches "for @user"
      const hasForUsername = /for\s*@[\w._]+/i.test(item.caption || "");
      // 2. Matches "commission/comm for @user"
      const hasCommForUsername = /comm(ission)?\s*for\s*@[\w._]+/i.test(item.caption || "");
      // 3. Matches "@user commission/comm"
      const hasUsernameComm = /@[\w._]+\s*comm(ission)?/i.test(item.caption || "");

      const isCommission = hasCommissionHashtag || hasForUsername || hasCommForUsername || hasUsernameComm;
      
      const cleanItem = {
          src: item.src,
          name: item.name,
          timestamp: item.timestamp
      };

      if (isCommission) {
        commissions.push(cleanItem);
      } else {
        gallery.push(cleanItem);
      }
    });

    // 4. Update Upstash Redis
    const existingGallery: any[] = (await redis.get("gallery_media")) || [];
    const existingCommissions: any[] = (await redis.get("commissions_media")) || [];

    // Create sets for fast lookup of new item IDs/names
    const newGalleryNames = new Set(gallery.map(i => i.name));
    const newCommissionsNames = new Set(commissions.map(i => i.name));

    // CRITICAL: We must ensure items stay in only ONE list.
    // If an item is in the 'gallery' list now, it MUST be removed from 'existingCommissions'.
    // If an item is in the 'commissions' list now, it MUST be removed from 'existingGallery'.

    // 1. Build final Commissions: 
    // New commissions + (Existing Commissions minus ones that are now in gallery or about to be updated)
    const finalCommissions = [
      ...commissions,
      ...existingCommissions.filter(i => !newCommissionsNames.has(i.name) && !newGalleryNames.has(i.name))
    ]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 500);

    // 2. Build final Gallery:
    // New gallery items + (Existing Gallery items minus ones that are now in commissions or about to be updated)
    const finalGallery = [
      ...gallery,
      ...existingGallery.filter(i => !newGalleryNames.has(i.name) && !newCommissionsNames.has(i.name))
    ]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 500);

    await redis.set("gallery_media", finalGallery);
    await redis.set("commissions_media", finalCommissions);

    return NextResponse.json({
      success: true,
      message: "Media updated successfully",
      stats: {
        galleryCount: gallery.length,
        commissionsCount: commissions.length,
        totalGalleryItems: finalGallery.length,
        totalCommissionsItems: finalCommissions.length,
      },
    });

  } catch (error) {
    console.error("Error in update-media webhook:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error processing webhook" },
      { status: 500 }
    );
  }
}
