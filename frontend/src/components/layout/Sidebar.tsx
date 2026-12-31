'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { CALM_EASE } from '@/components/ui/motion';
import {
  ChevronsUpDown,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  ShieldCheck,
  Sun,
  Ticket,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/context/ThemeContext';
import { cn, getInitials } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { SimpleTooltip } from '@/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

const USER_NAV: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'My Tickets', href: '/tickets', icon: Ticket },
  { label: 'New Ticket', href: '/tickets/new', icon: PlusCircle },
];

const ADMIN_NAV: NavItem[] = [
  { label: 'Admin Overview', href: '/admin/dashboard', icon: ShieldCheck },
  { label: 'All Tickets', href: '/admin/tickets', icon: Ticket },
];

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const isAdmin = user?.role === 'admin';
  const isCollapsed = collapsed && !mobileOpen;

  useEffect(() => {
    if (!mobileOpen) {
      return;
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [mobileOpen, onCloseMobile]);

  const renderNavSection = (title: string | null, items: NavItem[]) => (
    <div className="space-y-0.5">
      {title && !isCollapsed ? (
        <div className="px-2.5 pb-1 pt-3 text-[11px] font-medium uppercase tracking-wider text-muted">
          {title}
        </div>
      ) : null}
      {items.map((item) => {
        const Icon = item.icon;
        const isActive =
          pathname === item.href ||
          (item.href !== '/tickets/new' &&
            item.href !== '/dashboard' &&
            item.href !== '/admin/dashboard' &&
            pathname.startsWith(`${item.href}/`));

        return (
          <SimpleTooltip
            key={item.href}
            label={item.label}
            side="right"
            enabled={isCollapsed}
          >
            <Link
              href={item.href}
              onClick={onCloseMobile}
              aria-label={item.label}
              className={cn(
                'group relative flex items-center rounded-sm px-2.5 py-2 text-[14px] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
                isActive
                  ? 'font-medium text-foreground'
                  : 'text-muted hover:bg-hover hover:text-foreground',
                isCollapsed ? 'justify-center gap-0 px-0' : 'gap-2.5'
              )}
            >
              {isActive ? (
                <motion.span
                  layoutId={mobileOpen ? 'sidebar-active-mobile' : 'sidebar-active-desktop'}
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-sm bg-hover"
                  aria-hidden="true"
                />
              ) : null}
              <motion.span
                whileHover={{ scale: 1.12 }}
                whileTap={{ scale: 0.94 }}
                transition={{ duration: 0.14 }}
                className="relative z-10 inline-flex shrink-0 items-center justify-center"
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              </motion.span>
              <span
                aria-hidden={isCollapsed}
                className={cn(
                  'relative z-10 overflow-hidden whitespace-nowrap transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
                  isCollapsed ? 'max-w-0 opacity-0' : 'max-w-[160px] truncate opacity-100'
                )}
              >
                {item.label}
              </span>
            </Link>
          </SimpleTooltip>
        );
      })}
    </div>
  );

  const sidebarContent = (
    <div className="flex h-full flex-col overflow-hidden border-r border-border bg-sidebar">
      {/* Workspace header */}
      <div
        className={cn(
          'flex min-h-14 border-b border-border transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
          isCollapsed
            ? 'flex-col items-center justify-center gap-1.5 px-2 py-2.5'
            : 'h-14 flex-row items-center justify-between px-3'
        )}
      >
        <SimpleTooltip label="Helpdesk" side="right" enabled={isCollapsed}>
          <Link
            href={isAdmin ? '/admin/dashboard' : '/dashboard'}
            onClick={onCloseMobile}
            className={cn(
              'group flex items-center overflow-hidden rounded-sm px-1.5 py-1 transition-all duration-200 hover:bg-hover',
              isCollapsed ? 'justify-center gap-0 px-1' : 'gap-2.5'
            )}
          >
            <motion.span
              whileHover={{ scale: 1.08, rotate: -6 }}
              whileTap={{ scale: 0.95 }}
              transition={{ duration: 0.16 }}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-accent text-white"
            >
              <LifeBuoy className="h-3.5 w-3.5" aria-hidden="true" />
            </motion.span>
            <span
              aria-hidden={isCollapsed}
              className={cn(
                'overflow-hidden whitespace-nowrap text-[14px] font-semibold tracking-tight text-foreground transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
                isCollapsed ? 'max-w-0 opacity-0' : 'max-w-[120px] opacity-100'
              )}
            >
              Helpdesk
            </span>
          </Link>
        </SimpleTooltip>

        {/* Collapse / expand button (desktop) */}
        <SimpleTooltip
          label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          side="right"
        >
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-sm text-muted transition-colors duration-150 hover:bg-hover hover:text-foreground md:inline-flex"
          >
            {isCollapsed ? (
              <PanelLeftOpen className="h-[18px] w-[18px]" />
            ) : (
              <PanelLeftClose className="h-[18px] w-[18px]" />
            )}
          </button>
        </SimpleTooltip>

        {/* Close button (mobile) */}
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="inline-flex h-7 w-7 items-center justify-center rounded-sm text-muted transition-colors duration-150 hover:bg-hover hover:text-foreground md:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Primary" className="flex-1 overflow-y-auto px-2 py-3 space-y-2">
        {isAdmin ? renderNavSection(null, ADMIN_NAV) : renderNavSection(null, USER_NAV)}
      </nav>

      {/* Bottom User Menu */}
      <div className="border-t border-border p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Account menu"
              className={cn(
                'flex w-full items-center overflow-hidden rounded-sm px-2 py-2 text-left transition-all duration-200 hover:bg-hover',
                isCollapsed ? 'justify-center gap-0 px-1' : 'gap-2.5'
              )}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-[11px] font-semibold tracking-tight text-indigo-700 ring-1 ring-inset ring-indigo-600/25 dark:bg-indigo-400/20 dark:text-indigo-200 dark:ring-indigo-300/35">
                {getInitials(user?.name || 'User')}
              </span>
              <div
                aria-hidden={isCollapsed}
                className={cn(
                  'flex min-w-0 flex-1 items-center gap-2 overflow-hidden transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
                  isCollapsed ? 'max-w-0 flex-none opacity-0' : 'max-w-[180px] opacity-100'
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium text-foreground">
                    {user?.name}
                  </div>
                  <div className="truncate text-[11px] text-muted">{user?.email}</div>
                </div>
                <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top" className="w-60">
            <DropdownMenuLabel className="flex items-center justify-between gap-2 py-1.5">
              <span className="truncate text-[12px] font-medium text-foreground">
                {user?.name}
              </span>
              <Badge tone={isAdmin ? 'accent' : 'neutral'} className="capitalize">
                {user?.role}
              </Badge>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={toggleTheme}>
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-muted" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-muted" aria-hidden="true" />
              )}
              <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => {
                void logout();
              }}
              className="text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-400"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Log out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:block',
          collapsed ? 'w-16' : 'w-[200px] min-[1025px]:w-[240px]'
        )}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen ? (
          <div className="fixed inset-x-0 top-0 z-50 flex h-dvh md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="fixed inset-0 bg-black/40"
              onClick={onCloseMobile}
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.2, ease: CALM_EASE }}
              className="relative z-10 h-full w-64 bg-sidebar"
            >
              {sidebarContent}
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}

