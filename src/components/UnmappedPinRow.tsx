import type { Tab } from '@/lib/chrome';
import { getTabTitle } from '@/features/tabs/tabs';
import { openContextMenu, ROW_HORIZONTAL_PADDING, type ContextMenuPosition } from './BookmarkRow';
import { CloseIcon } from './CloseIcon';
import { Favicon } from './Favicon';
import { SpeakerIcon } from './SpeakerIcon';

interface UnmappedPinRowProps {
  tab: Tab;
  onActivate: () => void;
  onClose: () => void;
  onToggleMute: (muted: boolean) => void;
  onOpenContextMenu: (position: ContextMenuPosition) => void;
}

/**
 * Chrome 側でピン留めされたまま、対応するブックマークがない行。
 * 並び順を保存できないためドラッグには対応しない。
 *
 * 閉じるボタンは通常のピン行と同じく、行の右端に置いた通常フローのセグメント。
 * 絶対配置のオーバーレイにしないことで、行の高さいっぱいが常にクリック対象になる。
 */
export function UnmappedPinRow({
  tab,
  onActivate,
  onClose,
  onToggleMute,
  onOpenContextMenu,
}: UnmappedPinRowProps) {
  const title = getTabTitle(tab);
  const muted = tab.mutedInfo?.muted === true;
  const showMedia = tab.audible === true || muted;

  return (
    <div
      className={[
        'group relative flex h-10 w-full items-center gap-3 rounded-xl text-[15px] transition-colors',
        tab.active ? 'bg-sidebar-active' : 'hover:bg-sidebar-hover',
      ].join(' ')}
      style={{ paddingLeft: `${ROW_HORIZONTAL_PADDING}px` }}
      onContextMenu={(event) => {
        openContextMenu(event, onOpenContextMenu);
      }}
    >
      <span className="shrink-0">
        <Favicon key={tab.url} url={tab.url} />
      </span>

      <button
        type="button"
        onClick={onActivate}
        aria-current={tab.active ? 'page' : undefined}
        className="flex h-full min-w-0 flex-1 items-center text-left text-sidebar-text"
      >
        <span className="min-w-0 truncate">{title}</span>
      </button>

      <div
        className={[
          'flex h-full shrink-0 items-center rounded-r-xl transition-colors hover:bg-white/10',
          showMedia ? 'w-16' : 'w-10',
        ].join(' ')}
      >
        {showMedia && (
          <button
            type="button"
            onClick={() => {
              onToggleMute(!muted);
            }}
            aria-label={muted ? `${title} のミュートを解除` : `${title} をミュート`}
            title={muted ? 'ミュートを解除' : 'ミュート'}
            className="flex h-full w-6 items-center justify-center text-sidebar-muted transition-colors hover:text-sidebar-text focus-visible:outline-none"
          >
            <SpeakerIcon muted={muted} />
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label={`${title} のタブを閉じる`}
          title="タブを閉じる"
          className="flex h-full flex-1 items-center justify-center text-sidebar-muted opacity-0 transition-opacity group-hover:opacity-100 hover:text-sidebar-text focus-visible:opacity-100 focus-visible:outline-none"
        >
          <CloseIcon />
        </button>
      </div>
    </div>
  );
}
