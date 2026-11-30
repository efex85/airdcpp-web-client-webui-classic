import { FolderOpen, MessageSquare, Pencil, Trash2, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { browseUser, grantSlot, matchQueue, openPrivateChat, openUser, userMenu } from '../actions';
import { editFavoriteUser, refreshFavoriteUsers, removeFavoriteUsers, updateFavoriteUser } from '../actions/favoriteUsers';
import type { FavoriteUser, HintedUser } from '../api/types';
import { DataTable, type Column, type RowMenu } from '../components/DataTable';
import { useAccess } from '../lib/access';
import { formatDate, formatSize } from '../lib/format';
import { favoriteNick, nickClass, withFavorite } from '../lib/user';
import { favoriteUsers } from '../store/favoriteUsers';
import { useLiveList } from '../store/live';
import type { MenuEntry } from '../store/ui';

const hinted = (f: FavoriteUser): HintedUser => {
  const flags = withFavorite(f.user.flags, true);
  return {
    ...f.user,
    nicks: favoriteNick(f),
    flags: !f.online && !flags.includes('offline') ? [...flags, 'offline'] : flags,
  };
};

const hubText = (f: FavoriteUser) => (f.online ? (f.user.hub_names ?? f.hub_url) : f.hub_url);

type Flag = 'auto_grant' | 'override_limiter';

const columns = (canEdit: boolean): Column<FavoriteUser>[] => {
  const checkbox = (id: Flag, title: string, width: number): Column<FavoriteUser> => ({
    id,
    title,
    width,
    value: (f) => (f[id] ? 'Yes' : 'No'),
    render: (f) => (
      <input
        type="checkbox"
        aria-label={title}
        checked={f[id]}
        disabled={!canEdit}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onChange={(e) => void updateFavoriteUser(f.id, { [id]: e.target.checked })}
      />
    ),
  });

  return [
    {
      id: 'nick',
      title: 'Nick',
      width: 180,
      value: favoriteNick,
      render: (f) => <span className={nickClass(hinted(f).flags)}>{favoriteNick(f)}</span>,
    },
    { id: 'hub', title: 'Hub', width: 220, mobile: 'detail', value: hubText },
    {
      id: 'seen',
      title: 'Last seen',
      width: 120,
      mobile: 'right',
      // Online users first when the newest are shown first
      value: (f) => (f.online ? Number.MAX_SAFE_INTEGER : f.last_seen),
      render: (f) => (f.online ? 'Online' : f.last_seen ? formatDate(f.last_seen) : 'Unknown'),
    },
    { id: 'description', title: 'Description', width: 200, mobile: 'detail', value: (f) => f.description },
    checkbox('auto_grant', 'Auto grant slot', 100),
    checkbox('override_limiter', 'Override limiter', 100),
    {
      id: 'queued',
      title: 'Queued',
      width: 80,
      align: 'right',
      value: (f) => f.queued,
      render: (f) => formatSize(f.queued),
    },
    {
      id: 'shared',
      title: 'Shared',
      width: 80,
      align: 'right',
      value: (f) => f.share_size ?? -1,
      render: (f) => (f.share_size === null ? '' : formatSize(f.share_size)),
    },
    { id: 'tag', title: 'Tag', width: 220, defaultHidden: true, value: (f) => f.tag ?? '' },
    { id: 'ip', title: 'IP', width: 120, defaultHidden: true, value: (f) => f.ip ?? '' },
  ];
};

export const FavoriteUsers = ({ active }: { active: boolean }) => {
  const users = useLiveList(favoriteUsers);
  const canEdit = useAccess()('settings_edit');
  const [selected, setSelected] = useState<string[]>([]);
  const current = users.filter((f) => selected.includes(f.id));
  const single = current.length === 1 ? current[0] : null;

  useEffect(() => {
    if (active) {
      void refreshFavoriteUsers();
    }
  }, [active]);

  const activate = (f: FavoriteUser) => {
    if (f.online) {
      void openUser(hinted(f));
    } else if (canEdit) {
      void editFavoriteUser(f);
    }
  };

  const toggle = (items: FavoriteUser[], id: Flag, label: string): MenuEntry => {
    const all = items.every((f) => f[id]);
    return {
      label,
      checked: all,
      disabled: !canEdit,
      onClick: () => items.forEach((f) => void updateFavoriteUser(f.id, { [id]: !all })),
    };
  };

  const menu = (items: FavoriteUser[]): RowMenu => {
    const one = items.length === 1 ? items[0] : null;
    const online = items.filter((f) => f.online).map(hinted);
    return {
      entries: [
        ...(one
          ? userMenu(hinted(one), { favorites: false })
          : [
              { label: 'Match queue', disabled: !online.length, onClick: () => online.forEach((u) => void matchQueue(u)) },
              { label: 'Grant extra slot', onClick: () => items.forEach((f) => void grantSlot(hinted(f))) },
            ]),
        'separator',
        { label: 'Properties…', disabled: !one || !canEdit, onClick: () => void editFavoriteUser(one!) },
        toggle(items, 'auto_grant', 'Auto grant slot'),
        toggle(items, 'override_limiter', 'Override limiter'),
        'separator',
        { label: 'Remove', disabled: !canEdit, onClick: () => void removeFavoriteUsers(items) },
      ],
    };
  };

  return (
    <div className="view">
      <div className="view-main">
        <DataTable
          id="favoriteUsers"
          label="Favorite users"
          columns={columns(canEdit)}
          items={users}
          itemKey={(f) => f.id}
          icon={(f) => <User size={13} className={f.online ? 'i-star' : 'i-muted'} />}
          defaultSort={{ column: 'nick', desc: false }}
          onSelect={(items) => setSelected(items.map((f) => f.id))}
          onActivate={activate}
          onDelete={(items) => canEdit && void removeFavoriteUsers(items)}
          menu={menu}
          empty={
            favoriteUsers.loaded
              ? 'No favorite users. Add them with “Add to favorite users” in the menu of a user.'
              : 'The favorite users are not available'
          }
        />
      </div>
      <div className="view-buttons favorite-user-buttons">
        <button type="button" disabled={!single?.online} onClick={() => void browseUser(hinted(single!))}>
          <FolderOpen size={13} /> Get file list
        </button>
        <button type="button" disabled={!single?.online} onClick={() => void openPrivateChat(hinted(single!))}>
          <MessageSquare size={13} /> Message
        </button>
        <button type="button" disabled={!single || !canEdit} onClick={() => void editFavoriteUser(single!)}>
          <Pencil size={13} /> Properties
        </button>
        <button type="button" disabled={!current.length || !canEdit} onClick={() => void removeFavoriteUsers(current)}>
          <Trash2 size={13} /> Remove
        </button>
      </div>
    </div>
  );
};
