/* eslint-disable @typescript-eslint/no-explicit-any */

import {
  ExternalLink,
  Heart,
  Link,
  PlayCircleIcon,
  Trash2,
} from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  deleteFavorite,
  deleteFollowing,
  deletePlayRecord,
  generateStorageKey,
  isFavorited,
  isFollowing,
  saveFavorite,
  saveFollowing,
  subscribeToDataUpdates,
} from '@/lib/db.client';
import { getIntro } from '@/lib/intro.client';
import { SearchResult } from '@/lib/types';
import { processImageUrl } from '@/lib/utils';

import FollowingIcon from '@/components/FollowingIcon';
import { ImagePlaceholder } from '@/components/ImagePlaceholder';
import MobileActionSheet from '@/components/MobileActionSheet';
import { useNavigationLoading } from '@/components/NavigationLoadingProvider';

interface VideoCardProps {
  id?: string;
  source?: string;
  title?: string;
  query?: string;
  poster?: string;
  episodes?: number;
  source_name?: string;
  progress?: number;
  /** 是否隐藏下方的播放进度条（追更页卡片无需显示进度条） */
  hideProgress?: boolean;
  year?: string;
  from: 'playrecord' | 'favorite' | 'search' | 'douban';
  currentEpisode?: number;
  douban_id?: number;
  onDelete?: () => void;
  rate?: string;
  items?: SearchResult[];
  type?: string;
  isBangumi?: boolean;
}

