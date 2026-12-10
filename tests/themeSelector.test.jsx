// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../src/context/AuthContext', () => ({
  AuthProvider: ({ children }) => React.createElement(React.Fragment, null, children),
  useAuth: () => ({
    currentUser: { uid: 'demo_theme_user', displayName: 'Alex', role: 'child', isDemo: true },
    authMode: 'demo',
    isDemoMode: true,
    isFirebaseMode: false,
    switchRole: vi.fn(),
    logout: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    guestLogin: vi.fn()
  })
}));

vi.mock('react-chartjs-2', () => ({
  Line: () => React.createElement('canvas', { 'data-testid': 'line-chart' }),
  Bar: () => React.createElement('canvas', { 'data-testid': 'bar-chart' }),
  Doughnut: () => React.createElement('canvas', { 'data-testid': 'doughnut-chart' })
}));

import {
  ThemeProvider,
  THEME_STORAGE_KEY,
  APPEARANCE_THEMES,
  sanitizeAppearanceTheme,
  readStoredAppearanceTheme,
  persistAppearanceTheme,
  applyAppearanceThemeToDom
} from '../src/context/ThemeContext';
import { AccessibilityProvider } from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';
import { ThemeSelector } from '../src/components/ThemeSelector';
import { Navbar } from '../src/components/Navbar';
import { AuthScreen } from '../src/components/AuthScreen';
import { SettingsModal } from '../src/components/SettingsModal';
import { getChartThemeColors } from '../src/dashboard/ChartComponents';

function renderWithTheme(node) {
  return React.createElement(
    ThemeProvider,
    null,
    React.createElement(
      AccessibilityProvider,
      null,
      React.createElement(AudioProvider, null, node)
    )
  );
}

