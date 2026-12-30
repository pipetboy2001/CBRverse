import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { useKeyboardNavigation } from './useKeyboardNavigation';
import type { ReadingDirection } from '../types';

const press = (key: string, target: EventTarget = document.body, init: KeyboardEventInit = {}) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));

const setup = (current: number, { total = 5, cascade = false, direction = 'comic' as ReadingDirection } = {}) => {
  const viewer = { goTo: vi.fn(), advance: vi.fn(), zoomBy: vi.fn() };
  const onNavigate = vi.fn();
  renderHook(() => useKeyboardNavigation({ current: viewer }, total, current, cascade, direction, onNavigate));
  return { ...viewer, onNavigate };
};

afterEach(cleanup);

describe('useKeyboardNavigation', () => {
  it('no hace nada si no hay páginas', () => {
    const { goTo } = setup(0, { total: 0 });
    press('ArrowRight');
    expect(goTo).not.toHaveBeenCalled();
  });

  it('las flechas y A/D pasan de página', () => {
    const { goTo, onNavigate } = setup(2);
    press('ArrowRight');
    press('d');
    press('ArrowLeft');
    press('A');
    expect(goTo.mock.calls).toEqual([[3], [3], [1], [1]]);
    expect(onNavigate).toHaveBeenCalledTimes(4);
  });

  it('en manga la izquierda avanza, pero no en cascada', () => {
    const page = setup(2, { direction: 'manga' });
    press('ArrowLeft');
    expect(page.goTo).toHaveBeenCalledWith(3);
    cleanup();

    const cascade = setup(2, { direction: 'manga', cascade: true });
    press('ArrowLeft');
    expect(cascade.goTo).toHaveBeenCalledWith(1);
  });

  it('Home y End van a los extremos; espacio avanza dentro de la página', () => {
    const { goTo, advance } = setup(2);
    press('Home');
    press('End');
    press(' ');
    press(' ', document.body, { shiftKey: true });
    expect(goTo.mock.calls).toEqual([[0], [4]]);
    expect(advance.mock.calls).toEqual([[1], [-1]]);
  });

  it('no le roba las teclas a un control enfocado ni a los atajos del navegador', () => {
    const { goTo } = setup(2);
    const slider = document.body.appendChild(document.createElement('input'));
    press('ArrowRight', slider);
    press('d', document.body, { ctrlKey: true });
    expect(goTo).not.toHaveBeenCalled();
    slider.remove();
  });
});
