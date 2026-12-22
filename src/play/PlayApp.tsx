import { useState } from 'react';
import { RULES, act, alarmText, goOn, moveProblem, newGame, type Game, type Message, type Move } from '../game/game';
import { INTRUDERS, INTRUDER_IDS, PHASES, phaseAt, type IntruderId } from '../game/intruders';
import { hint } from '../game/hints';
import { LEVELS, LEVEL_IDS, type Level } from '../game/levels';
import { PLACES, PLACE_IDS, type PlaceId } from '../game/places';
import { intruderText, lesson } from '../game/story';
import { OfficeMap, type Shown } from './OfficeMap';
import { RedApp } from './RedApp';
import { ALL_WINS, loadWins, saveWin, winKey } from './wins';
import './play.css';

/** In the first game hints stop by themselves after this many turns. */
const GUIDED_TURNS = 4;
const seedNow = () => String(Math.floor(Math.random() * 1_000_000));
const thousands = (n: number) => `${n} tys. zł`;

export function PlayApp() {
  const [side, setSide] = useState<'blue' | 'red' | null>(null);
  const change = () => setSide(null);
  if (side === 'blue') return <BlueApp onSide={change} />;
  if (side === 'red') return <RedApp onSide={change} />;
  return (
    <main className="intro">
      <h1>Po której stronie grasz?</h1>
      <p>Firma ma stronę WWW, trzy komputery, serwer plików i bazę danych. Jedna strona chce ukraść dane z bazy, druga ich pilnuje.</p>
      <ul className="foes sides">
        <li>
          <button type="button" className="side-blue" onClick={() => setSide('blue')}>
            <span className="foe-name">Blue Team: bronisz</span>
            <span className="soft">Sprawdzasz alarmy, szukasz włamywacza i go wyrzucasz. Zacznij tutaj, jeśli grasz pierwszy raz.</span>
          </button>
        </li>
        <li>
          <button type="button" className="side-red" onClick={() => setSide('red')}>
            <span className="foe-name">Red Team: atakujesz</span>
            <span className="soft">Włamujesz się, robisz zmyłki i kradniesz dane, zanim obrońca Cię wyrzuci.</span>
          </button>
        </li>
      </ul>
      <p className="soft">Wszystko jest zmyślone. To gra o decyzjach, nie nauka włamań.</p>
    </main>
  );
}

function BlueApp({ onSide }: { onSide: () => void }) {
  const [game, setGame] = useState<Game | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [level, setLevel] = useState<Level>(1);
  const start = (intruder: IntruderId, nextLevel: Level, isLesson = false) => {
    setChoosing(false);
    setLevel(nextLevel);
    setGame(newGame(seedNow(), intruder, isLesson, nextLevel));
  };
  const update = (next: Game) => {
    if (next.outcome === 'won') saveWin(winKey(next.intruder, next.level));
    setGame(next);
  };
  if (choosing) return <Choose level={level} onLevel={setLevel} onPick={(id) => start(id, level)} onSide={onSide} />;
  if (!game) return <Intro onStart={() => start('rookie', 1, true)} onChoose={() => setChoosing(true)} onSide={onSide} />;
  return <Match key={game.seed} game={game} setGame={update} onRestart={(next) => start(game.intruder, next)} onChoose={() => setChoosing(true)} />;
}

