import React, { useCallback, useEffect, useRef, useState } from 'react';
import { extractStudentFirstName } from '../utils/userNameParser';
import { JarvisCoreOrb } from './JarvisCoreOrb';

interface FloatingMedicalAiButtonProps {
  onOpen: () => void;
  studentName?: string;
  studentEmail?: string;
}

const BUTTON_SIZE = 64;
const EDGE_MARGIN = 16;
const TOP_SAFE_MARGIN = 76;
const BOTTOM_SAFE_MARGIN = 20;
const DRAG_THRESHOLD_PX = 6;

function getBottomSafeMargin(): number {
  if (typeof window !== 'undefined' && window.innerWidth < 768) {
    return 80;
  }
  return BOTTOM_SAFE_MARGIN;
}

function clampY(y: number, viewportH: number): number {
  const bottomSafe = getBottomSafeMargin();
  const maxY = Math.max(TOP_SAFE_MARGIN, viewportH - BUTTON_SIZE - bottomSafe);
  return Math.min(Math.max(TOP_SAFE_MARGIN, y), maxY);
}

function snapToHorizontalEdge(x: number, viewportW: number): number {
  const center = x + BUTTON_SIZE / 2;
  const maxRight = Math.max(EDGE_MARGIN, viewportW - BUTTON_SIZE - EDGE_MARGIN);
  return center < viewportW / 2 ? EDGE_MARGIN : maxRight;
}

export function FloatingMedicalAiButton({
  onOpen,
  studentName,
  studentEmail,
}: FloatingMedicalAiButtonProps) {
  const studentFirstName = extractStudentFirstName(studentName, studentEmail);
  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') {
      return { x: 16, y: 120 };
    }
    const defaultOffset = window.innerWidth < 768 ? 84 : 28;
    return {
      x: Math.max(EDGE_MARGIN, window.innerWidth - BUTTON_SIZE - EDGE_MARGIN),
      y: clampY(window.innerHeight - BUTTON_SIZE - defaultOffset, window.innerHeight),
    };
  });

  const [isDragging, setIsDragging] = useState(false);

  const dragStateRef = useRef<{
    active: boolean;
    mode: 'touch' | 'mouse' | null;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    maxMoved: number;
    latestX: number;
    latestY: number;
  }>({
    active: false,
    mode: null,
    startClientX: 0,
    startClientY: 0,
    originX: 0,
    originY: 0,
    maxMoved: 0,
    latestX: 0,
    latestY: 0,
  });

  useEffect(() => {
    const handleResize = () => {
      setPosition((prev) => ({
        x: snapToHorizontalEdge(prev.x, window.innerWidth),
        y: clampY(prev.y, window.innerHeight),
      }));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const beginDrag = useCallback(
    (clientX: number, clientY: number, mode: 'touch' | 'mouse') => {
      dragStateRef.current = {
        active: true,
        mode,
        startClientX: clientX,
        startClientY: clientY,
        originX: position.x,
        originY: position.y,
        maxMoved: 0,
        latestX: position.x,
        latestY: position.y,
      };
      setIsDragging(true);
    },
    [position.x, position.y]
  );

  const moveDrag = useCallback((clientX: number, clientY: number) => {
    const state = dragStateRef.current;
    if (!state.active) return;

    const dx = clientX - state.startClientX;
    const dy = clientY - state.startClientY;
    const dist = Math.hypot(dx, dy);
    if (dist > state.maxMoved) {
      state.maxMoved = dist;
    }

    const nextX = Math.min(
      Math.max(8, state.originX + dx),
      Math.max(8, window.innerWidth - BUTTON_SIZE - 8)
    );
    const nextY = clampY(state.originY + dy, window.innerHeight);

    state.latestX = nextX;
    state.latestY = nextY;
    setPosition({ x: nextX, y: nextY });
  }, []);

  const finishDrag = useCallback(() => {
    const state = dragStateRef.current;
    if (!state.active) return;

    const wasTap = state.maxMoved < DRAG_THRESHOLD_PX;
    state.active = false;
    state.mode = null;
    setIsDragging(false);

    setPosition({
      x: snapToHorizontalEdge(state.latestX, window.innerWidth),
      y: clampY(state.latestY, window.innerHeight),
    });

    if (wasTap) {
      onOpen();
    }
  }, [onOpen]);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (dragStateRef.current.active && dragStateRef.current.mode === 'mouse') {
        moveDrag(e.clientX, e.clientY);
      }
    };
    const onMouseUp = () => {
      if (dragStateRef.current.active && dragStateRef.current.mode === 'mouse') {
        finishDrag();
      }
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [finishDrag, moveDrag]);

  const handleTouchStart = (e: React.TouchEvent<HTMLButtonElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    beginDrag(touch.clientX, touch.clientY, 'touch');
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLButtonElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    moveDrag(touch.clientX, touch.clientY);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLButtonElement>) => {
    e.preventDefault();
    finishDrag();
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    beginDrag(e.clientX, e.clientY, 'mouse');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen();
    }
  };

  return (
    <button
      type="button"
      aria-label={`Open Personal Medical AI for ${studentFirstName}`}
      title={`Personal Medical AI · Hi ${studentFirstName}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onMouseDown={handleMouseDown}
      onKeyDown={handleKeyDown}
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        width: `${BUTTON_SIZE}px`,
        height: `${BUTTON_SIZE}px`,
        touchAction: 'none',
      }}
      className={`group fixed z-[9999] flex items-center justify-center rounded-full bg-black/95 backdrop-blur-md border border-[#00D4FF]/55 shadow-[0_0_24px_rgba(0,136,255,0.45),0_0_42px_rgba(0,212,255,0.28)] select-none cursor-grab active:cursor-grabbing hover:border-[#00D4FF]/90 hover:shadow-[0_0_32px_rgba(0,212,255,0.6),0_0_54px_rgba(0,136,255,0.4)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00D4FF] ${
        isDragging ? 'scale-105' : 'hover:scale-105 transition-[left,top,transform,box-shadow,border-color] duration-200 ease-out'
      }`}
    >
      <JarvisCoreOrb state={isDragging ? 'thinking' : 'idle'} size={54} />
      <span className="sr-only">Open Jarvis Medical AI</span>
    </button>
  );
}
