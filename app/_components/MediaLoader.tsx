"use client";

import { useState } from "react";
import Image from "next/image";

export default function MediaLoader({ src }: { src: string }) {
  const [loading, setLoading] = useState(true);

  return (
    <div className="relative w-full h-full aspect-square">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-pink-50/50">
          <video
            src="/animations/loader.webm"
            autoPlay
            loop
            muted
            playsInline
          />
        </div>
      )}

      <Image
        src={src}
        alt="Artwork"
        fill
        sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
        className="object-cover"
        onLoad={() => setLoading(false)}
        onError={() => setLoading(false)}
      />
    </div>
  );
}
