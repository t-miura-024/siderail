import type { Mock } from 'vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  closeTab,
  createBackgroundTab,
  createPinnedTab,
  getTab,
  onTabsChanged,
  pinTab,
  resetTabUrl,
  setTabMuted,
  unpinTab,
} from './tabs';

type Listener = () => void;

interface MockEvent {
  addListener: Mock<(listener: Listener) => void>;
  removeListener: Mock<(listener: Listener) => void>;
}

const TAB_EVENT_NAMES = [
  'onCreated',
  'onRemoved',
  'onActivated',
  'onMoved',
  'onUpdated',
  'onAttached',
  'onDetached',
] as const;

type TabEventName = (typeof TAB_EVENT_NAMES)[number];

function createMockEvent(): MockEvent {
  return {
    addListener: vi.fn<(listener: Listener) => void>(),
    removeListener: vi.fn<(listener: Listener) => void>(),
  };
}

function createTabsEvents(): Record<TabEventName, MockEvent> {
  return {
    onCreated: createMockEvent(),
    onRemoved: createMockEvent(),
    onActivated: createMockEvent(),
    onMoved: createMockEvent(),
    onUpdated: createMockEvent(),
    onAttached: createMockEvent(),
    onDetached: createMockEvent(),
  };
}

function setupChrome(): Record<TabEventName, MockEvent> {
  const events = createTabsEvents();
  vi.stubGlobal('chrome', { tabs: events });
  return events;
}

function getRegisteredListener(event: MockEvent): Listener {
  const listener = event.addListener.mock.calls[0]?.[0];
  if (listener === undefined) {
    throw new Error('リスナーが登録されていません');
  }
  return listener;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('onTabsChanged', () => {
  it('タブの追加・削除・アクティブ変更・並べ替え・更新・ウィンドウ間移動を購読する', () => {
    const events = setupChrome();

    onTabsChanged(() => {});

    for (const name of TAB_EVENT_NAMES) {
      expect(events[name].addListener).toHaveBeenCalledTimes(1);
    }
  });

  it('ウィンドウ間の移動（onDetached / onAttached）でもリスナーを呼ぶ', () => {
    const events = setupChrome();
    const listener = vi.fn<Listener>();

    onTabsChanged(listener);

    getRegisteredListener(events.onDetached)();
    getRegisteredListener(events.onAttached)();

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('unsubscribe で購読したすべてのイベントからリスナーを解除する', () => {
    const events = setupChrome();

    const unsubscribe = onTabsChanged(() => {});
    const listener = getRegisteredListener(events.onCreated);

    unsubscribe();

    for (const name of TAB_EVENT_NAMES) {
      expect(events[name].removeListener).toHaveBeenCalledWith(listener);
    }
  });
});

describe('closeTab', () => {
  it('ピン留めタブはピン留めを解除してから閉じる', async () => {
    const calls: string[] = [];
    const get = vi.fn().mockResolvedValue({ id: 1, pinned: true });
    const update = vi.fn().mockImplementation(async () => {
      calls.push('update');
      return { id: 1, pinned: false };
    });
    const remove = vi.fn().mockImplementation(async () => {
      calls.push('remove');
    });
    vi.stubGlobal('chrome', { tabs: { get, update, remove } });

    await closeTab(1);

    expect(update).toHaveBeenCalledWith(1, { pinned: false });
    expect(remove).toHaveBeenCalledWith(1);
    expect(calls).toEqual(['update', 'remove']);
  });

  it('ピン留めしていないタブは閉じるだけ', async () => {
    const get = vi.fn().mockResolvedValue({ id: 1, pinned: false });
    const update = vi.fn();
    const remove = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('chrome', { tabs: { get, update, remove } });

    await closeTab(1);

    expect(remove).toHaveBeenCalledWith(1);
    expect(update).not.toHaveBeenCalled();
  });

  it('すでに閉じているタブは成功として扱う', async () => {
    const get = vi.fn().mockRejectedValue(new Error('No tab with id: 1.'));
    const remove = vi.fn();
    vi.stubGlobal('chrome', { tabs: { get, remove } });

    await expect(closeTab(1)).resolves.toBeUndefined();
    expect(remove).not.toHaveBeenCalled();
  });

  it('取得後に閉じられたタブも成功として扱う', async () => {
    const get = vi.fn().mockResolvedValue({ id: 1, pinned: false });
    const remove = vi.fn().mockRejectedValue(new Error('No tab with id: 1.'));
    vi.stubGlobal('chrome', { tabs: { get, remove } });

    await expect(closeTab(1)).resolves.toBeUndefined();
  });

  it('タブが存在しない以外のエラーはそのまま投げる', async () => {
    const error = new Error('Tabs cannot be edited right now');
    const get = vi.fn().mockResolvedValue({ id: 1, pinned: false });
    const remove = vi.fn().mockRejectedValue(error);
    vi.stubGlobal('chrome', { tabs: { get, remove } });

    await expect(closeTab(1)).rejects.toBe(error);
  });
});

describe('Pin 用のタブ操作', () => {
  it('createPinnedTab はピン留めしてアクティブなタブを開く', async () => {
    const create = vi.fn().mockResolvedValue({ id: 1 });
    vi.stubGlobal('chrome', { tabs: { create } });

    await createPinnedTab('https://example.com/');

    expect(create).toHaveBeenCalledWith({
      url: 'https://example.com/',
      pinned: true,
      active: true,
    });
  });

  it('createBackgroundTab はアクティブにしないタブを開く', async () => {
    const create = vi.fn().mockResolvedValue({ id: 1 });
    vi.stubGlobal('chrome', { tabs: { create } });

    await createBackgroundTab('https://example.com/');

    expect(create).toHaveBeenCalledWith({ url: 'https://example.com/', active: false });
  });

  it('pinTab は pinned: true を渡す', async () => {
    const update = vi.fn().mockResolvedValue({ id: 1 });
    vi.stubGlobal('chrome', { tabs: { update } });

    await pinTab(1);

    expect(update).toHaveBeenCalledWith(1, { pinned: true });
  });

  it('unpinTab は pinned: false を渡す', async () => {
    const update = vi.fn().mockResolvedValue({ id: 1 });
    vi.stubGlobal('chrome', { tabs: { update } });

    await unpinTab(1);

    expect(update).toHaveBeenCalledWith(1, { pinned: false });
  });

  it('resetTabUrl は URL を更新する', async () => {
    const update = vi.fn().mockResolvedValue({ id: 1 });
    vi.stubGlobal('chrome', { tabs: { update } });

    await resetTabUrl(1, 'https://example.com/');

    expect(update).toHaveBeenCalledWith(1, { url: 'https://example.com/' });
  });

  it('setTabMuted はミュート状態を更新する', async () => {
    const update = vi.fn().mockResolvedValue({ id: 1 });
    vi.stubGlobal('chrome', { tabs: { update } });

    await setTabMuted(1, true);

    expect(update).toHaveBeenCalledWith(1, { muted: true });
  });

  it('getTab は存在しないタブに対して undefined を返す', async () => {
    const get = vi.fn().mockRejectedValue(new Error('not found'));
    vi.stubGlobal('chrome', { tabs: { get } });

    await expect(getTab(1)).resolves.toBeUndefined();
  });
});