function Choose({ level, onLevel, onPick, onSide }: { onSide: () => void; level: Level; onLevel: (level: Level) => void; onPick: (id: IntruderId) => void }) {
  const [wins] = useState(() => loadWins().filter((key) => ALL_WINS.includes(key)));
  return (
    <main className="intro">
      <h1>Kto się dziś włamuje?</h1>
      <p>{wins.length === ALL_WINS.length ? 'Pokonałeś wszystkich na każdym poziomie. Nic już nie musisz udowadniać.' : `Zwycięstwa: ${wins.length} z ${ALL_WINS.length}.`}</p>
      <fieldset className="levels">
        <legend className="soft">Poziom</legend>
        {LEVEL_IDS.map((id) => (
          <label key={id}>
            <input type="radio" name="level" checked={level === id} onChange={() => onLevel(id)} />
            <span>{LEVELS[id].name}</span>
          </label>
        ))}
      </fieldset>
      <p className="level-about">{LEVELS[level].about}</p>
      <ul className="foes">
        {INTRUDER_IDS.map((id) => (
          <li key={id}>
            <button type="button" onClick={() => onPick(id)}>
              <span className="foe-name">
                {INTRUDERS[id].name}
                <span className="beaten">
                  {LEVEL_IDS.map((l) => (
                    <i
                      key={l}
                      className={wins.includes(winKey(id, l)) ? 'is-won' : ''}
                      role="img"
                      aria-label={`${LEVELS[l].name}: ${wins.includes(winKey(id, l)) ? 'pokonany' : 'jeszcze nie'}`}
                      title={LEVELS[l].name}
                    />
                  ))}
                </span>
              </span>
              <span className="soft">{INTRUDERS[id].about}</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="g-next side-switch" onClick={onSide}>
        Zmień stronę
      </button>
    </main>
  );
}

function Intro({ onStart, onChoose, onSide }: { onSide: () => void; onStart: () => void; onChoose: () => void }) {
  return (
    <main className="intro">
      <h1>Ktoś włamuje się do firmy. Zatrzymaj go.</h1>
      <p>Włamywacz idzie z internetu przez komputery pracowników do bazy danych. Gdy próbuje gdzieś wejść, dostajesz alarm.</p>
      <ol>
        <li>
          <strong>Sprawdź</strong> miejsce z alarmem. Może włamywacz tam jest, a może ktoś tylko pomylił hasło.
        </li>
        <li>
          Jest tam? <strong>Napraw</strong> to miejsce, a go wyrzucisz.
        </li>
        <li>
          Masz {RULES.movesPerTurn} ruchy, potem on robi swój. Nie zdążysz ze wszystkim? <strong>Odetnij</strong> jakieś miejsce, żeby nie poszedł dalej.
        </li>
      </ol>
      <p className="goal">Cel: przez {RULES.turns} tur nie daj ukraść danych.</p>
      <p>
        Przegrywasz, gdy włamywacz ukradnie {LEVELS[1].dataParts} części danych albo straty firmy dojdą do {thousands(LEVELS[1].lossLimit)}.
      </p>
      <button type="button" className="g-main" onClick={onStart} autoFocus>
        Zacznij grę
      </button>{' '}
      <button type="button" className="g-next" onClick={onChoose}>
        Umiem grać, wybierz przeciwnika
      </button>{' '}
      <button type="button" className="g-next" onClick={onSide}>
        Zmień stronę
      </button>
      <p className="soft">Przez pierwsze 4 tury dostajesz podpowiedzi. Jedna gra trwa kilka minut.</p>
    </main>
  );
}

interface MatchProps {
  game: Game;
  setGame: (game: Game) => void;
  onRestart: (level: Level) => void;
  onChoose: () => void;
}

function Match({ game, setGame, onRestart, onChoose }: MatchProps) {
  const [selected, setSelected] = useState<PlaceId | null>(() => firstAlarm(game));
  const [hints, setHints] = useState(game.lesson);
  const [replay, setReplay] = useState<number | null>(null);
  /** The result of the player's last move. It stays when the turn ends by itself. */
  const [last, setLast] = useState<{ turn: number; message: Message } | null>(null);

  if (game.outcome) {
    const turn = replay ?? game.turn;
    const frame = game.frames.find((f) => f.turn === turn);
    const steps = game.steps.filter((s) => s.turn === turn && s.who === 'intruder' && s.move === 'enter');
    const shown = Object.fromEntries(
      PLACE_IDS.map((id) => {
        const taken = frame?.taken.includes(id) ?? false;
        const cut = frame?.cut.includes(id) ?? false;
        return [id, { look: cut ? 'cut' : taken ? 'taken' : 'plain', taken, note: taken ? 'był tu włamywacz' : cut ? 'odcięte' : undefined } satisfies Shown];
      }),
    ) as Record<PlaceId, Shown>;
    return (
      <div className="match">
        <TopBar game={game} />
        <div className="stage">
          <OfficeMap places={shown} arrows={steps.flatMap((s) => (s.from ? [{ from: s.from, to: s.place, ok: s.ok }] : []))} />
        </div>
        <aside className="panel">
          <Ending game={game} turn={turn} onTurn={setReplay} onRestart={onRestart} onChoose={onChoose} />
        </aside>
      </div>
    );
  }

  const advice = hints ? hint(game) : null;
  const arrive = (after: Game) => {
    setGame(after);
    if (after.turn === game.turn) {
      // This place is settled, so go to the next alarm.
      const done = selected && after.places[selected].known !== 'taken' && !after.places[selected].cut;
      if (done) setSelected(after.alarms.find((a) => a.open)?.place ?? selected);
      return;
    }
    setSelected(firstAlarm(after) ?? selected);
    if (game.lesson && game.turn <= GUIDED_TURNS && after.turn > GUIDED_TURNS) setHints(false);
  };
  const doMove = (move: Move, place: PlaceId) => {
    const { game: after, result } = act(game, move, place);
    setLast(result && { turn: game.turn, message: result });
    arrive(after);
  };
  const next = () => {
    setLast(null);
    arrive(goOn(game));
  };
  const open = game.alarms.filter((a) => a.open).reverse();
  const phase = PHASES.find((p) => p.from === game.turn && p.text);

  return (
    <div className="match">
      <TopBar game={game} />
      <div className="stage">
        <OfficeMap places={visible(game)} selected={selected} hinted={advice?.move?.place ?? null} onSelect={setSelected} />
      </div>
      <aside className="panel">
        <div className="news" aria-live="polite">
          {phase && <p className="phase">{phase.text}</p>}
          {game.turn === 1 && !game.lesson && !last && (
            <p className="advice">
              <strong>{INTRUDERS[game.intruder].name}.</strong> {INTRUDERS[game.intruder].advice}
            </p>
          )}
          {last && (
            <p className={`message tone-${last.message.tone}`}>
              {last.turn < game.turn && <span className="soft">Twój ostatni ruch. </span>}
              {last.message.text}
            </p>
          )}
          {game.message && game.message.text !== last?.message.text && <p className={`message tone-${game.message.tone}`}>{game.message.text}</p>}
          {advice && (
            <p className="advice">
              <strong>Podpowiedź.</strong> {advice.text}
            </p>
          )}
          {!hints && game.lesson && game.turn > GUIDED_TURNS && game.turn <= GUIDED_TURNS + 2 && (
            <p className="advice">Znasz już wszystkie ruchy, więc teraz grasz sam. Podpowiedzi możesz włączyć na dole.</p>
          )}
        </div>

        <section>
          <h2>Alarmy</h2>
          {open.length === 0 ? (
            <p className="soft">{INTRUDERS[game.intruder].alarm === 1 ? 'Wszystkie są sprawdzone.' : 'Cisza, ale Duch mógł wejść bez alarmu. Kliknij na mapie miejsce, w którym dawno nie byłeś, i je sprawdź.'}</p>
          ) : (
            <ul className="alarms">
              {open.map((alarm) => (
                <li key={alarm.id}>
                  <button type="button" className={selected === alarm.place ? 'is-on' : ''} onClick={() => setSelected(alarm.place)}>
                    {alarmText(alarm.place)}
                    {alarm.turn < game.turn && <span className="soft"> (tura {alarm.turn})</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="chosen">
          {selected ? (
            <>
              <h2>{PLACES[selected].name}</h2>
              <Actions game={game} place={selected} suggested={advice?.move ?? null} onAct={doMove} />
            </>
          ) : (
            <p className="soft">Kliknij miejsce na mapie, żeby zobaczyć, co możesz tam zrobić.</p>
          )}
        </section>

        <footer>
          <p className="moves">
            Twoje ruchy, zanim ruszy włamywacz:
            <span className="dots" role="img" aria-label={`zostało ${game.moves} z ${RULES.movesPerTurn}`}>
              {Array.from({ length: RULES.movesPerTurn }, (_, i) => (
                <i key={i} className={i < game.moves ? 'is-left' : ''} />
              ))}
            </span>
          </p>
          <button type="button" className="g-next" onClick={next}>
            Pomiń resztę ruchów
          </button>
          <label className="hint-switch">
            <input type="checkbox" checked={hints} onChange={(e) => setHints(e.target.checked)} />
            Podpowiadaj mi
          </label>
        </footer>
      </aside>
    </div>
  );
}

const firstAlarm = (game: Game): PlaceId | null => game.alarms.filter((a) => a.open && a.turn === game.turn)[0]?.place ?? null;

/** The map during play: only what the player knows. */
export function visible(game: Game): Record<PlaceId, Shown> {
  return Object.fromEntries(
    PLACE_IDS.map((id) => {
      const { cut, known, knownTurn } = game.places[id];
      const alarm = game.alarms.some((a) => a.open && a.place === id);
      const age = game.turn - knownTurn;
      if (cut) return [id, { look: 'cut', taken: known === 'taken', note: known === 'taken' ? 'odcięte, włamywacz w środku' : 'odcięte', alarm }];
      if (known === 'taken') return [id, { look: 'taken', note: 'jest tu włamywacz', alarm }];
      if (known === 'clean' && age === 0) return [id, { look: 'clean', note: 'czysto', alarm }];
      if (known === 'clean') return [id, { look: 'plain', note: `czysto ${age} ${age === 1 ? 'turę' : age < 5 ? 'tury' : 'tur'} temu`, alarm }];
      return [id, { look: 'plain', alarm }];
    }),
  ) as Record<PlaceId, Shown>;
}

function Actions({ game, place, suggested, onAct }: { game: Game; place: PlaceId; suggested: { move: Move; place: PlaceId } | null; onAct: (move: Move, place: PlaceId) => void }) {
  const { cost, repairCost } = PLACES[place];
  const rows: { move: Move; name: string; what: string }[] = [
    { move: 'check', name: 'Sprawdź', what: 'Dowiesz się na pewno, czy jest tu włamywacz.' },
    game.places[place].cut
      ? { move: 'connect', name: 'Podłącz', what: 'Miejsce znowu działa i nie przynosi strat.' }
      : { move: 'cut', name: 'Odetnij', what: `Nikt nie przejdzie. Strata: ${thousands(cost)} co turę.` },
    { move: 'repair', name: 'Napraw', what: `Wyrzuca włamywacza.${repairCost > 0 ? ` Firma traci ${thousands(repairCost)}.` : ' Nic nie kosztuje.'}` },
  ];
  return (
    <div className="actions">
      {rows.map(({ move, name, what }) => {
        const problem = moveProblem(game, move, place);
        const isSuggested = suggested?.move === move && suggested.place === place;
        return (
          <button type="button" key={move} disabled={problem !== null} className={isSuggested ? 'is-suggested' : ''} onClick={() => onAct(move, place)}>
            <span className="action-name">{name}</span>
            <span className="what">{problem ?? what}</span>
          </button>
        );
      })}
    </div>
  );
}

function TopBar({ game }: { game: Game }) {
  return (
    <header className="top">
      <p className="aim">
        Nie daj ukraść danych <span className="soft">
          {INTRUDERS[game.intruder].name}, {LEVELS[game.level].name.toLowerCase()}
        </span>
      </p>
      <div className="fact">
        <span>
          Tura {game.turn} z {RULES.turns} <span className={game.turn >= 15 ? 'phase' : 'soft'}>{phaseAt(game.turn).name}</span>
        </span>
        <progress value={game.turn} max={RULES.turns} aria-label="Tury" />
      </div>
      <div className="fact">
        <span>Ukradzione dane</span>
        <span className="parts" role="img" aria-label={`${game.stolen} z ${LEVELS[game.level].dataParts}`}>
          {Array.from({ length: LEVELS[game.level].dataParts }, (_, i) => (
            <i key={i} className={i < game.stolen ? 'is-gone' : ''} />
          ))}
        </span>
      </div>
      <div className={`fact${game.loss >= LEVELS[game.level].lossLimit * 0.7 ? ' is-close' : ''}`}>
        <span>
          Straty {game.loss} z {thousands(LEVELS[game.level].lossLimit)}
        </span>
        <progress value={Math.min(game.loss, LEVELS[game.level].lossLimit)} max={LEVELS[game.level].lossLimit} aria-label="Straty firmy" />
      </div>
    </header>
  );
}

function Ending({ game, turn, onTurn, onRestart, onChoose }: { game: Game; turn: number; onTurn: (turn: number) => void; onRestart: (level: Level) => void; onChoose: () => void }) {
  /** After a win the next step is a harder level. */
  const harder = game.outcome === 'won' ? LEVEL_IDS.find((l) => l > game.level) : undefined;
  const title = { won: 'Obroniłeś firmę!', stolen: 'Włamywacz ukradł dane', broke: 'Firma straciła za dużo pieniędzy', none: '' }[game.outcome ?? 'none'];
  return (
    <>
      <section className={`ending ${game.outcome === 'won' ? 'is-won' : 'is-lost'}`}>
        <h1>{title}</h1>
        {lesson(game).map((text) => (
          <p key={text}>{text}</p>
        ))}
      </section>
      <section>
        <h2>Zobacz, co naprawdę robił</h2>
        <label className="replay">
          Tura {turn}
          <input type="range" min={1} max={game.turn} value={turn} onChange={(e) => onTurn(Number(e.target.value))} />
        </label>
        <p className="replay-text">{intruderText(game, turn)}</p>
      </section>
      <footer>
        {harder && (
          <button type="button" className="g-main" onClick={() => onRestart(harder)}>
            {INTRUDERS[game.intruder].name} na poziomie: {LEVELS[harder].name.toLowerCase()}
          </button>
        )}
        {!harder && (
          <button type="button" className="g-main" onClick={() => onRestart(game.level)}>
            {INTRUDERS[game.intruder].name} jeszcze raz
          </button>
        )}
        <button type="button" className="g-next" onClick={onChoose}>
          Wybierz przeciwnika i poziom
        </button>
      </footer>
    </>
  );
}
