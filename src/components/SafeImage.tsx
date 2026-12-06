import React, { useState } from 'react';

interface SafeImageProps {
  src: string;
  alt: string;
  fallbackTitle: string;
  fallbackAccent?: string;
  className?: string;
  priority?: boolean;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  fallbackTitle,
  fallbackAccent = '#0284C7',
  className = 'w-full h-full object-cover',
  priority = false,
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-center p-4 text-center select-none"
        style={{
          background: `linear-gradient(135deg, ${fallbackAccent}18 0%, ${fallbackAccent}35 100%)`,
        }}
        role="img"
        aria-label={alt}
      >
        <svg
          width="40"
          height="40"
          viewBox="0 0 48 48"
          fill="none"
          aria-hidden="true"
          className="mb-1.5"
        >
          <circle cx="24" cy="24" r="20" fill={fallbackAccent} fillOpacity="0.18" />
          <path
            d="M24 12C27.5 17 33 19.5 33 25.5C33 30.5 29 34 24 34C19 34 15 30.5 15 25.5C15 19.5 20.5 17 24 12Z"
            fill={fallbackAccent}
          />
        </svg>
        <span className="font-display text-sm sm:text-base font-bold text-slate-800">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
