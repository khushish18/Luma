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
    iconBg: 'bg-[#FFF5CE] text-[#9A6E1C]',
    section: 'home',
    filter: 'all'
  },
  {
    id: 'focusZone',
    label: 'Focus Zone',
    icon: Target,
    iconBg: 'bg-[#F0EBFC] text-[#55369E]',
    section: 'games',
    filter: 'attention'
  },
  {
    id: 'calmCorner',
    label: 'Calm Corner',
    icon: Flower2,
    iconBg: 'bg-[#ECF6EB] text-[#285A47]',
    section: 'games',
    filter: 'planning'
  },
  {
    id: 'memoryGames',
    label: 'Memory Games',
    icon: Puzzle,
    iconBg: 'bg-[#EDF3FC] text-[#3B5BA9]',
    section: 'games',
    filter: 'memory'
  },
  {
    id: 'creativeLab',
    label: 'Creative Lab',
    icon: Palette,
    iconBg: 'bg-[#FFF2E6] text-[#B85B37]',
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
      {/* Desktop Left Vertical Sidebar with Soft Lavender Surface */}
      <aside
        aria-label="Studio spaces"
        className="hidden lg:flex flex-col justify-between w-52 xl:w-56 flex-shrink-0 bg-gradient-to-b from-[#F5F2FC] via-[#EFEAF9] to-[#EAE5F8] border-r border-[#E6E0F5] px-3.5 py-6 min-h-[calc(100vh-64px)] sticky top-16 self-start relative overflow-hidden pr-surface pr-border"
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
                    ? 'bg-[#E2D9FA] text-[#1D1E42] shadow-sm pr-highlight pr-text-main'
                    : 'text-[#3D4261] hover:bg-white/75 hover:text-[#1D1E42] pr-text-muted pr-nav-item'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${
                    isActive
                      ? 'bg-white text-[#4E388E] pr-card pr-text-accent'
                      : `${item.iconBg} pr-card pr-text-accent`
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <SidebarBotanicalCorner className="w-44 h-40 absolute bottom-0 left-0 pointer-events-none select-none opacity-90" />
      </aside>

      {/* Mobile / Tablet Compact Horizontal Spaces Strip */}
      <div className="lg:hidden bg-[#F5F2FC] border-b border-[#E6E0F5] px-4 py-2.5 flex items-center gap-2 overflow-x-auto pr-surface pr-border">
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
                  ? 'bg-[#53359B] text-white pr-btn-primary'
                  : 'bg-white text-[#3D4261] border border-[#E4DFF2] pr-btn-secondary'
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
