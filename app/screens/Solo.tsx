// Solo games, loaded on demand.
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Spinner } from '../ui';

const solitaire = () => import('../games/Solitaire');
const SOLO: Record<string, () => Promise<{ default: ComponentType<{ game: string; day?: boolean }> }>> = {
  codeword: () => import('../games/Codeword'),
  fusion: () => import('../games/Fusion'),
  tiles: solitaire,
  bubble: solitaire,
  burst: solitaire,
  hop: solitaire,
  dungeon: solitaire,
  tubes: solitaire,
  sweeper: solitaire,
};

export function Solo({ game, day }: { game: string; day?: boolean }) {
  const [Game, setGame] = useState<ComponentType<{ game: string; day?: boolean }> | null>(null);
  useEffect(() => {
    SOLO[game]().then((m) => setGame(() => m.default));
  }, [game]);
  return Game ? <Game game={game} day={day} key={game} /> : <div class="center-screen"><Spinner /></div>;
}
