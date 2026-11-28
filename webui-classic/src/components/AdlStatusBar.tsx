// Tells in a file list what ADL Search is doing with it, and how it ended
import { CircleCheck, LoaderCircle, TriangleAlert, X } from 'lucide-react';
import { useState } from 'react';
import type { FilelistSession } from '../api/types';
import { adlStatusLine } from '../lib/adl';

export const AdlStatusBar = ({ list }: { list: FilelistSession }) => {
  /** The run whose result has been closed */
  const [closed, setClosed] = useState<number>();
  const line = adlStatusLine(list);
  const ended = line?.kind === 'done' || line?.kind === 'failed';
  const shown = line && !(ended && closed === list.adl_status?.run);
  const Icon = line?.kind === 'busy' ? LoaderCircle : line?.kind === 'done' ? CircleCheck : TriangleAlert;

  return (
    // Always there, so that screen readers notice what appears in it
    <div role="status" className={shown ? `adl-status ${line.kind}` : undefined}>
      {shown && (
        <>
          <Icon size={14} className={line.kind === 'busy' ? 'spin' : line.kind === 'done' ? 'i-ok' : 'i-warn'} />
          <span className="grow selectable">{line.text}</span>
          {ended && (
            <button
              type="button"
              className="icon-button"
              aria-label="Close the ADL Search status"
              title="Close"
              onClick={() => setClosed(list.adl_status?.run)}
            >
              <X size={14} />
            </button>
          )}
        </>
      )}
    </div>
  );
};
