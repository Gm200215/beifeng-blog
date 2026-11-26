import { useState } from 'react';
import { ImageOff } from 'lucide-react';

interface CoverImageProps {
  src?: string;
  alt: string;
  aspect?: '16/9' | '4/3' | '16/10' | '1/1';
  className?: string;
  eager?: boolean;
}

const ASPECT_CLASSES: Record<NonNullable<CoverImageProps['aspect']>, string> = {
  '16/9': 'aspect-video',
  '4/3': 'aspect-[4/3]',
  '16/10': 'aspect-[16/10]',
  '1/1': 'aspect-square',
};

export function CoverImage({
  src,
  alt,
  aspect = '16/9',
  className = '',
  eager = false,
}: CoverImageProps) {
  const [failedSrc, setFailedSrc] = useState<string>();

  return (
    <div
      className={`cover-interactive relative w-full overflow-hidden bg-[var(--bg-subtle)] ${ASPECT_CLASSES[aspect]} ${className}`}
    >
      {src && src !== failedSrc ? (
        <>
          <img
            src={src}
            alt={alt}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setFailedSrc(src)}
            className="cover-img-motion h-full w-full object-cover"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/22 via-transparent to-transparent opacity-0 transition-opacity duration-400 ease-out group-hover:opacity-100"
          />
        </>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[var(--bg-subtle)] p-4 text-center text-[var(--ink-subtle)]">
          <ImageOff className="h-5 w-5 opacity-70" aria-hidden="true" />
          <span className="line-clamp-2 max-w-[18ch] text-xs font-medium">{alt}</span>
        </div>
      )}
    </div>
  );
}
