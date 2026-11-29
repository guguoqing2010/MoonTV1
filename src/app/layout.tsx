/* eslint-disable @typescript-eslint/no-explicit-any */

import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';

import './globals.css';
import 'sweetalert2/dist/sweetalert2.min.css';

import { getConfig } from '@/lib/config';
import { getDefaultPlaybackSaveInterval } from '@/lib/playback-settings';

import ConditionalNav from '../components/ConditionalNav';
import GlobalDownloadManager from '../components/GlobalDownloadManager';
import { GlobalErrorIndicator } from '../components/GlobalErrorIndicator';
import { NavigationLoadingIndicator } from '../components/NavigationLoadingIndicator';
import { NavigationLoadingProvider } from '../components/NavigationLoadingProvider';
import ServiceWorkerRegistration from '../components/ServiceWorkerRegistration';
import { SiteProvider } from '../components/SiteProvider';
import SubscriptionAutoUpdate from '../components/SubscriptionAutoUpdate';
import { ThemeProvider } from '../components/ThemeProvider';
import UserOnlineUpdate from '../components/UserOnlineUpdate';

export const runtime = 'edge';

const inter = Inter({ subsets: ['latin'] });

export async function generateMetadata(): Promise<Metadata> {
  let siteName = process.env.NEXT_PUBLIC_SITE_NAME || 'MoonTV';
  if (process.env.NEXT_PUBLIC_STORAGE_TYPE !== 'localstorage') {
    const config = await getConfig();
    siteName = config.SiteConfig.SiteName;
  }

  return {
    title: siteName,
    description: '影视聚合',
    manifest: '/manifest.json',
  };
}

export const viewport: Viewport = {
  viewportFit: 'cover',
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const storageType = process.env.NEXT_PUBLIC_STORAGE_TYPE || 'localstorage';

  let siteName = process.env.NEXT_PUBLIC_SITE_NAME || 'MoonTV';
  let announcement =
    process.env.ANNOUNCEMENT ||
    '本网站仅提供影视信息搜索服务，所有内容均来自第三方网站。本站不存储任何视频资源，不对任何内容的准确性、合法性、完整性负责。';
  let enableRegister = process.env.NEXT_PUBLIC_ENABLE_REGISTER === 'true';
  let doubanProxyType = process.env.NEXT_PUBLIC_DOUBAN_PROXY_TYPE || 'direct';
  let doubanProxy = process.env.NEXT_PUBLIC_DOUBAN_PROXY || '';
  let doubanImageProxyType =
    process.env.NEXT_PUBLIC_DOUBAN_IMAGE_PROXY_TYPE || 'direct';
  let doubanImageProxy = process.env.NEXT_PUBLIC_DOUBAN_IMAGE_PROXY || '';
  let bangumiProxy = process.env.NEXT_PUBLIC_BANGUMI_PROXY || '';
  let bangumiImageProxy =
    process.env.NEXT_PUBLIC_BANGUMI_IMAGE_PROXY || '';
  let disableYellowFilter =
    process.env.NEXT_PUBLIC_DISABLE_YELLOW_FILTER === 'true';
  let danmakuApiBaseUrl =
    process.env.NEXT_PUBLIC_DANMU_API_BASE_URL ||
    '';
  let playbackSaveInterval =
    Number(process.env.NEXT_PUBLIC_PLAYBACK_SAVE_INTERVAL) ||
    getDefaultPlaybackSaveInterval(storageType);
  let autoUpdateEnabled = false;
  if (storageType !== 'localstorage') {
    const config = await getConfig();
    siteName = config.SiteConfig.SiteName;
    announcement = config.SiteConfig.Announcement;
    enableRegister = config.UserConfig.AllowRegister;
    doubanProxyType = config.SiteConfig.DoubanProxyType;
    doubanProxy = config.SiteConfig.DoubanProxy;
    doubanImageProxyType = config.SiteConfig.DoubanImageProxyType;
    doubanImageProxy = config.SiteConfig.DoubanImageProxy;
    bangumiProxy = config.SiteConfig.BangumiProxy || bangumiProxy;
    bangumiImageProxy =
      config.SiteConfig.BangumiImageProxy || bangumiImageProxy;
    disableYellowFilter = config.SiteConfig.DisableYellowFilter;
    danmakuApiBaseUrl =
      config.SiteConfig.DanmakuApiBaseUrl || danmakuApiBaseUrl;
    playbackSaveInterval =
      typeof config.SiteConfig.PlaybackSaveInterval === 'number' &&
      config.SiteConfig.PlaybackSaveInterval > 0
        ? config.SiteConfig.PlaybackSaveInterval
        : Number(process.env.NEXT_PUBLIC_PLAYBACK_SAVE_INTERVAL) ||
          getDefaultPlaybackSaveInterval(storageType);
    autoUpdateEnabled = config.SubscriptionConfig?.autoUpdate === true;
  }

  const runtimeConfig = {
    STORAGE_TYPE: process.env.NEXT_PUBLIC_STORAGE_TYPE || 'localstorage',
    ENABLE_REGISTER: enableRegister,
    DOUBAN_PROXY_TYPE: doubanProxyType,
    DOUBAN_PROXY: doubanProxy,
    DOUBAN_IMAGE_PROXY_TYPE: doubanImageProxyType,
    DOUBAN_IMAGE_PROXY: doubanImageProxy,
    BANGUMI_PROXY: bangumiProxy,
    BANGUMI_IMAGE_PROXY: bangumiImageProxy,
    DISABLE_YELLOW_FILTER: disableYellowFilter,
    DANMU_API_BASE_URL: danmakuApiBaseUrl,
    PLAYBACK_SAVE_INTERVAL: playbackSaveInterval,
  };

  return (
    <html lang='zh-CN' suppressHydrationWarning>
      <head>
        <meta
          name='viewport'
          content='width=device-width, initial-scale=1.0, viewport-fit=cover'
        />
        <link rel='apple-touch-icon' href='/icons/icon-192x192.png' />
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script
          dangerouslySetInnerHTML={{
            __html: `window.RUNTIME_CONFIG = ${JSON.stringify(runtimeConfig)};`,
          }}
        />
      </head>
      <body
        className={`${inter.className} min-h-screen text-zinc-900 antialiased selection:bg-emerald-500/20 selection:text-emerald-300 dark:bg-[#0b0d12] dark:text-zinc-100`}
      >
        <ThemeProvider
          attribute='class'
          defaultTheme='system'
          enableSystem
          disableTransitionOnChange
        >
          <ServiceWorkerRegistration />
          <NavigationLoadingProvider>
            <SiteProvider siteName={siteName} announcement={announcement}>
              <NavigationLoadingIndicator />
              <UserOnlineUpdate />

              <ConditionalNav />

              <GlobalDownloadManager />

              <div className='relative w-full'>
                <main
                  className='flex-1 mb-14 md:mb-0'
                  style={{
                    paddingBottom: 'calc(3.5rem + env(safe-area-inset-bottom))',
                  }}
                >
                  {children}
                </main>
              </div>

              <GlobalErrorIndicator />
              {autoUpdateEnabled && <SubscriptionAutoUpdate />}
            </SiteProvider>
          </NavigationLoadingProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}