import React from 'react';
import {
  Map,
  Target,
  Flower2,
  Puzzle,
  Palette
} from 'lucide-react';
import { SidebarBotanicalCorner } from './cozy/CozyIllustrations';

export const SIDEBAR_ITEMS = [
  {
    id: 'myWorld',
    label: 'My World',
    icon: Map,
    iconBg: 'bg-luma-yellow-soft text-luma-green',
    section: 'home',
    filter: 'all'
  },
  {
    id: 'focusZone',
    label: 'Focus Zone',
    icon: Target,
    iconBg: 'bg-luma-blue-soft text-luma-coral',
    section: 'games',
    filter: 'attention'
  },
  {
    id: 'calmCorner',
    label: 'Calm Corner',
    icon: Flower2,
    iconBg: 'bg-luma-lavender-soft text-lavender-500',
    section: 'games',
    filter: 'planning'
  },
  {
    id: 'memoryGames',
    label: 'Memory Games',
    icon: Puzzle,
    iconBg: 'bg-luma-lavender text-lavender-500',
    section: 'games',
    filter: 'memory'
  },
  {
    id: 'creativeLab',
    label: 'Creative Lab',
    icon: Palette,
    iconBg: 'bg-luma-peach-soft text-luma-coral',
    section: 'games',
    filter: 'control'
  }
];

export function Sidebar({
  activeSidebarId = 'myWorld',
  onSelectSidebarItem
}) {
  return (
    <>
      {/* Desktop Left Vertical Sidebar with Subtle Botanical Corner */}
      <aside
        aria-label="Studio spaces"
        className="hidden lg:flex flex-col justify-between w-52 xl:w-56 flex-shrink-0 bg-luma-cream-warm border-r border-luma-border/80 px-3.5 py-6 min-h-[calc(100vh-64px)] sticky top-16 self-start relative overflow-hidden"
      >
        <nav className="space-y-2 relative z-10">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSidebarId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSidebarItem(item)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-sm font-bold transition-colors text-left ${
                  isActive
                    ? 'bg-luma-sage text-luma-navy shadow-luma-sm'
                    : 'text-luma-navy-muted hover:bg-white/80 hover:text-luma-navy'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${
                    isActive ? 'bg-white text-luma-green' : item.iconBg
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <SidebarBotanicalCorner className="w-44 h-40 absolute bottom-0 left-0 pointer-events-none select-none" />
      </aside>

      {/* Mobile / Tablet Compact Horizontal Spaces Strip */}
      <div className="lg:hidden bg-luma-cream-warm border-b border-luma-border px-4 py-2.5 flex items-center gap-2 overflow-x-auto">
        {SIDEBAR_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSidebarId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSidebarItem(item)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                isActive
                  ? 'bg-luma-sage text-luma-green'
                  : 'bg-white text-luma-navy-muted border border-luma-border'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
