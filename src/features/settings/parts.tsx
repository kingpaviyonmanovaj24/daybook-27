import type { ReactNode } from 'react';
import { cn } from '../../ui/cn';

/** One preference: what it is on the left, how to change it on the right. */
export function Row({ label, about, children, below, className }: { label: ReactNode; about?: ReactNode; children?: ReactNode; below?: ReactNode; className?: string }) {
  return (
    <div className={cn('border-b py-3.5 first:pt-0 last:border-b-0 last:pb-0', className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5">
        <div className="min-w-0 flex-[1_1_14rem]">
          <p>{label}</p>
          {about && <p className="t-note mt-0.5 max-w-[34rem] leading-relaxed">{about}</p>}
        </div>
        {children && <div className="flex max-w-full flex-wrap items-center gap-2">{children}</div>}
      </div>
      {below}
    </div>
  );
}
