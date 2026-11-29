'use client';

import { ChevronLeft, ChevronRight, MousePointer2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import useDragScroll from './useDragScroll';

interface NavScrollContainerProps {
  children: React.ReactNode;
  className?: string;
  /** 路由/激活项变化时，自动把激活项滚动到可视区域 */
  activeKey?: string;
  /** 激活项选择器，配合 activeKey 使用 */
  scrollIntoViewSelector?: string;
  /** 顺序调整完成后的回调（传入新的 key 顺序） */
  onReorder?: (order: string[]) => void;
}

/** 每次点击箭头滚动的距离 */
const SCROLL_STEP = 240;
/** 让激活项两侧留出的呼吸空间 */
const EDGE_PADDING = 8;
/** 首次提示的展示时长（ms） */
const HINT_DURATION_MS = 5200;

export default function NavScrollContainer({
  children,
  className = '',
  activeKey,
  scrollIntoViewSelector,
  onReorder,
}: NavScrollContainerProps) {
  const {
    containerRef,
    isDragging,
    isReordering,
    isLongPressing,
    canScrollLeft,
    canScrollRight,
    scrollBy,
    handleClickCapture,
  } = useDragScroll({ onReorder });

  const [showHint, setShowHint] = useState(false);
  const [hintDismissed, setHintDismissed] = useState(true);
  const firstRunRef = useRef(true);

  useEffect(() => {
    if (isReordering) {
      setShowHint(false);
      return;
    }
    if (!canScrollRight || !firstRunRef.current) return;
    if (typeof window === 'undefined') return;

    const seenKey = 'navScrollHintSeen.v2';
    if (window.sessionStorage.getItem(seenKey) === 'true') {
      firstRunRef.current = false;
      return;
    }

    firstRunRef.current = false;
    setHintDismissed(false);
    setShowHint(true);
    const timer = window.setTimeout(() => {
      setShowHint(false);
      try {
        window.sessionStorage.setItem(seenKey, 'true');
      } catch {
        /* 忽略存储异常 */
      }
    }, HINT_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [canScrollRight, isReordering]);

  useEffect(() => {
    if (isDragging || isReordering) setShowHint(false);
  }, [isDragging, isReordering]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !scrollIntoViewSelector || isReordering) return;
    const target = el.querySelector<HTMLElement>(scrollIntoViewSelector);
    if (!target) return;

    const elRect = el.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();

    if (targetRect.left < elRect.left + EDGE_PADDING) {
      el.scrollTo({
        left: el.scrollLeft - (elRect.left - targetRect.left) - EDGE_PADDING,
        behavior: 'smooth',
      });
    } else if (targetRect.right > elRect.right - EDGE_PADDING) {
      el.scrollTo({
        left: el.scrollLeft + (targetRect.right - elRect.right) + EDGE_PADDING,
        behavior: 'smooth',
      });
    }
  }, [activeKey, scrollIntoViewSelector, containerRef, isReordering]);

  return (
    <div
      className={`top-nav__scroll-wrap ${className}`.trim()}
      data-reordering={isReordering}
      data-long-pressing={isLongPressing}
    >
      <div
        ref={containerRef}
        className={`top-nav__scroll scrollbar-hide${
          isDragging ? ' is-dragging' : ''
        }${isReordering ? ' is-reordering' : ''}`}
        onClickCapture={handleClickCapture}
        onDragStart={(event) => event.preventDefault()}
        title='拖动可横向查看，长按菜单可调整顺序'
        data-fade-left={canScrollLeft && !isReordering}
        data-fade-right={canScrollRight && !isReordering}
      >
        {children}
      </div>

      <button
        type='button'
        aria-label='向左滚动菜单'
        tabIndex={-1}
        data-visible={canScrollLeft && !isReordering}
        className='top-nav__scroll-btn top-nav__scroll-btn--left'
        onClick={() => scrollBy(-SCROLL_STEP)}
      >
        <ChevronLeft className='h-3.5 w-3.5' />
      </button>
      <button
        type='button'
        aria-label='向右滚动菜单'
        tabIndex={-1}
        data-visible={canScrollRight && !isReordering}
        className='top-nav__scroll-btn top-nav__scroll-btn--right'
        onClick={() => scrollBy(SCROLL_STEP)}
      >
        <ChevronRight className='h-3.5 w-3.5' />
      </button>

      {showHint && !hintDismissed && (
        <div
          className='top-nav__scroll-hint border border-white/10 shadow-xl'
          role='status'
        >
          <MousePointer2 className='h-3 w-3 text-emerald-400' />
          <span>
            <b>拖动</b>横向查看 · <b>长按菜单</b>调整顺序
          </span>
          <button
            type='button'
            className='top-nav__scroll-hint-close'
            aria-label='知道了'
            onClick={() => {
              setShowHint(false);
              setHintDismissed(true);
              try {
                window.sessionStorage.setItem('navScrollHintSeen.v2', 'true');
              } catch {
                /* 忽略存储异常 */
              }
            }}
          >
            知道了
          </button>
        </div>
      )}

      {isLongPressing && !isReordering && (
        <div
          className='top-nav__reorder-tip top-nav__reorder-tip--pressing border border-white/10'
          role='status'
        >
          继续按住，可拖动调整顺序
        </div>
      )}

      {isReordering && (
        <div
          className='top-nav__reorder-tip border border-emerald-300/30'
          role='status'
        >
          拖到目标位置后松开，即可保存
        </div>
      )}
    </div>
  );
}