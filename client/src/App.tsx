import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_CURSOR_STYLE,
  type CursorStyle,
} from '@the-cursor-dance/shared';
import { DanceClearing } from './components/DanceClearing';
import { InvitationView } from './components/InvitationView';

const NAME_STORAGE_KEY = 'tcd_dancer_name';
const CURSOR_STORAGE_KEY = 'tcd_cursor_style';

function readDanceIdFromPath(pathname: string): string | null {
  const match = /^\/d\/([a-z0-9][a-z0-9-]{2,31})\/?$/i.exec(pathname);
  return match ? match[1].toLowerCase() : null;
}

function loadSavedCursor(): CursorStyle {
  try {
    const raw = localStorage.getItem(CURSOR_STORAGE_KEY);
    if (!raw) return DEFAULT_CURSOR_STYLE;
    const parsed = JSON.parse(raw) as Partial<CursorStyle>;
    return {
      ...DEFAULT_CURSOR_STYLE,
      ...parsed,
    };
  } catch {
    return DEFAULT_CURSOR_STYLE;
  }
}

export function App() {
  const [danceId, setDanceId] = useState<string | null>(() =>
    readDanceIdFromPath(window.location.pathname),
  );
  const [name, setName] = useState<string>(() => {
    try {
      return localStorage.getItem(NAME_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [cursor, setCursor] = useState<CursorStyle>(loadSavedCursor);

  useEffect(() => {
    const onPop = () => {
      setDanceId(readDanceIdFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const handleNameChange = useCallback((nextName: string) => {
    setName(nextName);
    try {
      localStorage.setItem(NAME_STORAGE_KEY, nextName);
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistCursor = useCallback((nextCursor: CursorStyle) => {
    setCursor(nextCursor);
    try {
      // Avoid storing huge data URLs in localStorage
      if (nextCursor.customImageUrl && nextCursor.customImageUrl.length > 200_000) {
        return;
      }
      localStorage.setItem(CURSOR_STORAGE_KEY, JSON.stringify(nextCursor));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const handleCursorPatch = useCallback((patch: Partial<CursorStyle>) => {
    setCursor((prev) => {
      const next: CursorStyle = { ...prev, ...patch };
      if (patch.customImageUrl === '') delete next.customImageUrl;
      if (Array.isArray(patch.frames) && patch.frames.length === 0) delete next.frames;
      try {
        localStorage.setItem(CURSOR_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const enterDance = useCallback((nextDanceId: string) => {
    const clean = nextDanceId.trim().toLowerCase();
    window.history.pushState({}, '', `/d/${clean}`);
    setDanceId(clean);
  }, []);

  const leaveDance = useCallback(() => {
    window.history.pushState({}, '', '/');
    setDanceId(null);
  }, []);

  if (danceId) {
    return (
      <DanceClearing
        danceId={danceId}
        initialName={name || 'Dancer'}
        initialCursor={cursor}
        onCursorPersist={persistCursor}
        onLeave={leaveDance}
      />
    );
  }

  return (
    <InvitationView
      name={name}
      cursor={cursor}
      onNameChange={handleNameChange}
      onCursorChange={handleCursorPatch}
      onEnterDance={enterDance}
    />
  );
}
