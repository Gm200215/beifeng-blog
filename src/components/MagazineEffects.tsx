import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { ArrowUp, Disc3, Moon, Sun } from 'lucide-react';
import {
  resolveScrollWalkerPose,
  resolveTrackProgressFromPointer,
} from '../lib/contentUtils';
import { UI_TEXT } from '../lib/i18n';
import { useWorkspace } from '../lib/workspaceContext';

/* 0. Full-bleed Site Custom Background with smooth spring pointer + scroll parallax */
export function SiteParallaxBackdrop({
  backgroundUrl,
  backgroundOpacity = 80,
  motionEnhanced = true,
}: {
  backgroundUrl?: string;
  backgroundOpacity?: number;
  motionEnhanced?: boolean;
}) {
  const { theme } = useWorkspace();
  const [failed, setFailed] = useState(false);

  const { scrollYProgress } = useScroll();
  const scrollParallaxY = useTransform(scrollYProgress, [0, 1], [0, motionEnhanced ? -26 : 0]);
  const smoothScrollY = useSpring(scrollParallaxY, { stiffness: 120, damping: 24, mass: 0.6 });

  const rawPointerX = useMotionValue(0);
  const rawPointerY = useMotionValue(0);
  const pointerX = useSpring(rawPointerX, { stiffness: 90, damping: 22, mass: 0.7 });
  const pointerY = useSpring(rawPointerY, { stiffness: 90, damping: 22, mass: 0.7 });
  const combinedY = useMotionTemplate`calc(${smoothScrollY}px + ${pointerY}px)`;

  useEffect(() => {
    setFailed(false);
  }, [backgroundUrl]);

  useEffect(() => {
    if (!backgroundUrl || !motionEnhanced) {
      rawPointerX.set(0);
      rawPointerY.set(0);
      return;
    }
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const onPointerMove = (e: PointerEvent) => {
      const nx = e.clientX / Math.max(window.innerWidth, 1) - 0.5;
      const ny = e.clientY / Math.max(window.innerHeight, 1) - 0.5;
      rawPointerX.set(-nx * 18);
      rawPointerY.set(-ny * 12);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [backgroundUrl, motionEnhanced, rawPointerX, rawPointerY]);

  if (!backgroundUrl || failed) return null;

  const clampedOpacity = Math.max(0, Math.min(100, backgroundOpacity)) / 100;

  return (
    <div
      aria-hidden="true"
      data-testid="site-custom-backdrop"
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden transition-colors duration-200 ${
        theme === 'dark' ? 'bg-[#0d1016]' : 'bg-[#f3eee4]'
      }`}
    >
      <motion.div
        style={
          motionEnhanced
            ? {
                x: pointerX,
                y: combinedY,
                scale: 1.07,
              }
            : { scale: 1.01 }
        }
        className="h-full w-full will-change-transform"
      >
        <img
          src={backgroundUrl}
          alt=""
          decoding="sync"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          style={{
            opacity: clampedOpacity,
            filter:
              theme === 'dark'
                ? 'brightness(0.88) contrast(1.05) saturate(1.04)'
                : 'brightness(1.04) contrast(1.02) saturate(1.06)',
          }}
          className="h-full w-full object-cover object-center transition-[opacity,filter] duration-200"
        />
      </motion.div>

      {/* Subtle atmospheric edge vignette preserving wallpaper clarity */}
      <div
        className="absolute inset-0 transition-opacity duration-200"
        style={{
          background:
            theme === 'dark'
              ? 'radial-gradient(circle at 50% 25%, rgba(10,12,16,0.08), rgba(10,12,16,0.28))'
              : 'radial-gradient(circle at 50% 20%, rgba(255,255,255,0.06), rgba(243,238,228,0.18))',
        }}
      />
    </div>
  );
}

/* 1. Top Interactive Anime Character Scroll Progress Runway */
export function ScrollProgressRibbon() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  const mascotRef = useRef<HTMLDivElement | null>(null);
  const [progress, setProgress] = useState(0);
  const [isScrolling, setIsScrolling] = useState(false);
  const [travelDist, setTravelDist] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [blink, setBlink] = useState(false);

  // Autonomous idle & interactive mascot states
  const [idleVariant, setIdleVariant] = useState<'stand' | 'look' | 'yawn' | 'note'>('stand');
  const [hoveredTrack, setHoveredTrack] = useState(false);
  const [hoveredMascot, setHoveredMascot] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragVelocity, setDragVelocity] = useState(0);
  const [isPoked, setIsPoked] = useState(false);

  const lastScrollYRef = useRef(0);
  const travelAccRef = useRef(0);
  const lastStepBucketRef = useRef(0);
  const lastDirRef = useRef<1 | -1>(1);
  const isScrollingRef = useRef(false);
  const scrollRafRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  const rafDragRef = useRef<number | null>(null);
  const pendingClientXRef = useRef<number | null>(null);
  const savedScrollBehaviorRef = useRef<string | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const pokeTimerRef = useRef<number | null>(null);
  const dragOriginRef = useRef<{ startX: number; lastX: number; moved: boolean; onMascot: boolean }>({
    startX: 0,
    lastX: 0,
    moved: false,
    onMascot: false,
  });

  const applyVisualProgress = (p: number) => {
    const pct = p * 100;
    if (railRef.current) {
      railRef.current.style.width = `${pct}%`;
    }
    if (mascotRef.current) {
      mascotRef.current.style.left = `clamp(22px, ${pct}%, calc(100% - 26px))`;
    }
  };

  // rAF-coalesced scroll tracking: updates rail & mascot directly via refs, only triggering React renders on stride steps
  useEffect(() => {
    const flushScroll = () => {
      scrollRafRef.current = null;
      if (draggingRef.current) return;
      const y = window.scrollY || 0;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const nextProgress = docHeight > 0 ? Math.min(1, Math.max(0, y / docHeight)) : 0;
      const signedDelta = y - lastScrollYRef.current;
      const delta = Math.abs(signedDelta);
      lastScrollYRef.current = y;

      applyVisualProgress(nextProgress);

      if (delta > 0.5) {
        const nextDir: 1 | -1 = signedDelta >= 0 ? 1 : -1;
        travelAccRef.current += delta;
        const stepBucket = Math.floor(travelAccRef.current / 18);

        if (nextDir !== lastDirRef.current) {
          lastDirRef.current = nextDir;
          setDirection(nextDir);
        }
        if (stepBucket !== lastStepBucketRef.current) {
          lastStepBucketRef.current = stepBucket;
          setTravelDist(travelAccRef.current);
          setProgress(nextProgress);
        }
        if (!isScrollingRef.current) {
          isScrollingRef.current = true;
          setIsScrolling(true);
          setIdleVariant('stand');
        }
        if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = window.setTimeout(() => {
          isScrollingRef.current = false;
          setIsScrolling(false);
          setProgress(nextProgress);
        }, 180);
      } else {
        setProgress(nextProgress);
      }
    };

    const onScroll = () => {
      if (draggingRef.current || scrollRafRef.current !== null) return;
      scrollRafRef.current = window.requestAnimationFrame(flushScroll);
    };

    lastScrollYRef.current = window.scrollY || 0;
    flushScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => onScroll())
        : null;
    if (ro && document.body) ro.observe(document.body);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      ro?.disconnect();
      if (scrollRafRef.current !== null) window.cancelAnimationFrame(scrollRafRef.current);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      if (pokeTimerRef.current) window.clearTimeout(pokeTimerRef.current);
      if (rafDragRef.current !== null) window.cancelAnimationFrame(rafDragRef.current);
      if (savedScrollBehaviorRef.current !== null) {
        document.documentElement.style.scrollBehavior = savedScrollBehaviorRef.current;
        savedScrollBehaviorRef.current = null;
      }
    };
  }, []);

  // Periodic anime eye blink
  useEffect(() => {
    const timer = window.setInterval(() => {
      setBlink(true);
      window.setTimeout(() => setBlink(false), 140);
    }, 3400);
    return () => window.clearInterval(timer);
  }, []);

  // Autonomous idle state cycle when standing quietly
  useEffect(() => {
    if (isScrolling || dragging || hoveredTrack || hoveredMascot || isPoked) {
      return;
    }
    const variants: Array<'stand' | 'look' | 'note' | 'yawn'> = ['stand', 'look', 'note', 'yawn'];
    const timer = window.setInterval(() => {
      setIdleVariant((prev) => {
        const idx = variants.indexOf(prev);
        return variants[(idx + 1) % variants.length];
      });
    }, 4200);
    return () => window.clearInterval(timer);
  }, [isScrolling, dragging, hoveredTrack, hoveredMascot, isPoked]);

  const scrollToProgress = (targetProgress: number, behavior: 'auto' | 'smooth' = 'auto') => {
    const clamped = Math.max(0, Math.min(1, targetProgress));
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    if (docHeight > 0) {
      const targetY = Math.round(clamped * docHeight);
      window.scrollTo({ top: targetY, behavior });
      lastScrollYRef.current = targetY;
    }
    applyVisualProgress(clamped);
    setProgress(clamped);
  };

  const computePointerProgress = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return progress;
    return resolveTrackProgressFromPointer({
      clientX,
      trackLeft: rect.left,
      trackWidth: rect.width,
      padLeftPx: 22,
      padRightPx: 26,
    });
  };

  const triggerPoke = () => {
    setIsPoked(true);
    if (pokeTimerRef.current) window.clearTimeout(pokeTimerRef.current);
    pokeTimerRef.current = window.setTimeout(() => {
      setIsPoked(false);
    }, 950);
  };

  const flushDragFrame = () => {
    rafDragRef.current = null;
    const clientX = pendingClientXRef.current;
    if (clientX === null || !draggingRef.current) return;

    const dx = clientX - dragOriginRef.current.lastX;
    dragOriginRef.current.lastX = clientX;

    if (dragOriginRef.current.moved || !dragOriginRef.current.onMascot) {
      const nextP = computePointerProgress(clientX);
      if (Math.abs(dx) > 0.3) {
        setDirection(dx >= 0 ? 1 : -1);
        setTravelDist((d) => d + Math.abs(dx) * 2.2);
      }
      setDragVelocity(dx);
      scrollToProgress(nextP, 'auto');
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const targetEl = e.target as HTMLElement | null;
    const onMascot = Boolean(targetEl?.closest('[data-mascot-hit="true"]'));

    dragOriginRef.current = {
      startX: e.clientX,
      lastX: e.clientX,
      moved: false,
      onMascot,
    };
    pendingClientXRef.current = e.clientX;

    if (savedScrollBehaviorRef.current === null) {
      savedScrollBehaviorRef.current = document.documentElement.style.scrollBehavior;
    }
    document.documentElement.style.scrollBehavior = 'auto';

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if pointer capture unavailable in synthetic events
    }

    draggingRef.current = true;
    setDragging(true);
    setIsScrolling(false);
    setIdleVariant('stand');
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);

    if (!onMascot) {
      const nextP = computePointerProgress(e.clientX);
      setDirection(nextP >= progress ? 1 : -1);
      scrollToProgress(nextP, 'auto');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;

    if (Math.abs(e.clientX - dragOriginRef.current.startX) > 3) {
      dragOriginRef.current.moved = true;
    }
    pendingClientXRef.current = e.clientX;
    if (rafDragRef.current === null) {
      rafDragRef.current = window.requestAnimationFrame(flushDragFrame);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    if (rafDragRef.current !== null) {
      window.cancelAnimationFrame(rafDragRef.current);
      flushDragFrame();
    }

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    draggingRef.current = false;
    pendingClientXRef.current = null;
    if (savedScrollBehaviorRef.current !== null) {
      document.documentElement.style.scrollBehavior = savedScrollBehaviorRef.current;
      savedScrollBehaviorRef.current = null;
    }

    const { moved, onMascot } = dragOriginRef.current;
    setDragging(false);
    setDragVelocity(0);
    lastScrollYRef.current = window.scrollY || 0;

    if (!moved && onMascot) {
      triggerPoke();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      setDirection(1);
      scrollToProgress(Math.min(1, progress + 0.05), 'smooth');
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      setDirection(-1);
      scrollToProgress(Math.max(0, progress - 0.05), 'smooth');
    } else if (e.key === 'Home') {
      e.preventDefault();
      setDirection(-1);
      scrollToProgress(0, 'smooth');
    } else if (e.key === 'End') {
      e.preventDefault();
      setDirection(1);
      scrollToProgress(1, 'smooth');
    }
  };

  const interactionMode: 'none' | 'hover' | 'drag' | 'poke' = dragging
    ? 'drag'
    : isPoked
      ? 'poke'
      : hoveredTrack || hoveredMascot
        ? 'hover'
        : 'none';

  const pose = resolveScrollWalkerPose({
    progress,
    isScrolling,
    travelDistancePx: travelDist,
    direction,
    interaction: interactionMode,
    idleVariant,
    dragVelocity,
  });

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="页面阅读进度与快速跳转"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pose.pct}
      aria-valuetext={`${pose.pct}%`}
      data-testid="anime-scroll-progress"
      data-walker-state={pose.state}
      data-walker-facing={pose.facing}
      data-scroll-pct={pose.pct}
      onPointerEnter={() => setHoveredTrack(true)}
      onPointerLeave={() => {
        if (!draggingRef.current) {
          setHoveredTrack(false);
          setHoveredMascot(false);
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      className={`pointer-events-none absolute inset-x-0 bottom-0 h-[22px] select-none overflow-visible touch-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]`}
    >
      {/* Interactive Bottom Hit Strip for click-to-jump along the header bottom border */}
      <div
        className={`pointer-events-auto absolute inset-x-0 -bottom-1 h-[10px] ${
          dragging ? 'cursor-grabbing' : 'cursor-pointer'
        }`}
      />

      {/* Sleek Minimal Track Rail */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--ink)]/10 dark:bg-white/12" />

      {/* Smooth Filled Progress Rail (ref-driven for zero-lag scroll) */}
      <div
        ref={railRef}
        style={{ width: `${progress * 100}%` }}
        className="pointer-events-none absolute bottom-0 left-0 h-[2px] bg-gradient-to-r from-[var(--accent)] to-[#f06d47]"
      />

      {/* Interactive Chibi Anime Character walking cleanly on the header bottom line */}
      <div
        ref={mascotRef}
        data-mascot-hit="true"
        data-testid="anime-scroll-mascot"
        onPointerEnter={() => setHoveredMascot(true)}
        onPointerLeave={() => setHoveredMascot(false)}
        style={{
          left: `clamp(22px, ${progress * 100}%, calc(100% - 26px))`,
        }}
        className={`pointer-events-auto hidden md:block absolute bottom-[1px] -translate-x-1/2 px-1.5 ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div
          className={`relative flex items-end ${
            pose.state === 'idle' || pose.state === 'resting' ? 'mascot-idle-breathe' : ''
          }`}
        >
          {/* Floating State Symbol (♡, ♪, zZ, ★, ✦) */}
          {pose.badgeSymbol && (
            <span
              className="mascot-float-symbol pointer-events-none absolute -top-1.5 right-0 font-mono text-[9px] font-bold leading-none text-[var(--accent)] drop-shadow-xs"
            >
              {pose.badgeSymbol}
            </span>
          )}

          {/* Cute 22x19px Compact Chibi Anime Character SVG */}
          <svg
            width="22"
            height="19"
            viewBox="0 0 30 25"
            fill="none"
            style={{
              transform: `translate3d(0, ${pose.bobY}px, 0) scale(${pose.scaleX * pose.facing}, ${pose.scaleY}) rotate(${pose.leanDeg}deg)`,
              transformOrigin: '15px 23px',
              transition: dragging ? 'none' : 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className="overflow-visible drop-shadow-[0_1px_2px_rgba(23,22,21,0.28)]"
          >
            {/* Back Leg */}
            <g
              style={{
                transform: `rotate(${-pose.legSwingDeg}deg)`,
                transformOrigin: '14px 18px',
                transition: dragging ? 'none' : 'transform 80ms linear',
              }}
            >
              <line x1="13.5" y1="18" x2="12.5" y2="23" stroke="#2D2622" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M11.5 23H14.3" stroke="#E85A34" strokeWidth="2" strokeLinecap="round" />
            </g>

            {/* Front Leg */}
            <g
              style={{
                transform: `rotate(${pose.legSwingDeg}deg)`,
                transformOrigin: '16px 18px',
                transition: dragging ? 'none' : 'transform 80ms linear',
              }}
            >
              <line x1="16.2" y1="18" x2="17.4" y2="23" stroke="#171615" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M16.4 23H19.4" stroke="#E85A34" strokeWidth="2" strokeLinecap="round" />
            </g>

            {/* Fluttering Anime Scarf Tail */}
            <g
              className={pose.state === 'idle' || pose.state === 'resting' ? 'mascot-scarf-sway' : ''}
              style={{
                transform: `rotate(${pose.scarfWaveDeg}deg)`,
                transformOrigin: '12px 13px',
                transition: dragging ? 'none' : 'transform 90ms ease-out',
              }}
            >
              <path
                d="M12 12.8C8.6 12.1 5 13.1 2.8 14.8C5.3 15.6 8.5 15.1 11.5 14.2Z"
                fill="#E85A34"
              />
            </g>

            {/* Back Arm */}
            <g
              style={{
                transform: `rotate(${-pose.armSwingDeg}deg)`,
                transformOrigin: '14px 13.5px',
                transition: dragging ? 'none' : 'transform 80ms linear',
              }}
            >
              <line x1="13.5" y1="13.5" x2="11.2" y2="17.4" stroke="#F06D47" strokeWidth="2" strokeLinecap="round" />
            </g>

            {/* Cozy Haori / Jacket Torso */}
            <path
              d="M11.5 12.8C11.5 12.2 12 11.8 12.7 11.8H17.6C18.3 11.8 18.8 12.2 18.9 12.9L19.5 18.4H10.9L11.5 12.8Z"
              fill="#FAF6EE"
              stroke="#171615"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {/* Scarf Collar */}
            <rect x="11.4" y="11.3" width="7.6" height="2.4" rx="1.2" fill="#E85A34" />

            {/* Front Arm (waves on hover/poke/arrive, swings on walk, reaches on drag) */}
            <g
              style={{
                transform: `rotate(${pose.armSwingDeg}deg)`,
                transformOrigin: '16.5px 13.5px',
                transition: dragging ? 'none' : 'transform 100ms ease-out',
              }}
            >
              <line x1="16.8" y1="13.6" x2="19.3" y2="17.3" stroke="#E85A34" strokeWidth="2" strokeLinecap="round" />
              <circle cx="19.4" cy="17.5" r="1.15" fill="#FFE6D5" />
            </g>

            {/* Chibi Head + Anime Hair */}
            <circle cx="15.5" cy="7.4" r="4.9" fill="#FFE8D6" stroke="#171615" strokeWidth="1.1" />
            {/* Silver-white Bob Hair */}
            <path
              d="M10.3 7.5C10.3 4.2 12.6 2 15.8 2C18.8 2 20.7 4 20.7 7C19.3 6 18 5.2 16.2 5.4C14.6 5.6 13.2 7 11.7 7.6C11.2 7.8 10.6 7.9 10.3 7.5Z"
              fill="#F5EFE6"
              stroke="#171615"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
            {/* Back Hair Tuft */}
            <path
              d="M10.7 6C9 6 7.8 7.2 7.5 8.9C8.8 9.1 10 8.5 10.7 7.6Z"
              fill="#ECE3D5"
              stroke="#171615"
              strokeWidth="1"
              strokeLinejoin="round"
            />
            {/* Star Hairpin */}
            <circle cx="13.2" cy="4.9" r="1.2" fill="#E85A34" />

            {/* Dynamic Anime Facial Expressions */}
            {pose.expression === 'surprised' ? (
              <>
                <circle cx="16" cy="7.8" r="1" fill="#171615" />
                <circle cx="18.7" cy="7.8" r="0.95" fill="#171615" />
                <circle cx="15.7" cy="7.4" r="0.35" fill="#FFFFFF" />
                <circle cx="18.4" cy="7.4" r="0.35" fill="#FFFFFF" />
                <circle cx="17.4" cy="9.9" r="0.65" fill="#E85A34" />
              </>
            ) : pose.expression === 'happy' || pose.expression === 'excited' ? (
              <>
                <path d="M15.1 8.1Q16 6.9 16.9 8.1" stroke="#171615" strokeWidth="1.1" strokeLinecap="round" fill="none" />
                <path d="M17.8 8.1Q18.7 6.9 19.6 8.1" stroke="#171615" strokeWidth="1.1" strokeLinecap="round" fill="none" />
                <path d="M16.7 9.6Q17.4 10.3 18.1 9.6" stroke="#E85A34" strokeWidth="0.9" strokeLinecap="round" fill="none" />
              </>
            ) : pose.expression === 'relaxed' || blink ? (
              <>
                <line x1="15.3" y1="7.9" x2="16.7" y2="7.9" stroke="#171615" strokeWidth="1.05" strokeLinecap="round" />
                <line x1="18.1" y1="7.9" x2="19.3" y2="7.9" stroke="#171615" strokeWidth="1.05" strokeLinecap="round" />
                {pose.expression === 'relaxed' && (
                  <circle cx="17.4" cy="9.8" r="0.45" fill="#E85A34" opacity="0.8" />
                )}
              </>
            ) : (
              <>
                <ellipse cx="16" cy="7.9" rx="0.72" ry="1.08" fill="#171615" />
                <ellipse cx="18.7" cy="7.9" rx="0.68" ry="1.08" fill="#171615" />
                <circle cx="15.8" cy="7.45" r="0.28" fill="#FFFFFF" />
                <circle cx="18.5" cy="7.45" r="0.28" fill="#FFFFFF" />
              </>
            )}

            {/* Cheek Blush */}
            <ellipse
              cx="15.1"
              cy="9.3"
              rx="0.9"
              ry="0.48"
              fill="#FB7299"
              opacity={pose.expression === 'happy' || pose.expression === 'excited' ? 0.78 : 0.55}
            />
          </svg>
        </div>
      </div>
    </div>
  );
}

/* 1.5 Spatial 3D Interactive Depth Card with Spring Tilt, Restrained Slanted Cursor Sheen & Cover Parallax */
export function InteractiveDepthCard({
  children,
  className = '',
  maxTilt = 4.2,
  liftPx = -6,
}: {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  liftPx?: number;
  index?: number;
}) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rawSheenPos = useMotionValue(50);
  const rawSheenOpacity = useMotionValue(0);

  const rotateX = useSpring(rawRotateX, { stiffness: 240, damping: 24, mass: 0.7 });
  const rotateY = useSpring(rawRotateY, { stiffness: 240, damping: 24, mass: 0.7 });
  // Smooth, restrained spring following the cursor along the slanted diagonal axis
  const sheenPos = useSpring(rawSheenPos, { stiffness: 96, damping: 24, mass: 0.85 });
  const sheenOpacity = useSpring(rawSheenOpacity, { stiffness: 120, damping: 26 });
  const sheenTransform = useTransform(
    sheenPos,
    (v) => `translate3d(${v.toFixed(2)}%, 0, 0) skewX(-28deg)`
  );

  const computeDiagonalTrack = (px: number, py: number) => {
    // Project pointer smoothly along the tilted diagonal plane across the card
    const diag = Math.min(1, Math.max(0, px * 0.78 + py * 0.22));
    return -38 + diag * 156;
  };

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const target = computeDiagonalTrack(px, py);
    rawSheenPos.jump(target);
    rawSheenOpacity.set(1);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const nx = (px - 0.5) * 2;
    const ny = (py - 0.5) * 2;
    rawRotateY.set(nx * maxTilt);
    rawRotateX.set(-ny * maxTilt);
    rawSheenPos.set(computeDiagonalTrack(px, py));
    rawSheenOpacity.set(1);
    el.style.setProperty('--px', nx.toFixed(3));
    el.style.setProperty('--py', ny.toFixed(3));
  };

  const handlePointerLeave = () => {
    rawRotateX.set(0);
    rawRotateY.set(0);
    rawSheenOpacity.set(0);
    const el = cardRef.current;
    if (el) {
      el.style.setProperty('--px', '0');
      el.style.setProperty('--py', '0');
    }
  };

  return (
    <div className={`spatial-tilt-stage ${className}`}>
      <motion.div
        ref={cardRef}
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        whileHover={{ y: liftPx }}
        whileTap={{ scale: 0.988 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        className="group relative h-full rounded-lg will-change-transform"
      >
        {children}
        <div aria-hidden="true" className="card-shine-sweep z-10 rounded-lg">
          <motion.span
            style={{
              transform: sheenTransform,
              opacity: sheenOpacity,
            }}
            className="card-shine-ribbon"
          />
        </div>
      </motion.div>
    </div>
  );
}

/* 2. Vibrant On-Demand 60fps Canvas Click Fireworks (capture-phase, dual rings + 24 festive sparks/stars/streaks) */
interface FireworkParticle {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  decay: number;
  gravity: number;
  drag: number;
  kind: 'dot' | 'star' | 'streak' | 'diamond';
  rotation: number;
  rotSpeed: number;
}

interface FireworkRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  lineWidth: number;
  color: string;
}

export function ClickInkSparks({ enabled = true }: { enabled?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = [
      '#E85A34',
      '#F59E0B',
      '#FB7185',
      '#FDBA74',
    ];
    const particles: FireworkParticle[] = [];
    const rings: FireworkRing[] = [];
    let rafId: number | null = null;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const drawFourPointStar = (x: number, y: number, r: number, rot: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      const inner = r * 0.3;
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? r : inner;
        const a = (Math.PI / 4) * i;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawDiamond = (x: number, y: number, r: number, rot: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.25);
      ctx.lineTo(r * 0.72, 0);
      ctx.lineTo(0, r * 1.25);
      ctx.lineTo(-r * 0.72, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const tick = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      // Single delicate expanding ripple ring
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        ring.radius += (ring.maxRadius - ring.radius) * 0.17 + 0.65;
        ring.alpha *= 0.86;
        if (ring.alpha <= 0.02 || ring.radius >= ring.maxRadius) {
          rings.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = ring.alpha;
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = ring.lineWidth;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Restrained, crisp mini-firework sparks
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.prevX = p.x;
        p.prevY = p.y;
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.rotSpeed;
        p.alpha -= p.decay;

        if (p.alpha <= 0.02) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.fillStyle = p.color;
        ctx.strokeStyle = p.color;

        if (p.kind === 'streak') {
          const tailX = p.prevX - p.vx * 1.1;
          const tailY = p.prevY - p.vy * 1.1;
          ctx.globalAlpha = Math.max(0, p.alpha * 0.85);
          ctx.lineWidth = Math.max(1.15, p.radius * 0.65);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        } else if (p.kind === 'star') {
          ctx.globalAlpha = Math.max(0, p.alpha * 0.16);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * 1.65, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = Math.max(0, p.alpha * 0.92);
          drawFourPointStar(p.x, p.y, p.radius * 1.45, p.rotation);
        } else if (p.kind === 'diamond') {
          ctx.globalAlpha = Math.max(0, p.alpha * 0.88);
          drawDiamond(p.x, p.y, p.radius * 1.05, p.rotation);
        } else {
          const r = p.radius * (0.45 + p.alpha * 0.55);
          ctx.globalAlpha = Math.max(0, p.alpha * 0.9);
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (particles.length > 0 || rings.length > 0) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        rafId = null;
      }
    };

    const spawnFirework = (x: number, y: number) => {
      const count = 7 + Math.floor(Math.random() * 3); // 7-9 restrained sparks
      const ringColor = palette[Math.floor(Math.random() * 2)];

      rings.push({
        x,
        y,
        radius: 3,
        maxRadius: 26 + Math.random() * 8,
        alpha: 0.44,
        lineWidth: 1.15,
        color: ringColor,
      });

      const baseAngle = Math.random() * Math.PI * 2;
      for (let i = 0; i < count; i++) {
        const angle = baseAngle + (Math.PI * 2 * i) / count + (Math.random() * 0.4 - 0.2);
        const speed = 1.7 + Math.random() * 2.4;
        const kind: FireworkParticle['kind'] =
          i === 0 || i === 4 ? 'star' : i % 3 === 1 ? 'streak' : i === 2 ? 'diamond' : 'dot';
        particles.push({
          x,
          y,
          prevX: x,
          prevY: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.45,
          radius: kind === 'star' ? 2.3 + Math.random() * 0.8 : 1.5 + Math.random() * 1.1,
          color: palette[(i + Math.floor(Math.random() * 2)) % palette.length],
          alpha: 0.95,
          decay: 0.028 + Math.random() * 0.014,
          gravity: 0.06,
          drag: 0.928,
          kind,
          rotation: Math.random() * Math.PI,
          rotSpeed: (Math.random() - 0.5) * 0.14,
        });
      }

      if (particles.length > 80) {
        particles.splice(0, particles.length - 80);
      }
      if (rings.length > 4) {
        rings.splice(0, rings.length - 4);
      }

      if (rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const target = e.target as HTMLElement | null;
      if (
        !target ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
        target.closest('[contenteditable="true"]')
      ) {
        return;
      }
      spawnFirework(e.clientX, e.clientY);
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', onPointerDown, { capture: true });
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="click-fireworks-canvas"
      className="pointer-events-none fixed inset-0 z-[9999]"
    />
  );
}

/* 3. Poetize-style Typewriter Motto with blinking vermilion cursor */
export function TypewriterMotto({
  lines,
  className = '',
}: {
  lines: string[];
  className?: string;
}) {
  const [lineIdx, setLineIdx] = useState(0);
  const [charIdx, setCharIdx] = useState(lines[0]?.length || 0);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setLineIdx(0);
    setCharIdx(lines[0]?.length || 0);
    setDeleting(false);
  }, [lines]);

  useEffect(() => {
    if (!lines.length) return;
    const current = lines[lineIdx % lines.length] || '';
    let delay = deleting ? 36 : 85;

    if (!deleting && charIdx >= current.length) {
      delay = 2800;
    } else if (deleting && charIdx <= 0) {
      delay = 360;
    }

    const timer = window.setTimeout(() => {
      if (!deleting && charIdx < current.length) {
        setCharIdx((c) => c + 1);
      } else if (!deleting && charIdx >= current.length) {
        setDeleting(true);
      } else if (deleting && charIdx > 0) {
        setCharIdx((c) => c - 1);
      } else {
        setDeleting(false);
        setLineIdx((i) => (i + 1) % lines.length);
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [lines, lineIdx, charIdx, deleting]);

  const currentLine = lines[lineIdx % lines.length] || '';
  const visible = currentLine.slice(0, charIdx);

  return (
    <span className={`inline-flex items-center ${className}`}>
      <span>{visible}</span>
      <span
        aria-hidden="true"
        className="caret-blink ml-1 inline-block h-[1.05em] w-[2px] bg-[var(--accent)] align-middle"
      />
    </span>
  );
}

/* 4. Dual animated SVG sine wave along bottom of Hero melting into canvas */
export function HeroWaveDivider() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-10 overflow-hidden sm:h-12"
    >
      <svg
        viewBox="0 0 1200 60"
        preserveAspectRatio="none"
        className="wave-layer-2 absolute bottom-0 left-0 h-full w-[200%] opacity-55"
      >
        <path
          d="M0,28 C150,55 300,5 450,30 C600,55 750,5 900,30 C1050,55 1200,15 1200,28 L1200,60 L0,60 Z"
          fill="var(--bg-card)"
          opacity="0.4"
        />
      </svg>
      <svg
        viewBox="0 0 1200 60"
        preserveAspectRatio="none"
        className="wave-layer-1 absolute bottom-0 left-0 h-full w-[200%]"
      >
        <path
          d="M0,34 C150,8 300,54 450,32 C600,10 750,54 900,32 C1050,10 1200,46 1200,34 L1200,60 L0,60 Z"
          fill="var(--bg-card)"
          opacity="0.78"
        />
      </svg>
    </div>
  );
}

/* 4.5 Ambient drifting golden starlight fireflies inside Hero */
const HERO_STARLETS = [
  { left: '10%', top: '24%', size: 4, dx: 14, dy: -16, dur: 4.8, delay: 0 },
  { left: '24%', top: '62%', size: 3.5, dx: -12, dy: -14, dur: 5.4, delay: 0.6 },
  { left: '40%', top: '26%', size: 5.5, dx: 16, dy: -18, dur: 6.1, delay: 1.1 },
  { left: '56%', top: '54%', size: 4, dx: -14, dy: -12, dur: 4.6, delay: 0.4 },
  { left: '72%', top: '22%', size: 5, dx: 12, dy: -15, dur: 5.8, delay: 1.5 },
  { left: '86%', top: '58%', size: 3.5, dx: -10, dy: -18, dur: 5.0, delay: 0.9 },
  { left: '92%', top: '32%', size: 4.5, dx: -14, dy: -12, dur: 4.4, delay: 0.2 },
];

export function HeroStarlightDrift() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
      {HERO_STARLETS.map((s, idx) => (
        <motion.span
          key={idx}
          style={{ left: s.left, top: s.top, width: s.size, height: s.size }}
          animate={{
            x: [0, s.dx, -s.dx * 0.5, 0],
            y: [0, s.dy, s.dy * 0.4, 0],
            opacity: [0.28, 0.95, 0.48, 0.28],
            scale: [0.85, 1.4, 1, 0.85],
          }}
          transition={{
            duration: s.dur,
            repeat: Infinity,
            ease: 'easeInOut',
            delay: s.delay,
          }}
          className="absolute rounded-full bg-[#ffd6b8] shadow-[0_0_10px_rgba(240,109,71,0.85)]"
        />
      ))}
    </div>
  );
}

/* 5. Editorial Issue Ticker Marquee */
export function MagazineTicker({
  items,
  onNavigate,
}: {
  items: Array<{ label: string; href: string; external?: boolean }>;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  const repeated = [...items, ...items];

  return (
    <div className="glass-panel flex items-center overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg-card)] px-3 py-2 text-xs shadow-[0_4px_16px_-8px_rgba(23,22,21,0.14)]">
      <div className="mr-3 flex shrink-0 items-center gap-1.5 border-r border-[var(--border)] pr-3 text-[11px] font-semibold text-[var(--accent)]">
        <Disc3 className="h-3.5 w-3.5 animate-[spin_8s_linear_infinite]" aria-hidden="true" />
        <span>{lang === 'en' ? 'FEED' : '近期速递'}</span>
      </div>

      <div className="marquee-wrap min-w-0 flex-1 overflow-hidden">
        <div className="marquee-track items-center gap-6">
          {repeated.map((item, idx) => (
            <a
              key={`${item.label}-${idx}`}
              href={item.href}
              target={item.external ? '_blank' : undefined}
              rel={item.external ? 'noopener noreferrer' : undefined}
              onClick={(e) => {
                if (!item.external) {
                  e.preventDefault();
                  onNavigate(item.href);
                }
              }}
              className="inline-flex items-center gap-2 whitespace-nowrap text-[var(--ink-muted)] transition-colors hover:text-[var(--accent)]"
            >
              <span className="text-[10px] text-[var(--accent)]" aria-hidden="true">
                ✦
              </span>
              <span>{item.label}</span>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

/* 6. Floating Bottom-Right Stack: Theme & Language Dock above Back-to-Top Ring (zero scroll re-renders) */
export function FloatingEditorialDock() {
  const { lang, toggleLang, theme, toggleTheme } = useWorkspace();
  const t = UI_TEXT[lang];
  const [visible, setVisible] = useState(false);
  const visibleRef = useRef(false);
  const ringRef = useRef<SVGCircleElement | null>(null);
  const scrollRafRef = useRef<number | null>(null);

  const radius = 15;
  const circumference = 2 * Math.PI * radius;

  useEffect(() => {
    const flushScroll = () => {
      scrollRafRef.current = null;
      const y = window.scrollY || 0;
      const nextVisible = y > 180;
      if (nextVisible !== visibleRef.current) {
        visibleRef.current = nextVisible;
        setVisible(nextVisible);
      }
      if (ringRef.current) {
        const docHeight = document.documentElement.scrollHeight - window.innerHeight;
        const p = docHeight > 0 ? Math.min(1, Math.max(0, y / docHeight)) : 0;
        ringRef.current.style.strokeDashoffset = String(circumference * (1 - p));
      }
    };

    const onScroll = () => {
      if (scrollRafRef.current !== null) return;
      scrollRafRef.current = window.requestAnimationFrame(flushScroll);
    };

    flushScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (scrollRafRef.current !== null) window.cancelAnimationFrame(scrollRafRef.current);
    };
  }, [circumference]);

  return (
    <div className="fixed bottom-3 right-3 sm:bottom-4 sm:right-4 z-40 flex flex-col items-center gap-2">
      <div className="glass-panel flex flex-col items-center gap-0.5 rounded-md border border-[var(--border)] bg-[var(--bg-card)]/95 p-1 shadow-[0_8px_24px_-8px_rgba(23,22,21,0.22)] backdrop-blur-md">
        <motion.button
          type="button"
          whileHover={{ scale: 1.12 }}
          whileTap={{ scale: 0.88 }}
          transition={{ type: 'spring', stiffness: 460, damping: 22 }}
          onClick={toggleTheme}
          title={theme === 'light' ? t.darkMode : t.lightMode}
          aria-label={theme === 'light' ? t.darkMode : t.lightMode}
          className="inline-flex h-7 w-7 items-center justify-center rounded-[5px] text-[var(--ink)] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--accent)] cursor-pointer"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={theme}
              initial={{ rotate: -65, scale: 0.6, opacity: 0 }}
              animate={{ rotate: 0, scale: 1, opacity: 1 }}
              exit={{ rotate: 65, scale: 0.6, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="inline-flex"
            >
              {theme === 'light' ? (
                <Moon className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              )}
            </motion.span>
          </AnimatePresence>
        </motion.button>

        <span className="h-px w-3.5 bg-[var(--border)]/70" aria-hidden="true" />

        <motion.button
          type="button"
          whileHover={{ scale: 1.12 }}
          whileTap={{ scale: 0.88 }}
          transition={{ type: 'spring', stiffness: 460, damping: 22 }}
          onClick={toggleLang}
          title={lang === 'zh' ? 'Switch to English' : '切换为中文'}
          aria-label={lang === 'zh' ? 'Switch to English' : '切换为中文'}
          className="inline-flex h-7 w-7 items-center justify-center rounded-[5px] font-mono text-[10px] font-bold text-[var(--ink)] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--accent)] cursor-pointer"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={lang}
              initial={{ y: 5, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -5, opacity: 0 }}
              transition={{ duration: 0.16 }}
            >
              {lang === 'zh' ? 'EN' : '中'}
            </motion.span>
          </AnimatePresence>
        </motion.button>
      </div>

      <AnimatePresence>
        {visible && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.72, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.72, y: 10 }}
            whileHover={{ scale: 1.08, y: -2 }}
            whileTap={{ scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            title={lang === 'en' ? 'Back to top' : '回到顶部'}
            aria-label={lang === 'en' ? 'Back to top' : '回到顶部'}
            className="glass-panel relative flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg-card)]/95 text-[var(--ink)] shadow-md backdrop-blur-md hover:text-[var(--accent)] cursor-pointer"
          >
            <svg
              viewBox="0 0 36 36"
              className="absolute inset-0 h-full w-full -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="18"
                cy="18"
                r={radius}
                fill="none"
                stroke="var(--border)"
                strokeWidth="2"
              />
              <circle
                ref={ringRef}
                cx="18"
                cy="18"
                r={radius}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2"
                strokeDasharray={circumference}
                strokeDashoffset={circumference}
                strokeLinecap="round"
              />
            </svg>
            <ArrowUp className="relative z-10 h-4 w-4" aria-hidden="true" />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
