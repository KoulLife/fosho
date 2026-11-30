import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface NavItem {
  id: string;
  label: string;
  icon: ReactNode;
}

export interface AppShellProps {
  brand: ReactNode;
  navItems: NavItem[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  headerActions?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  brand,
  navItems,
  activeNavId,
  onSelectNav,
  headerActions,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip bg-canvas text-primary flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-[240px] md:flex-col md:fixed md:inset-y-0 bg-surface border-r border-border-subtle px-4 py-6">
        <div className="px-2 mb-7">{brand}</div>
        <nav className="flex flex-col gap-1 flex-1" aria-label="주 메뉴">
          {navItems.map((item) => {
            const active = item.id === activeNavId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                className={cn(
                  "flex items-center gap-3 h-11 px-3 rounded-[12px] text-[15px] font-semibold transition-colors cursor-pointer",
                  active
                    ? "bg-brand-soft text-brand"
                    : "text-secondary hover:bg-elevated hover:text-primary"
                )}
              >
                <span className="shrink-0">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        {headerActions && <div className="pt-4 border-t border-border-subtle">{headerActions}</div>}
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 w-full bg-canvas/90 backdrop-blur-md safe-top">
        <div className="flex items-center justify-between h-14 px-4">
          {brand}
          {headerActions && <div className="flex items-center gap-1.5">{headerActions}</div>}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 w-full md:pl-[240px] pb-24 md:pb-10">
        <div className="mx-auto w-full max-w-[960px] px-4 md:px-8 pt-2 md:pt-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="하단 메뉴"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 w-full bg-surface/95 backdrop-blur-md border-t border-border-subtle safe-bottom"
      >
        <div className="grid auto-cols-fr grid-flow-col h-[60px] px-2">
          {navItems.map((item) => {
            const active = item.id === activeNavId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors",
                  active ? "text-brand" : "text-tertiary"
                )}
              >
                <span>{item.icon}</span>
                <span className="text-[11px] leading-[14px] font-semibold">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