export default function VideoCard({
  id,
  title = '',
  query = '',
  poster = '',
  episodes,
  source,
  source_name,
  progress = 0,
  hideProgress = false,
  year,
  from,
  currentEpisode,
  douban_id,
  onDelete,
  rate,
  items,
  type = '',
  isBangumi = false,
}: VideoCardProps) {
  const router = useRouter();
  const { startLoading } = useNavigationLoading();
  const [favorited, setFavorited] = useState(false);
  const [following, setFollowing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const [favoriteChecked, setFavoriteChecked] = useState(false);
  const [followingChecked, setFollowingChecked] = useState(false);
  const [isActionOpen, setIsActionOpen] = useState(false);
  const [cardIntro, setCardIntro] = useState('');
  const [cardIntroLoading, setCardIntroLoading] = useState(false);
  const introLoadedRef = useRef<string | null>(null);
  const longPressTimer = useRef<number | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const suppressContextMenuUntil = useRef(0);

  const cancelLongPress = useCallback(() => {
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }, []);

  useEffect(() => cancelLongPress, [cancelLongPress]);

  const isAggregate = from === 'search' && !!items?.length;

  const aggregateData = useMemo(() => {
    if (!isAggregate || !items) return null;
    const countMap = new Map<number, number>();
    const episodeCountMap = new Map<number, number>();
    items.forEach((item) => {
      if (item.douban_id && item.douban_id !== 0) {
        countMap.set(item.douban_id, (countMap.get(item.douban_id) || 0) + 1);
      }
      const len = item.episodes?.length || 0;
      if (len > 0) {
        episodeCountMap.set(len, (episodeCountMap.get(len) || 0) + 1);
      }
    });

    const getMostFrequent = (map: Map<number, number>) => {
      let maxCount = 0;
      let result: number | undefined;
      map.forEach((cnt, key) => {
        if (cnt > maxCount) {
          maxCount = cnt;
          result = key;
        }
      });
      return result;
    };

    return {
      first: items[0],
      mostFrequentDoubanId: getMostFrequent(countMap),
      mostFrequentEpisodes: getMostFrequent(episodeCountMap) || 0,
    };
  }, [isAggregate, items]);

  const actualTitle = aggregateData?.first.title ?? title;
  const actualPoster = aggregateData?.first.poster ?? poster;
  const actualSource = aggregateData?.first.source ?? source;
  const actualId = aggregateData?.first.id ?? id;
  const actualDoubanId = aggregateData?.mostFrequentDoubanId ?? douban_id;
  const actualEpisodes = aggregateData?.mostFrequentEpisodes ?? episodes;
  const actualYear = aggregateData?.first.year ?? year;
  const actualQuery = query || '';
  const sanitizedYear =
    actualYear && actualYear !== 'unknown' ? actualYear : '';
  const sanitizedQuery =
    actualQuery &&
    actualQuery.trim() &&
    actualQuery.trim() !== actualTitle.trim()
      ? actualQuery.trim()
      : '';
  const actualSearchType = isAggregate
    ? aggregateData?.first.episodes?.length === 1
      ? 'movie'
      : 'tv'
    : type;

  useEffect(() => {
    if (!isActionOpen) return;

    const target = {
      bangumiId: isBangumi ? actualDoubanId : undefined,
      doubanId: isBangumi ? undefined : actualDoubanId,
      source: from !== 'douban' ? actualSource : undefined,
      id: from !== 'douban' ? actualId : undefined,
      title: actualTitle,
    };

    const hasTarget =
      target.bangumiId || target.doubanId || (target.source && target.id);
    if (!hasTarget) return;

    const key = target.bangumiId
      ? `bangumi:${target.bangumiId}`
      : target.doubanId
      ? `douban:${target.doubanId}`
      : `vod:${target.source}:${target.id}`;

    if (introLoadedRef.current === key) return;

    let cancelled = false;
    setCardIntro('');
    setCardIntroLoading(true);

    getIntro(target)
      .then((intro) => {
        if (cancelled) return;
        introLoadedRef.current = key;
        setCardIntro(intro);
      })
      .catch((err) => {
        // eslint-disable-next-line no-console
        console.error('获取剧情简介失败', err);
      })
      .finally(() => {
        if (!cancelled) setCardIntroLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    isActionOpen,
    from,
    isBangumi,
    actualDoubanId,
    actualSource,
    actualId,
    actualTitle,
  ]);

  const checkFavoriteStatus = useCallback(async () => {
    if (from === 'douban' || !actualSource || !actualId) return;
    try {
      const fav = await isFavorited(actualSource, actualId);
      setFavorited(fav);
      setFavoriteChecked(true);

      const storageKey = generateStorageKey(actualSource, actualId);
      subscribeToDataUpdates(
        'favoritesUpdated',
        (newFavorites: Record<string, any>) => {
          const isNowFavorited = !!newFavorites[storageKey];
          setFavorited(isNowFavorited);
        }
      );
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('检查收藏状态失败', err);
    }
  }, [from, actualSource, actualId]);

  const handleToggleFavorite = useCallback(
    async (e?: React.MouseEvent) => {
      e?.preventDefault();
      e?.stopPropagation();
      if (from === 'douban' || !actualSource || !actualId) return;
      try {
        if (favorited) {
          await deleteFavorite(actualSource, actualId);
          setFavorited(false);
        } else {
          await saveFavorite(actualSource, actualId, {
            title: actualTitle,
            source_name: source_name || '',
            year: sanitizedYear,
            cover: actualPoster,
            total_episodes: actualEpisodes ?? 1,
            save_time: Date.now(),
            search_title: sanitizedQuery,
          });
          setFavorited(true);
        }
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error('切换收藏状态失败', err);
      }
    },
    [
      from,
      actualSource,
      actualId,
      actualTitle,
      source_name,
      sanitizedYear,
      actualPoster,
      actualEpisodes,
      sanitizedQuery,
      favorited,
    ]
  );

  const checkFollowingStatus = useCallback(async () => {
    if (from === 'douban' || !actualSource || !actualId) return;
    try {
      const isFollowed = await isFollowing(actualSource, actualId);
      setFollowing(isFollowed);
      setFollowingChecked(true);

      const storageKey = generateStorageKey(actualSource, actualId);
      subscribeToDataUpdates(
        'followingsUpdated',
        (newFollowings: Record<string, any>) => {
          setFollowing(!!newFollowings[storageKey]);
        }
      );
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('检查追更状态失败', err);
    }
  }, [from, actualSource, actualId]);

  const handleToggleFollowing = useCallback(
    async (e?: React.MouseEvent) => {
      e?.preventDefault();
      e?.stopPropagation();
      if (from === 'douban' || !actualSource || !actualId) return;
      try {
        if (following) {
          await deleteFollowing(actualSource, actualId);
          setFollowing(false);
        } else {
          await saveFollowing(actualSource, actualId, {
            title: actualTitle,
            source_name: source_name || '',
            year: sanitizedYear,
            cover: actualPoster,
            total_episodes: actualEpisodes ?? 1,
            watched_episodes: 0,
            save_time: Date.now(),
            search_title: sanitizedQuery,
            source: actualSource,
            id: actualId,
          });
          setFollowing(true);
        }
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error('切换追更状态失败', err);
      }
    },
    [
      from,
      actualSource,
      actualId,
      actualTitle,
      source_name,
      sanitizedYear,
      actualPoster,
      actualEpisodes,
      sanitizedQuery,
      following,
    ]
  );

  const handleDeleteRecord = useCallback(
    async (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (from !== 'playrecord' || !actualSource || !actualId) return;
      try {
        await deletePlayRecord(actualSource, actualId);
        onDelete?.();
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error('删除播放记录失败', err);
      }
    },
    [from, actualSource, actualId, onDelete]
  );

  const playbackUrl = useMemo(() => {
    if (from !== 'douban' && (!actualSource || !actualId)) return '';
    const params = new URLSearchParams();
    if (from !== 'douban' && actualSource && actualId) {
      params.set('source', actualSource);
      params.set('id', actualId);
    }
    params.set('title', actualTitle.trim());
    if (sanitizedYear) params.set('year', sanitizedYear);
    if (actualSearchType) params.set('stype', actualSearchType);
    if (from !== 'search' && from !== 'douban' && sanitizedQuery) {
      params.set('stitle', sanitizedQuery);
    }
    if (
      from !== 'douban' &&
      typeof currentEpisode === 'number' &&
      Number.isInteger(currentEpisode) &&
      currentEpisode >= 1
    ) {
      params.set('ep', String(currentEpisode));
    }
    return `/play?${params.toString()}`;
  }, [
    from,
    actualSource,
    actualId,
    actualTitle,
    sanitizedYear,
    sanitizedQuery,
    actualSearchType,
    currentEpisode,
  ]);

  const handleClick = useCallback(() => {
    if (!playbackUrl) return;
    startLoading();
    router.push(playbackUrl);
  }, [playbackUrl, router, startLoading]);

  const config = useMemo(() => {
    const configs = {
      playrecord: {
        showSourceName: true,
        showProgress: true,
        showPlayButton: true,
        showHeart: true,
        showFollowButton: true,
        showCheckCircle: true,
        showDoubanLink: !!actualDoubanId,
        showRating: false,
      },
      favorite: {
        showSourceName: true,
        showProgress: false,
        showPlayButton: true,
        showHeart: true,
        showFollowButton: true,
        showCheckCircle: false,
        showDoubanLink: !!actualDoubanId,
        showRating: false,
      },
      search: {
        showSourceName: true,
        showProgress: false,
        showPlayButton: true,
        showHeart: !isAggregate,
        showFollowButton: !isAggregate,
        showCheckCircle: false,
        showDoubanLink: !!actualDoubanId,
        showRating: false,
      },
      douban: {
        showSourceName: false,
        showProgress: false,
        showPlayButton: true,
        showHeart: false,
        showFollowButton: false,
        showCheckCircle: false,
        showDoubanLink: true,
        showRating: !!rate,
      },
    };
    return configs[from] || configs.search;
  }, [from, isAggregate, actualDoubanId, rate]);

  return (
    <div
      onClick={handleClick}
      className='group relative w-full rounded-xl bg-transparent cursor-pointer transition-all duration-300 ease-out hover:-translate-y-1 hover:z-[40] [container-type:inline-size]'
      style={{
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (Date.now() < suppressContextMenuUntil.current) return;
        cancelLongPress();
        setIsActionOpen(true);
      }}
      onMouseDown={() => {
        suppressContextMenuUntil.current = 0;
      }}
      onTouchStart={(e) => {
        e.stopPropagation();
        cancelLongPress();
        touchStart.current = null;
        suppressContextMenuUntil.current = Infinity;
        if (e.touches.length !== 1) return;
        const touch = e.touches[0];
        touchStart.current = { x: touch.clientX, y: touch.clientY };
        longPressTimer.current = window.setTimeout(() => {
          longPressTimer.current = null;
          setIsActionOpen(true);
        }, 500);
      }}
      onTouchMove={(e) => {
        const start = touchStart.current;
        if (!start) return;
        const touch = e.touches[0];
        if (
          e.touches.length !== 1 ||
          Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 8
        ) {
          cancelLongPress();
          touchStart.current = null;
        }
      }}
      onTouchEnd={() => {
        cancelLongPress();
        touchStart.current = null;
        suppressContextMenuUntil.current = Date.now() + 800;
      }}
      onTouchCancel={() => {
        cancelLongPress();
        touchStart.current = null;
        suppressContextMenuUntil.current = Date.now() + 800;
      }}
      onMouseEnter={() => {
        if (from === 'favorite' && !favorited) {
          setFavorited(true);
          setFavoriteChecked(true);
        } else if (config.showHeart && !favoriteChecked) {
          checkFavoriteStatus();
        }

        if (config.showFollowButton && !followingChecked) {
          checkFollowingStatus();
        }
      }}
    >
      {/* 海报容器 */}
      <div className='relative aspect-[2/3] overflow-hidden rounded-xl border border-black/5 bg-zinc-100 shadow-sm ring-1 ring-inset ring-white/10 transition-all duration-300 group-hover:border-emerald-400/40 group-hover:shadow-xl dark:border-white/10 dark:bg-zinc-900'>
        {!isLoading && <ImagePlaceholder aspectRatio='aspect-[2/3]' />}
        <Image
          src={processImageUrl(actualPoster)}
          alt={actualTitle}
          fill
          className='object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]'
          referrerPolicy='no-referrer'
          loading='lazy'
          onLoad={() => setIsLoading(true)}
          onError={(e) => {
            const img = e.target as HTMLImageElement;
            if (!img.dataset.retried) {
              img.dataset.retried = 'true';
              setTimeout(() => {
                img.src = processImageUrl(actualPoster);
              }, 2000);
            }
          }}
        />

        {/* 底部暗角渐变遮罩 */}
        <div className='pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-70 transition-opacity duration-300 group-hover:opacity-95' />

        {/* 悬停播放按钮 */}
        {config.showPlayButton && (
          <div className='pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-300 group-hover:opacity-100'>
            <div className='flex h-12 w-12 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md ring-1 ring-white/25 transition-transform duration-300 group-hover:scale-105'>
              <PlayCircleIcon
                size={28}
                strokeWidth={1.6}
                className='text-emerald-400'
              />
            </div>
          </div>
        )}

        {/* 左上角评分或年份 */}
        {config.showRating && rate && actualDoubanId && (
          <div className='absolute left-2 top-2 rounded-md bg-black/65 px-2 py-0.5 text-[11px] font-semibold text-amber-300 backdrop-blur-md ring-1 ring-white/15'>
            {rate}
          </div>
        )}

        {from === 'search' &&
          actualYear &&
          actualYear.toLowerCase() !== 'unknown' && (
            <div className='absolute left-2 top-2 rounded-md bg-black/65 px-2 py-0.5 text-[11px] font-medium text-zinc-200 backdrop-blur-md ring-1 ring-white/15'>
              {actualYear}
            </div>
          )}

        {/* 右上角集数 */}
        {actualEpisodes && actualEpisodes > 1 && (
          <div className='absolute right-2 top-2 rounded-md bg-emerald-500/90 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-sm'>
            {currentEpisode
              ? `${currentEpisode}/${actualEpisodes}`
              : `${actualEpisodes}集`}
          </div>
        )}

        {/* 底部操作区：左侧豆瓣/Bangumi，右侧收藏/追更/删除/多源 */}
        <div className='absolute inset-x-2 bottom-2 flex items-center justify-between gap-1.5'>
          <div>
            {config.showDoubanLink && actualDoubanId && (
              <button
                type='button'
                onClick={(e) => {
                  e.stopPropagation();
                  if (isBangumi) {
                    window.open(
                      `https://bangumi.tv/subject/${actualDoubanId}`,
                      '_blank'
                    );
                  } else {
                    window.open(
                      `https://movie.douban.com/subject/${actualDoubanId}`,
                      '_blank'
                    );
                  }
                }}
                className='flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-zinc-200 opacity-0 backdrop-blur-md ring-1 ring-white/15 transition-all duration-200 hover:bg-emerald-500 hover:text-white group-hover:opacity-100'
                title={isBangumi ? '跳转到 Bangumi' : '跳转到豆瓣'}
              >
                <svg
                  width='14'
                  height='14'
                  viewBox='0 0 24 24'
                  fill='none'
                  stroke='currentColor'
                  strokeWidth='2'
                  strokeLinecap='round'
                  strokeLinejoin='round'
                >
                  <path d='M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71'></path>
                  <path d='M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'></path>
                </svg>
              </button>
            )}
          </div>

          <div className='flex items-center gap-1.5'>
            {(config.showHeart ||
              config.showFollowButton ||
              config.showCheckCircle) && (
              <div className='flex items-center gap-1 opacity-0 transition-opacity duration-200 group-hover:opacity-100'>
                {config.showCheckCircle && onDelete && (
                  <button
                    type='button'
                    onClick={handleDeleteRecord}
                    className='flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-zinc-200 backdrop-blur-md ring-1 ring-white/15 transition-colors hover:bg-rose-500 hover:text-white'
                    title='删除记录'
                  >
                    <Trash2 size={14} />
                  </button>
                )}
                {config.showHeart && (
                  <button
                    type='button'
                    onClick={handleToggleFavorite}
                    className='flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-zinc-200 backdrop-blur-md ring-1 ring-white/15 transition-colors hover:bg-rose-500/80 hover:text-white'
                    title={favorited ? '取消收藏' : '加入收藏'}
                  >
                    <Heart
                      size={14}
                      className={
                        favorited
                          ? 'fill-rose-500 stroke-rose-500'
                          : 'fill-transparent stroke-current'
                      }
                    />
                  </button>
                )}
                {config.showFollowButton && (
                  <button
                    type='button'
                    onClick={handleToggleFollowing}
                    className='flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-zinc-200 backdrop-blur-md ring-1 ring-white/15 transition-colors hover:bg-amber-500/80 hover:text-white'
                    title={following ? '取消追更' : '加入追更'}
                    aria-label={following ? '取消追更' : '加入追更'}
                  >
                    <FollowingIcon
                      filled={following}
                      size={14}
                      className={following ? 'text-amber-400' : 'text-current'}
                    />
                  </button>
                )}
              </div>
            )}

            {/* 聚合源数量徽章 */}
            {isAggregate && items && items.length > 0 && (
              <div className='relative'>
                <button
                  type='button'
                  className='flex h-6 min-w-6 items-center justify-center rounded-full bg-black/75 px-1.5 text-[11px] font-semibold text-zinc-100 backdrop-blur-md ring-1 ring-white/20 transition-colors hover:bg-emerald-500 hover:text-white'
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowSources((prev) => !prev);
                  }}
                  title={`共 ${items.length} 个播放源`}
                >
                  {items.length}
                </button>

                {showSources && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className='absolute bottom-full right-0 z-50 mb-2 w-36 max-h-40 overflow-y-auto rounded-xl border border-white/15 bg-zinc-900/95 p-2 text-xs text-zinc-100 shadow-2xl backdrop-blur-xl'
                  >
                    <div className='space-y-1'>
                      {items.map((item, idx) => (
                        <div
                          key={idx}
                          className='flex items-center gap-1.5 rounded px-1 py-0.5 hover:bg-white/5'
                        >
                          <span className='h-1.5 w-1.5 flex-shrink-0 rounded-full bg-emerald-400' />
                          <span className='truncate text-[11px]'>
                            {item.source_name}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 播放进度条 */}
      {config.showProgress && !hideProgress && progress !== undefined && (
        <div className='mt-1.5 h-1 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800'>
          <div
            className='h-full bg-emerald-500 transition-all duration-500 ease-out'
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {/* 标题与来源标签 */}
      <div className='mt-2 px-0.5 text-center'>
        <p
          className='truncate text-sm font-medium text-zinc-800 transition-colors duration-200 group-hover:text-emerald-600 dark:text-zinc-100 dark:group-hover:text-emerald-400'
          title={actualTitle}
        >
          {actualTitle}
        </p>
        {config.showSourceName && source_name && (
          <div className='mt-1'>
            <span className='inline-block max-w-full truncate rounded-md border border-zinc-300/80 bg-zinc-100/70 px-2 py-0.5 text-[11px] text-zinc-600 transition-colors group-hover:border-emerald-500/40 group-hover:text-emerald-600 dark:border-white/10 dark:bg-zinc-800/70 dark:text-zinc-400 dark:group-hover:text-emerald-400'>
              {source_name}
            </span>
          </div>
        )}
      </div>

      {/* 右键 / 长按 操作面板 */}
      <MobileActionSheet
        isOpen={isActionOpen}
        onClose={() => setIsActionOpen(false)}
        title={actualTitle}
        poster={processImageUrl(actualPoster)}
        sourceName={source_name}
        isAggregate={isAggregate}
        sources={
          isAggregate && items
            ? items.map((i) => i.source_name || '').filter(Boolean)
            : []
        }
        currentEpisode={currentEpisode}
        totalEpisodes={actualEpisodes || undefined}
        origin='vod'
        description={cardIntro || undefined}
        descriptionLoading={cardIntroLoading}
        actions={[
          {
            id: 'play',
            label: '播放',
            icon: <PlayCircleIcon size={20} />,
            color: 'primary',
            onClick: () => handleClick(),
          },
          {
            id: 'play-new-tab',
            label: '在新标签页播放',
            icon: <ExternalLink size={20} />,
            color: 'default',
            onClick: () => {
              if (playbackUrl) window.open(playbackUrl, '_blank');
            },
          },
          ...(from !== 'douban' &&
          !(from === 'search' && isAggregate) &&
          actualSource &&
          actualId
            ? [
                favorited
                  ? {
                      id: 'unfavorite',
                      label: '取消收藏',
                      icon: (
                        <Heart
                          size={18}
                          className='fill-red-600 stroke-red-600'
                        />
                      ),
                      color: 'danger' as const,
                      onClick: (e?: React.MouseEvent) =>
                        handleToggleFavorite(e as React.MouseEvent),
                    }
                  : {
                      id: 'favorite',
                      label: '加入收藏',
                      icon: (
                        <Heart
                          size={18}
                          className='fill-transparent stroke-gray-600'
                        />
                      ),
                      color: 'primary' as const,
                      onClick: (e?: React.MouseEvent) =>
                        handleToggleFavorite(e as React.MouseEvent),
                    },
                following
                  ? {
                      id: 'unfollow',
                      label: '取消追更',
                      icon: (
                        <FollowingIcon
                          variant='remove'
                          size={18}
                          className='text-amber-500'
                        />
                      ),
                      color: 'warning' as const,
                      onClick: (e?: React.MouseEvent) =>
                        handleToggleFollowing(e as React.MouseEvent),
                    }
                  : {
                      id: 'follow',
                      label: '加入追更',
                      icon: (
                        <FollowingIcon
                          variant='add'
                          size={18}
                          className='text-amber-500'
                        />
                      ),
                      color: 'primary' as const,
                      onClick: (e?: React.MouseEvent) =>
                        handleToggleFollowing(e as React.MouseEvent),
                    },
              ]
            : []),
          ...(from === 'playrecord' && actualSource && actualId && onDelete
            ? [
                {
                  id: 'delete-record',
                  label: '删除播放记录',
                  icon: <Trash2 size={18} />,
                  color: 'danger' as const,
                  onClick: (e?: React.MouseEvent) =>
                    handleDeleteRecord(e as React.MouseEvent),
                },
              ]
            : []),
          ...(actualDoubanId
            ? [
                {
                  id: 'open-link',
                  label: isBangumi ? '打开 Bangumi 页面' : '打开豆瓣页面',
                  icon: <Link size={18} />,
                  onClick: () => {
                    if (isBangumi) {
                      window.open(
                        `https://bangumi.tv/subject/${actualDoubanId}`,
                        '_blank'
                      );
                    } else {
                      window.open(
                        `https://movie.douban.com/subject/${actualDoubanId}`,
                        '_blank'
                      );
                    }
                  },
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}