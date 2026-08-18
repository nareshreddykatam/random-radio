import { useEffect } from 'react';

interface KeyboardShortcutHandlers {
  onTogglePlay: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onToggleMute: () => void;
  onToggleShuffle?: () => void;
  onToggleFavorite?: () => void;
  onToggleQueue?: () => void;
  onToggleSearch?: () => void;
  onCloseModals?: () => void;
}

export function useKeyboardShortcuts(handlers: KeyboardShortcutHandlers) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeElement = document.activeElement;
      const isInput =
        activeElement &&
        (activeElement.tagName === 'INPUT' ||
          activeElement.tagName === 'TEXTAREA' ||
          activeElement.tagName === 'SELECT' ||
          (activeElement as HTMLElement).isContentEditable);

      if (isInput) {
        if (e.key === 'Escape' && handlers.onCloseModals) {
          handlers.onCloseModals();
        }
        return;
      }

      switch (e.code) {
        case 'Space':
          e.preventDefault();
          handlers.onTogglePlay();
          break;
        case 'ArrowRight':
          e.preventDefault();
          handlers.onNext();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          handlers.onPrevious();
          break;
        case 'KeyM':
          handlers.onToggleMute();
          break;
        case 'KeyS':
          handlers.onToggleShuffle?.();
          break;
        case 'KeyL':
        case 'KeyF':
          handlers.onToggleFavorite?.();
          break;
        case 'KeyQ':
          handlers.onToggleQueue?.();
          break;
        case 'KeyK':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            handlers.onToggleSearch?.();
          }
          break;
        case 'Slash':
          e.preventDefault();
          handlers.onToggleSearch?.();
          break;
        case 'Escape':
          handlers.onCloseModals?.();
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handlers]);
}
