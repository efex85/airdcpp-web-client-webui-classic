import { PanelLeft, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { closeWindow } from '../actions';
import { windowMenu } from '../actions/mainMenu';
import { useDragTabs } from '../lib/useDragTabs';
import { tabEventStyle } from '../lib/tabEvents';
import { windowInfo } from '../lib/windows';
import { activate, useApp } from '../store/app';
import { colorsDoc, useDoc } from '../store/docs';
import { openMenu, useUi } from '../store/ui';

const OPEN_DELAY = 120;
const CLOSE_DELAY = 250;

/**
 * `vertical`: the tabs are in a column at the left side.
 * `rail`: only the icons are shown (with the colors of what has happened), and the whole list opens over the windows
 * while the mouse is over it
 */
export const TabBar = ({ vertical = false, rail = false }: { vertical?: boolean; rail?: boolean }) => {
  const state = useApp();
  const { highlight } = useDoc(colorsDoc);
  const bar = useRef<HTMLDivElement>(null);
  const { dragged, onPointerDown } = useDragTabs(bar, vertical);
  const [open, setOpen] = useState(false);
  const over = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const menuShown = useUi((s) => s.menu !== null);
  // The list stays open while a tab is moved or its menu is shown
  const held = dragged !== null || menuShown;

  const schedule = (value: boolean) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(value), value ? OPEN_DELAY : CLOSE_DELAY);
  };

  useEffect(() => {
    if (rail && !held && !over.current) {
      schedule(false);
    }
    return () => window.clearTimeout(timer.current);
  }, [rail, held]);

  useEffect(() => {
    bar.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [state.active]);

  const strip = (
    <div
      ref={bar}
      className={`tabbar${vertical ? ' vertical' : ''}${dragged ? ' dragging' : ''}`}
      role="tablist"
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      onWheel={(e) => {
        // A column scrolls by itself
        if (!vertical) {
          e.currentTarget.scrollLeft += e.deltaY;
        }
      }}
    >
      {state.tabs.map((key) => {
        const info = windowInfo(key, state, highlight);
        const selected = key === state.active;
        const event = selected ? undefined : info.event;
        return (
          <div
            key={key}
            className={`tab${selected ? ' active' : ''}${!selected && info.attention ? ` ${info.attention}` : ''}${event ? ' event' : ''}${key === dragged ? ' dragged' : ''}`}
            style={event && tabEventStyle(event)}
            data-key={key}
            data-event={event}
            title={dragged ? undefined : (info.detail ?? info.title)}
            onPointerDown={(e) => onPointerDown(e, key)}
            // Middle click closes the window
            onMouseDown={(e) => e.button === 1 && e.preventDefault()}
            onAuxClick={(e) => e.button === 1 && void closeWindow(key)}
            onContextMenu={(e) => {
              e.preventDefault();
              const { entries, more } = windowMenu(key);
              openMenu({ x: e.clientX, y: e.clientY }, entries, more, info.title);
            }}
          >
            <button type="button" role="tab" aria-selected={selected} onClick={() => activate(key)}>
              {info.icon}
              <span>{info.title}</span>
            </button>
            <button type="button" className="tab-close" aria-label={`Close ${info.title}`} onClick={() => void closeWindow(key)}>
              <X size={11} />
            </button>
          </div>
        );
      })}
    </div>
  );

  const heading = (
    <div className="tabbar-title">
      <PanelLeft size={14} />
      <span>Tabs</span>
    </div>
  );

  if (rail) {
    // The rail keeps its place in the layout, and the list opens over the windows
    return (
      <div className="tabbar-rail">
        <div
          className={`tabbar-side rail${open ? ' open' : ''}`}
          onPointerEnter={() => {
            over.current = true;
            schedule(true);
          }}
          onPointerLeave={() => {
            over.current = false;
            if (!held) {
              schedule(false);
            }
          }}
          onFocus={(e) => e.target.matches(':focus-visible') && setOpen(true)}
          onBlur={(e) => {
            if (!over.current && !e.currentTarget.contains(e.relatedTarget)) {
              setOpen(false);
            }
          }}
          onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
        >
          {heading}
          {strip}
        </div>
      </div>
    );
  }

  // At the left side the tabs have a heading of their own, in line with the topic of a hub and the headings of its users
  return vertical ? (
    <div className="tabbar-side">
      {heading}
      {strip}
    </div>
  ) : (
    strip
  );
};
