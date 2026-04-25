import clsx from 'clsx';

interface BarProps {
  w?: string;
  h?: string;
  className?: string;
}

function Bar({ w = 'w-full', h = 'h-3', className }: BarProps) {
  return <div className={clsx('rounded bg-gray-800', w, h, className)} />;
}

function Card({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <div className={clsx('bg-gray-900 border border-gray-800 rounded-lg p-4 space-y-2', className)}>
      {children}
    </div>
  );
}

export type SkeletonVariant = 'industry' | 'screener' | 'opinion' | 'backtest' | 'peer';

export function AnalysisSkeleton({ variant }: { variant: SkeletonVariant }) {
  return (
    <div className="space-y-3 animate-pulse" aria-busy="true" aria-label="載入中">
      {variant === 'industry' && (
        <>
          <Card>
            <div className="flex items-center justify-between mb-2">
              <Bar w="w-24" h="h-4" />
              <Bar w="w-28" h="h-3" />
            </div>
            <Bar />
            <Bar w="w-11/12" />
            <Bar w="w-9/12" />
          </Card>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[0, 1].map((i) => (
              <Card key={i}>
                <Bar w="w-20" h="h-3" />
                <Bar w="w-full" h="h-2.5" />
                <Bar w="w-10/12" h="h-2.5" />
                <Bar w="w-9/12" h="h-2.5" />
                <Bar w="w-11/12" h="h-2.5" />
              </Card>
            ))}
          </div>
          <Card>
            <Bar w="w-24" h="h-3" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="bg-gray-800/50 rounded p-3 space-y-1.5">
                  <Bar w="w-16" h="h-3" />
                  <Bar w="w-full" h="h-2.5" />
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <Bar w="w-32" h="h-3" />
            <div className="space-y-2 pt-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex gap-3">
                  <Bar w="w-32" h="h-3" />
                  <Bar w="w-full" h="h-3" />
                </div>
              ))}
            </div>
          </Card>
        </>
      )}

      {variant === 'screener' && (
        <>
          <Card>
            <Bar w="w-20" h="h-3" />
            <Bar />
            <Bar w="w-10/12" />
          </Card>
          {[0, 1, 2].map((i) => (
            <Card key={i}>
              <div className="flex items-baseline justify-between mb-1">
                <Bar w="w-32" h="h-3.5" />
                <Bar w="w-16" h="h-2.5" />
              </div>
              <Bar w="w-11/12" h="h-2.5" />
              <Bar w="w-9/12" h="h-2.5" />
              <div className="flex gap-1.5 pt-1">
                {[0, 1, 2].map((j) => (
                  <Bar key={j} w="w-16" h="h-5" />
                ))}
              </div>
              <div className="space-y-1 pt-2">
                {[0, 1, 2].map((j) => (
                  <Bar key={j} w="w-10/12" h="h-2.5" />
                ))}
              </div>
            </Card>
          ))}
        </>
      )}

      {variant === 'opinion' && (
        <>
          <Card>
            <div className="flex items-baseline justify-between">
              <Bar w="w-32" h="h-4" />
              <Bar w="w-16" h="h-3" />
            </div>
            <Bar w="w-16" h="h-3" />
            <Bar />
            <Bar w="w-11/12" />
            <Bar w="w-8/12" />
          </Card>
          <Card>
            <Bar w="w-20" h="h-3" />
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-2">
                <Bar w="w-8" h="h-4" />
                <Bar w="w-32" h="h-3" />
                <Bar w="w-full" h="h-2.5" />
              </div>
            ))}
          </Card>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Card className="bg-emerald-900/10 border-emerald-900">
              <Bar w="w-24" h="h-3" className="bg-emerald-900/40" />
              <Bar h="h-2.5" />
              <Bar w="w-11/12" h="h-2.5" />
              <Bar w="w-9/12" h="h-2.5" />
            </Card>
            <Card className="bg-rose-900/10 border-rose-900">
              <Bar w="w-24" h="h-3" className="bg-rose-900/40" />
              <Bar h="h-2.5" />
              <Bar w="w-11/12" h="h-2.5" />
              <Bar w="w-9/12" h="h-2.5" />
            </Card>
          </div>
          <Card>
            <Bar w="w-32" h="h-3" />
            <Bar />
            <Bar w="w-10/12" />
          </Card>
        </>
      )}

      {variant === 'backtest' && (
        <>
          <Card>
            <Bar w="w-20" h="h-3" />
            <Bar />
            <Bar w="w-10/12" />
          </Card>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[0, 1].map((i) => (
              <Card key={i}>
                <Bar w="w-24" h="h-3" />
                {[0, 1, 2].map((j) => (
                  <Bar key={j} w="w-10/12" h="h-2.5" />
                ))}
              </Card>
            ))}
          </div>
          <Card>
            <Bar w="w-20" h="h-3" />
            <Bar w="w-9/12" h="h-2.5" />
          </Card>
          <Card>
            <Bar w="w-24" h="h-3" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="bg-gray-800/50 rounded p-2 flex gap-2">
                  <Bar w="w-20" h="h-3" />
                  <Bar w="w-full" h="h-3" />
                </div>
              ))}
            </div>
          </Card>
        </>
      )}

      {variant === 'peer' && (
        <Card>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="bg-gray-800/60 rounded p-2.5 space-y-1.5">
                <div className="flex items-baseline gap-2">
                  <Bar w="w-24" h="h-3.5" />
                  <Bar w="w-12" h="h-2.5" />
                </div>
                <Bar w="w-11/12" h="h-2.5" />
                <Bar w="w-9/12" h="h-2.5" />
              </div>
            ))}
          </div>
          <div className="space-y-1.5 pt-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="bg-gray-800/40 rounded p-2.5 space-y-1">
                <Bar w="w-32" h="h-3" />
                <Bar w="w-11/12" h="h-2.5" />
                <Bar w="w-9/12" h="h-2.5" />
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