describe('Peach & Rose Soft Pastel Theme & Selector', () => {
  let container;
  let root;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-luma-appearance');
    document.documentElement.classList.remove('theme-peach-rose');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    localStorage.clear();
    document.documentElement.removeAttribute('data-luma-appearance');
    document.documentElement.classList.remove('theme-peach-rose');
  });

  it('defaults to Light Mode and offers only Light Mode and Peach & Rose options', () => {
    expect(APPEARANCE_THEMES.map((t) => t.id)).toEqual(['light', 'peach-rose']);
    expect(APPEARANCE_THEMES.some((t) => t.id === 'dark')).toBe(false);
    expect(sanitizeAppearanceTheme(null)).toBe('light');
    expect(sanitizeAppearanceTheme('dark')).toBe('light');
    expect(sanitizeAppearanceTheme('peach-rose')).toBe('peach-rose');
    expect(readStoredAppearanceTheme()).toBe('light');
  });

  it('toggles Peach & Rose ON/OFF from Navbar switch, removes dropdown menu, persists in localStorage, and restores after reload', async () => {
    await act(async () => {
      root.render(
        renderWithTheme(
          React.createElement(Navbar, {
            onOpenSettings: vi.fn(),
            activeView: 'child',
            setActiveView: vi.fn(),
            childSection: 'home',
            onSelectChildSection: vi.fn()
          })
        )
      );
    });

    expect(document.documentElement.getAttribute('data-luma-appearance')).toBe('light');
    expect(document.documentElement.classList.contains('theme-peach-rose')).toBe(false);
    expect(container.querySelector('[role="menu"]')).toBeNull();
    expect(container.querySelector('button[aria-haspopup="menu"]')).toBeNull();

    const toggle = container.querySelector('button[role="switch"]');
    expect(toggle).toBeTruthy();
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(toggle.getAttribute('aria-label')).toBe('Switch to Peach & Rose theme');
    expect(toggle.className).toContain('bg-[#D6D3DE]');
    expect(toggle.firstElementChild.className).toContain('translate-x-0');

    await act(async () => {
      toggle.click();
    });

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('peach-rose');
    expect(document.documentElement.getAttribute('data-luma-appearance')).toBe('peach-rose');
    expect(document.documentElement.classList.contains('theme-peach-rose')).toBe(true);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(toggle.getAttribute('aria-label')).toBe('Switch to Light theme');
    expect(toggle.className).toContain('bg-[#C77F83]');
    expect(toggle.firstElementChild.className).toContain('translate-x-5');

    // Simulate reload by unmounting and remounting fresh ThemeProvider
    await act(async () => {
      root.unmount();
    });
    document.documentElement.removeAttribute('data-luma-appearance');
    document.documentElement.classList.remove('theme-peach-rose');

    root = createRoot(container);
    await act(async () => {
      root.render(renderWithTheme(React.createElement(ThemeSelector)));
    });

    expect(document.documentElement.getAttribute('data-luma-appearance')).toBe('peach-rose');
    expect(document.documentElement.classList.contains('theme-peach-rose')).toBe(true);
    const reloadedToggle = container.querySelector('button[role="switch"]');
    expect(reloadedToggle.getAttribute('aria-checked')).toBe('true');
    expect(reloadedToggle.getAttribute('aria-label')).toBe('Switch to Light theme');

    // Toggle back OFF -> returns cleanly to Light Mode
    await act(async () => {
      reloadedToggle.click();
    });

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(document.documentElement.getAttribute('data-luma-appearance')).toBe('light');
    expect(reloadedToggle.getAttribute('aria-checked')).toBe('false');
  });

  it('supports switching between Light Mode and Peach & Rose on AuthScreen (Login & Signup) via switch', async () => {
    await act(async () => {
      root.render(renderWithTheme(React.createElement(AuthScreen)));
    });

    const toggle = container.querySelector('button[role="switch"]');
    expect(toggle).toBeTruthy();
    expect(toggle.getAttribute('aria-checked')).toBe('false');

    await act(async () => {
      toggle.click();
    });

    expect(document.documentElement.getAttribute('data-luma-appearance')).toBe('peach-rose');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('peach-rose');
    expect(toggle.getAttribute('aria-checked')).toBe('true');
  });

  it('includes Appearance Theme selector in SettingsModal and restores Light Mode on Restore Defaults', async () => {
    persistAppearanceTheme('peach-rose');
    applyAppearanceThemeToDom('peach-rose');

    await act(async () => {
      root.render(
        renderWithTheme(
          React.createElement(SettingsModal, {
            isOpen: true,
            onClose: vi.fn(),
            onOpenConsent: vi.fn()
          })
        )
      );
    });

    const peachButton = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Peach & Rose')
    );
    const lightButton = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Light Mode')
    );
    expect(peachButton).toBeTruthy();
    expect(lightButton).toBeTruthy();
    expect(peachButton.getAttribute('aria-pressed')).toBe('true');
    expect(lightButton.getAttribute('aria-pressed')).toBe('false');

    const restoreBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Restore Defaults')
    );
    expect(restoreBtn).toBeTruthy();

    await act(async () => {
      restoreBtn.click();
    });

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(document.documentElement.getAttribute('data-luma-appearance')).toBe('light');
    expect(document.documentElement.classList.contains('theme-peach-rose')).toBe(false);
  });

  it('adapts chart palette for Peach & Rose while keeping Light Mode and High-Contrast Mode intact', () => {
    const lightColors = getChartThemeColors(false, false);
    const peachColors = getChartThemeColors(false, true);
    const highContrastColors = getChartThemeColors(true, true);

    expect(lightColors.axisTextColor).toBe('#51587A');
    expect(lightColors.linePrimaryColor).toBe('#285A47');

    expect(peachColors.axisTextColor).toBe('#795F64');
    expect(peachColors.legendTextColor).toBe('#49363C');
    expect(peachColors.linePrimaryColor).toBe('#A65D62');
    expect(peachColors.weeklyPrimaryBg).toBe('#C77F83');
    expect(peachColors.weeklySecondaryBg).toBe('#DDA5A0');

    expect(highContrastColors.axisTextColor).toBe('#161933');
    expect(highContrastColors.linePrimaryColor).toBe('#16382C');
  });
});
