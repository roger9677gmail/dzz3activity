'use client';

import Link from 'next/link';

export default function BottomTabNav({ items, pathname, ariaLabel = '主要導覽' }) {
  return (
    <nav
      aria-label={ariaLabel}
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(45,26,10,0.08)] backdrop-blur md:hidden"
    >
      <div className="flex">
        {items.map((item) => {
          const active = item.active ?? (item.exact ? pathname === item.href : pathname?.startsWith(item.href));
          const content = (
            <>
              <span className="flex h-6 items-center justify-center text-[1.35rem] leading-none">
                {typeof item.icon === 'function' ? item.icon(active) : item.icon}
              </span>
              <span className={active ? 'font-medium' : ''}>{item.label}</span>
            </>
          );
          const className = `flex-1 flex min-h-[3.75rem] flex-col items-center justify-center gap-0.5 px-1 py-2 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-temple-red ${
            active ? 'text-temple-red' : 'text-gray-400'
          }`;

          if (item.onClick) {
            return (
              <button
                key={item.key || item.label}
                type="button"
                onClick={item.onClick}
                aria-label={item.ariaLabel || item.label}
                aria-current={active ? 'page' : undefined}
                className={className}
              >
                {content}
              </button>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              aria-label={item.ariaLabel || item.label}
              className={className}
            >
              {content}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
