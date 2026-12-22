import { useState } from 'react';
import { PLACES, PLACE_IDS, type PlaceId } from '../game/places';
import {
  DEFENDERS, DEFENDER_IDS, RED_RULES, chanceOf, newRedGame, redLesson, redMoveProblem, redPlay, redSkip,
  type DefenderId, type RedGame, type RedMove,
} from '../game/red';
import { OfficeMap, type Shown } from './OfficeMap';
import { loadWins, redWinKey, saveWin } from './wins';

const seedNow = () => String(Math.floor(Math.random() * 1_000_000));
const percent = (chance: number) => `${Math.round(chance * 100)}%`;

export function RedApp({ onSide }: { onSide: () => void }) {
  const [game, setGame] = useState<RedGame | null>(null);
  const start = (defender: DefenderId) => setGame(newRedGame(seedNow(), defender));
  const update = (next: RedGame) => {
    if (next.outcome === 'won') saveWin(redWinKey(next.defender));
    setGame(next);
  };
  if (!game) return <RedIntro onPick={start} onSide={onSide} />;
  return <RedMatch key={game.seed} game={game} setGame={update} onStart={start} onChoose={() => setGame(null)} />;
}

function RedIntro({ onPick, onSide }: { onPick: (id: DefenderId) => void; onSide: () => void }) {
  const [wins] = useState(loadWins);
  return (
    <main className="intro">
      <h1>Włam się i wykradnij dane.</h1>
      <p>
        Droga jest jedna: strona WWW albo komputer, potem serwer plików, na końcu baza. Masz {RED_RULES.movesPerTurn} ruchy na turę, potem rusza
        się obrońca.
      </p>
      <ol>
        <li>
          <strong>Wejdź głośno</strong>: łatwiej się udaje, ale zawsze włącza alarm.
        </li>
        <li>
          <strong>Wejdź po cichu</strong>: trudniej się udaje, ale alarm jest rzadko.
        </li>
        <li>
          <strong>Zrób zmyłkę</strong>: włączasz pusty alarm i obrońca traci na niego ruch.
        </li>
      </ol>
      <p>Obrońca najpierw musi Cię znaleźć, a dopiero następnym ruchem może Cię wyrzucić. Potem trudniej wejść w to samo miejsce.</p>
      <p className="goal">
        Cel: {RED_RULES.dataParts} części danych w {RED_RULES.turns} tur.
      </p>
      <h2 className="pick">Kto dziś pilnuje firmy?</h2>
      <ul className="foes">
        {DEFENDER_IDS.map((id) => {
          const won = wins.includes(redWinKey(id));
          return (
            <li key={id}>
              <button type="button" onClick={() => onPick(id)}>
                <span className="foe-name">
                  {DEFENDERS[id].name}
                  <span className="beaten">
                    <i className={won ? 'is-won' : ''} role="img" aria-label={won ? 'pokonany' : 'jeszcze nie pokonany'} />
                  </span>
                </span>
                <span className="soft">{DEFENDERS[id].about}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="g-next side-switch" onClick={onSide}>
        Zmień stronę
      </button>
    </main>
  );
}

function shownPlaces(game: RedGame): Record<PlaceId, Shown> {
  return Object.fromEntries(
    PLACE_IDS.map((id) => {
      const alarm = game.alarms.includes(id);
      if (game.found.includes(id)) return [id, { look: 'taken', note: 'znalazł Cię!', alarm }];
      if (game.taken.includes(id)) return [id, { look: 'taken', note: 'jesteś tutaj', alarm }];
      return [id, { look: 'plain', note: game.repaired[id] ? 'trudniej wejść' : undefined, alarm }];
    }),
  ) as Record<PlaceId, Shown>;
}

/** The deepest place that can be entered now, or the database when you are in it. */
function bestTarget(game: RedGame): PlaceId {
  if (game.taken.includes('db') || game.taken.includes('files')) return 'db';
  if (!redMoveProblem(game, 'loud', 'files')) return 'files';
  return 'www';
}

interface MatchProps {
  game: RedGame;
  setGame: (game: RedGame) => void;
  onStart: (id: DefenderId) => void;
  onChoose: () => void;
}

function RedMatch({ game, setGame, onStart, onChoose }: MatchProps) {
  const [selected, setSelected] = useState<PlaceId>('www');
  /** Events added by the last click. */
  const [from, setFrom] = useState(0);
  const who = DEFENDERS[game.defender];
  const fresh = game.events.slice(from);

  const arrive = (after: RedGame) => {
    setFrom(game.events.length);
    setGame(after);
    if (after.taken.join() !== game.taken.join()) setSelected(bestTarget(after));
  };

  const news = fresh.map((event, i) => (
    <p key={from + i} className={`message tone-${event.tone}`}>
      {event.text}
    </p>
  ));
  const map = <OfficeMap places={shownPlaces(game)} selected={game.outcome ? null : selected} onSelect={game.outcome ? undefined : setSelected} />;

  if (game.outcome) {
    const won = game.outcome === 'won';
    const next = won ? DEFENDER_IDS[DEFENDER_IDS.indexOf(game.defender) + 1] : undefined;
    return (
      <div className="match">
        <RedTopBar game={game} />
        <div className="stage">{map}</div>
        <aside className="panel">
          <section className={`ending ${won ? 'is-won' : 'is-lost'}`}>
            <h1>{won ? 'Masz wszystkie dane!' : 'Obrońca wytrzymał'}</h1>
            {redLesson(game).map((text) => (
              <p key={text}>{text}</p>
            ))}
          </section>
          <section>
            <h2>Przebieg gry</h2>
            <ol className="history">
              {game.events.map((event, i) => (
                <li key={i}>
                  <span className="soft">Tura {event.turn}.</span> {event.text}
                </li>
              ))}
            </ol>
          </section>
          <footer>
            <button type="button" className="g-main" onClick={() => onStart(next ?? game.defender)}>
              {next ? `Dalej: ${DEFENDERS[next].name}` : `${who.name} jeszcze raz`}
            </button>
            <button type="button" className="g-next" onClick={onChoose}>
              Wybierz obrońcę albo stronę
            </button>
          </footer>
        </aside>
      </div>
    );
  }

  const { name } = PLACES[selected];
  const rows: { move: RedMove; name: string; what: string }[] = [
    { move: 'loud', name: 'Wejdź głośno', what: `Szansa ${percent(chanceOf(game, 'loud', selected))}. Zawsze włącza alarm.` },
    { move: 'quiet', name: 'Wejdź po cichu', what: `Szansa ${percent(chanceOf(game, 'quiet', selected))}. Alarm w ${percent(RED_RULES.quiet.alarm)} przypadków.` },
    { move: 'decoy', name: 'Zrób zmyłkę', what: 'Włącza pusty alarm. Zawsze się udaje.' },
  ];
  if (selected === 'db') rows.unshift({ move: 'steal', name: 'Wykradnij dane', what: 'Jedna część danych. Włącza alarm.' });

  return (
    <div className="match">
      <RedTopBar game={game} />
      <div className="stage">{map}</div>
      <aside className="panel">
        <div className="news" aria-live="polite">
          {news}
          {(game.turn <= 3 || news.length === 0) && (
            <p className="advice">
              <strong>{who.name}.</strong> {who.advice}
            </p>
          )}
        </div>

        <section>
          <h2>Co widzi obrońca</h2>
          {game.alarms.length === 0 ? (
            <p className="soft">Nie ma żadnego alarmu{game.found.length > 0 ? ', ale już Cię znalazł' : ''}.</p>
          ) : (
            <ol className="queue">
              {game.alarms.map((id) => (
                <li key={id}>
                  {PLACES[id].name} <span className="soft">{game.taken.includes(id) ? 'jesteś tam' : 'pusty alarm'}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="chosen">
          <h2>{name}</h2>
          <div className="actions">
            {rows.map(({ move, name: label, what }) => {
              const problem = redMoveProblem(game, move, selected);
              return (
                <button type="button" key={move} disabled={problem !== null} onClick={() => arrive(redPlay(game, move, selected))}>
                  <span className="action-name">{label}</span>
                  <span className="what">{problem ?? what}</span>
                </button>
              );
            })}
          </div>
        </section>

        <footer>
          <p className="moves">
            Twoje ruchy, zanim ruszy obrońca:
            <span className="dots" role="img" aria-label={`zostało ${game.moves} z ${RED_RULES.movesPerTurn}`}>
              {Array.from({ length: RED_RULES.movesPerTurn }, (_, i) => (
                <i key={i} className={i < game.moves ? 'is-left' : ''} />
              ))}
            </span>
          </p>
          <button type="button" className="g-next" onClick={() => arrive(redSkip(game))}>
            Pomiń resztę ruchów
          </button>
        </footer>
      </aside>
    </div>
  );
}

function RedTopBar({ game }: { game: RedGame }) {
  return (
    <header className="top">
      <p className="aim">
        Wykradnij dane <span className="soft">pilnuje: {DEFENDERS[game.defender].name}</span>
      </p>
      <div className="fact">
        <span>
          Tura {game.turn} z {RED_RULES.turns}
        </span>
        <progress value={game.turn} max={RED_RULES.turns} aria-label="Tury" />
      </div>
      <div className="fact">
        <span>Twoje dane</span>
        <span className="parts" role="img" aria-label={`${game.stolen} z ${RED_RULES.dataParts}`}>
          {Array.from({ length: RED_RULES.dataParts }, (_, i) => (
            <i key={i} className={i < game.stolen ? 'is-gone' : ''} />
          ))}
        </span>
      </div>
    </header>
  );
}
