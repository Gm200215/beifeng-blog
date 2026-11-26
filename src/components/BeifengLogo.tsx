import { useState } from 'react';
import { motion } from 'motion/react';

interface BeifengLogoProps {
  siteName?: string;
  size?: 'sm' | 'md';
  avatarUrl?: string;
}

export function BeifengLogo({ siteName = '北风博客', size = 'md', avatarUrl }: BeifengLogoProps) {
  const [hovered, setHovered] = useState(false);
  const [failedAvatar, setFailedAvatar] = useState<string>();
  const badgeSize = size === 'sm' ? 'h-6 w-6 rounded-[5px]' : 'h-7 w-7 rounded-md';
  const svgSize = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';

  return (
    <motion.span
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.94 }}
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
      transition={{ type: 'spring', stiffness: 400, damping: 24 }}
      className="group/logo inline-flex items-center gap-2 select-none whitespace-nowrap shrink-0 cursor-pointer"
    >
      <span
        className={`relative inline-flex items-center justify-center border border-[var(--border)] bg-[var(--bg-subtle)] transition-colors duration-200 group-hover/logo:border-[var(--accent)] group-hover/logo:bg-[var(--bg-active)] ${badgeSize}`}
      >
        {avatarUrl && avatarUrl !== failedAvatar ? (
          <img src={avatarUrl} alt="" referrerPolicy="no-referrer" className="size-full rounded-[inherit] object-cover" onError={() => setFailedAvatar(avatarUrl)} />
        ) : (
          <svg viewBox="0 0 36 36" className={`${svgSize} overflow-visible`} aria-hidden="true">
            {/* Outer dashed orbital starlight ring */}
            <circle
              cx="18"
              cy="18"
              r="15"
              fill="none"
              stroke={hovered ? 'var(--accent)' : 'var(--border-strong)'}
              strokeWidth="1.25"
              strokeDasharray="3.5 3.5"
              className="beifeng-compass-ring transition-colors duration-200"
            />
  
            {/* Interactive 4-blade Northwind Pinwheel Star */}
            <motion.g
              animate={{
                rotate: hovered ? 135 : 0,
                scale: hovered ? 1.12 : 1,
              }}
              transition={{ type: 'spring', stiffness: 260, damping: 18 }}
              style={{ originX: '14px', originY: '14px' }}
            >
              <path
                d="M14 5.5 L16 12 L22.5 14 L16 16 L14 22.5 L12 16 L5.5 14 L12 12 Z"
                fill="var(--accent)"
              />
              <circle cx="14" cy="14" r="1.8" fill="var(--bg-card)" />
            </motion.g>
  
            {/* Animated breeze strokes sweeping diagonally & horizontally */}
            <g className="beifeng-wind-line">
              <motion.path
                d="M16 19.5 H27 C28.8 19.5 29.8 18.4 29.8 17 C29.8 15.7 28.8 14.8 27.4 14.8"
                fill="none"
                stroke="var(--ink)"
                strokeWidth="2.1"
                strokeLinecap="round"
                animate={{ x: hovered ? 2 : 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 20 }}
              />
              <motion.path
                d="M10.5 24.5 H25.5"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2"
                strokeLinecap="round"
                animate={{ x: hovered ? 3 : 0, scaleX: hovered ? 1.06 : 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 20, delay: 0.03 }}
              />
              <motion.path
                d="M14 29 H23.5 C24.8 29 25.6 29.8 25.6 30.8"
                fill="none"
                stroke="var(--gold)"
                strokeWidth="1.8"
                strokeLinecap="round"
                animate={{ x: hovered ? 2.5 : 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 20, delay: 0.06 }}
              />
            </g>
          </svg>
        )}
      </span>

      <span className="inline-flex items-baseline gap-1">
        <span
          className={`font-display font-bold tracking-tight text-[var(--ink)] transition-colors duration-200 group-hover/logo:text-[var(--accent)] ${
            size === 'sm' ? 'text-sm' : 'text-[17px]'
          }`}
        >
          {siteName}
        </span>
        {size === 'md' && (
          <motion.span
            aria-hidden="true"
            animate={{
              rotate: hovered ? 90 : 0,
              scale: hovered ? 1.25 : 1,
            }}
            transition={{ type: 'spring', stiffness: 340, damping: 18 }}
            className="inline-block text-[10px] leading-none text-[var(--accent)]"
          >
            ✦
          </motion.span>
        )}
      </span>
    </motion.span>
  );
}
