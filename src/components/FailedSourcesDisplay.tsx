import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface FailedSource {
  name: string;
  key: string;
  error: string;
}

interface FailedSourcesDisplayProps {
  failedSources: FailedSource[];
}

export default function FailedSourcesDisplay({
  failedSources,
}: FailedSourcesDisplayProps) {
  const [showDetails, setShowDetails] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const getErrorColor = (error: string) => {
    switch (error) {
      case '结果被过滤':
        return 'text-emerald-600 dark:text-emerald-400';
      case '无搜索结果':
        return 'text-rose-600 dark:text-rose-400';
      case '请求超时':
        return 'text-amber-600 dark:text-amber-400';
      case '请求失败':
      case '网络错误':
        return 'text-purple-600 dark:text-purple-400';
      case '未知的错误':
        return 'text-zinc-500 dark:text-zinc-400';
      default:
        return 'text-amber-700 dark:text-amber-300';
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setShowDetails(false);
      }
    };

    if (showDetails) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showDetails]);

  if (failedSources.length === 0) return null;

  return (
    <div className='relative inline-block' ref={containerRef}>
      <button
        type='button'
        className='inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-700 backdrop-blur-sm transition-colors hover:bg-amber-500/15 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-300 dark:hover:bg-amber-400/15'
        onClick={() => setShowDetails(!showDetails)}
      >
        <AlertTriangle className='h-3.5 w-3.5 flex-shrink-0 text-amber-600 dark:text-amber-400' />
        <span className='whitespace-nowrap'>
          失败源 ({failedSources.length})
        </span>
        {showDetails ? (
          <ChevronUp className='h-3.5 w-3.5 opacity-80' />
        ) : (
          <ChevronDown className='h-3.5 w-3.5 opacity-80' />
        )}
      </button>

      {showDetails && (
        <div className='absolute left-0 top-full z-40 mt-2 w-72 sm:w-80 rounded-xl border border-black/10 bg-white/95 p-3.5 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-zinc-900/95'>
          <div className='mb-2.5 flex items-center justify-between border-b border-black/5 pb-2 dark:border-white/10'>
            <h3 className='text-xs font-semibold tracking-wide text-zinc-800 dark:text-zinc-100'>
              失败数据源详情
            </h3>
            <span className='text-[11px] text-zinc-400 dark:text-zinc-500'>
              共 {failedSources.length} 项
            </span>
          </div>
          <div className='max-h-60 space-y-2 overflow-y-auto pr-0.5'>
            {failedSources.map((source, index) => (
              <div
                key={`${source.key}-${index}`}
                className='rounded-lg border border-black/5 bg-zinc-50/90 p-2.5 dark:border-white/5 dark:bg-zinc-800/70'
              >
                <div className='mb-1 flex items-center justify-between gap-2'>
                  <span className='truncate text-xs font-medium text-zinc-900 dark:text-zinc-100'>
                    {source.name}
                  </span>
                  <span className='flex-shrink-0 rounded bg-zinc-200/80 px-1.5 py-0.5 text-[10px] text-zinc-600 dark:bg-zinc-700/80 dark:text-zinc-300'>
                    {source.key}
                  </span>
                </div>
                <p
                  className={`break-words text-[11px] leading-relaxed ${getErrorColor(
                    source.error
                  )}`}
                >
                  {source.error}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}