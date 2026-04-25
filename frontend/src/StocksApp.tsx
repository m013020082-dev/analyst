import { useEffect, useState } from 'react';
import { LineChart } from 'lucide-react';
import clsx from 'clsx';
import { StocksTab } from './components/stocks/StocksTab';
import { checkHealth } from './api/client';

export default function StocksApp() {
  const [backend, setBackend] = useState<'unknown' | 'online' | 'offline'>('unknown');

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const ping = () => {
      checkHealth()
        .then(() => {
          if (!cancelled) setBackend('online');
        })
        .catch(() => {
          if (cancelled) return;
          setBackend('offline');
          timer = setTimeout(ping, 5000);
        });
    };
    ping();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 flex flex-col">
      <header className="flex-shrink-0 h-12 bg-gray-900 border-b border-gray-800 flex items-center px-3 sm:px-4 gap-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 bg-amber-700 rounded-lg flex items-center justify-center">
            <LineChart className="w-4 h-4 text-white" />
          </div>
          <span className="text-sm font-bold text-gray-200">Stock Research Workbench</span>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <div
            className={clsx(
              'w-2 h-2 rounded-full',
              backend === 'online'
                ? 'bg-green-500'
                : backend === 'offline'
                ? 'bg-red-500'
                : 'bg-yellow-500 animate-pulse'
            )}
          />
          <span className="text-xs text-gray-500 hidden sm:block">
            {backend === 'online' ? '後端已連線' : backend === 'offline' ? '後端離線（重試中）' : '連線中...'}
          </span>
        </div>
      </header>

      <StocksTab />
    </div>
  );
}
