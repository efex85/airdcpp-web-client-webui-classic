// The Away picture of the toolbar and the phone menu, with a "z" while the client is idle away
import awayIcon from '../assets/icons/away.png';
import type { AwayState } from '../lib/away';

export const AwayIcon = ({ state }: { state: AwayState }) => (
  <>
    <img src={awayIcon} alt="" width={20} height={20} draggable={false} />
    {state === 'idle' && (
      <span className="away-idle" aria-hidden="true">
        z
      </span>
    )}
  </>
);
