import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { closeWindow } from '../actions';
import { windowMenu } from '../actions/mainMenu';
import { useDragTabs } from '../lib/useDragTabs';
import { tabEventStyle } from '../lib/tabEvents';
import { windowInfo } from '../lib/windows';
import { activate, useApp } from '../store/app';
import { colorsDoc, useDoc } from '../store/docs';
import { openMenu } from '../store/ui';

/** `vertical`: the tabs are in a column at the left side */
export const TabBar = ({ vertical = false }: { vertical?: boolean }) => {
  const state = useApp();
  const { highlight } = useDoc(colorsDoc);
  const bar = useRef<HTMLDivElement>(null);
  const { dragged, onPointerDown } = useDragTabs(bar, vertical);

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

  // At the left side the tabs have a heading of their own, in line with the topic of a hub and the headings of its users
  return vertical ? (
    <div className="tabbar-side">
      <div className="tabbar-title">Tabs</div>
      {strip}
    </div>
  ) : (
    strip
  );
};
