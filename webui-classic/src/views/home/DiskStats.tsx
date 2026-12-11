// Free disk space in the System information widget
import { useEffect, useState } from 'react';
import type { ShareRoot } from '../../api/settingsTypes';
import { Progress } from '../../components/Progress';
import { useAccess } from '../../lib/access';
import { diskIsLow, diskUsedPercent, groupDisks, type Disk, type DiskInfo } from '../../lib/disks';
import { formatSize } from '../../lib/format';
import { useHeld } from '../../lib/useSelecting';
import { useApp } from '../../store/app';
import { socket } from '../../store/session';

const INTERVAL = 30_000;

/** The disks of the download folder and, with permission to see them, of the shared folders */
const loadDisks = async (shares: boolean, chosen: string[]): Promise<Disk[]> => {
  // Folders that are chosen in the settings of the widget replace the others
  if (chosen.length) {
    const infos = await socket.post<DiskInfo[]>('filesystem/disk_info', { paths: chosen });
    return groupDisks(
      chosen.map((path) => ({ name: path, path })),
      infos,
    );
  }

  const [settings, roots] = await Promise.all([
    socket.post<{ download_directory?: string }>('settings/get', { keys: ['download_directory'] }),
    shares ? socket.get<ShareRoot[]>('share_roots') : Promise.resolve([]),
  ]);
  const download = settings.download_directory;
  const folders = [
    ...(download ? [{ name: 'Download folder', path: download }] : []),
    ...roots
      .map((root) => ({ name: root.virtual_name, path: root.path }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  ];
  if (!folders.length) {
    return [];
  }

  const infos = await socket.post<DiskInfo[]>('filesystem/disk_info', { paths: folders.map((f) => f.path) });
  return groupDisks(folders, infos);
};

export const DiskStats = ({ active, held, paths }: { active: boolean; held: boolean; paths: string[] }) => {
  const access = useAccess();
  const shares = access('share_view');
  const generation = useApp((s) => s.generation);
  const [loaded, setDisks] = useState<Disk[]>([]);
  const disks = useHeld(loaded, held);
  const chosenKey = paths.join('\n');

  useEffect(() => {
    if (!active) {
      return;
    }

    let current = true;
    const load = () =>
      void loadDisks(shares, chosenKey ? chosenKey.split('\n') : []).then(
        (result) => current && setDisks(result),
        () => undefined,
      );
    load();
    const timer = setInterval(load, INTERVAL);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [shares, active, generation, chosenKey]);

  if (!disks.length) {
    return null;
  }

  return (
    <section className="stat-block" aria-label="Disk space">
      <header>
        <h3>Disk space</h3>
      </header>
      {disks.map((disk) => (
        <div className="disk" key={disk.folders[0]!.path} title={disk.folders.map((f) => f.path).join('\n')}>
          <Progress
            value={diskUsedPercent(disk)}
            low={diskIsLow(disk)}
            text={disk.total ? `${formatSize(disk.free)} free of ${formatSize(disk.total)}` : 'Size unknown'}
          />
        </div>
      ))}
    </section>
  );
};
