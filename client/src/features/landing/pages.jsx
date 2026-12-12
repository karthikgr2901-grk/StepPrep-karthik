import { LogoMark } from '../../components';

/* Hand-drawn notebook pages. Everything is inline SVG (viewBox 500 x 640) so it stays sharp at any size.
   Handwriting uses Caveat (loaded from the page <head>) with a cursive fallback. */

const INK = '#1d4fa8';
const RED = '#c0392b';
const PENCIL = '#5b5f66';
const HI = 'rgba(255, 213, 61, 0.55)';
const HAND = "'Caveat', 'Patrick Hand', 'Bradley Hand', cursive";

function Ruled({ id }) {
  return (
    <>
      <defs>
        <pattern id={`rule-${id}`} width="500" height="32" patternUnits="userSpaceOnUse">
          <line x1="0" y1="31" x2="500" y2="31" stroke="#9db7d6" strokeWidth="1" opacity="0.55" />
        </pattern>
      </defs>
      <rect x="0" y="40" width="500" height="600" fill={`url(#rule-${id})`} />
      <line x1="62" y1="0" x2="62" y2="640" stroke="#e08a8a" strokeWidth="1.3" opacity="0.6" />
    </>
  );
}

function Svg({ id, label, children }) {
  return (
    <svg viewBox="0 0 500 640" className="nb-page__svg" role="img" aria-label={label} focusable="false">
      <Ruled id={id} />
      {children}
    </svg>
  );
}

const T = ({ x, y, size = 30, fill = INK, rotate = 0, weight = 500, children, anchor = 'start' }) => (
  <text
    x={x}
    y={y}
    fontFamily={HAND}
    fontSize={size}
    fontWeight={weight}
    fill={fill}
    textAnchor={anchor}
    transform={rotate ? `rotate(${rotate} ${x} ${y})` : undefined}
  >
    {children}
  </text>
);

const Scribble = ({ d, stroke = INK, w = 2.4 }) => (
  <path d={d} fill="none" stroke={stroke} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
);

const Cross = ({ x1, x2, y }) => (
  <Scribble d={`M${x1} ${y} Q ${(x1 + x2) / 2} ${y - 6} ${x2} ${y + 2}`} stroke={RED} w={3} />
);

export function PageInsideLeft() {
  return (
    <Svg id="p2" label="Notebook page: my exam dates, with several dates crossed out and rewritten">
      <T x={84} y={76} size={44} weight={700}>EXAM DATES</T>
      <Scribble d="M84 88 Q 200 98 330 86" />
      <rect x="84" y="112" width="190" height="30" fill={HI} />
      <T x={90} y={136}>Mon 21 Dec</T>
      <T x={240} y={136}>Maths</T>
      <T x={90} y={184}>Tue 22 Dec</T>
      <Cross x1={86} x2={206} y={176} />
      <T x={240} y={184}>Physics</T>
      <T x={90} y={218} size={26} fill={RED}>moved to 23?</T>
      <T x={90} y={268}>Wed 23 Dec</T>
      <T x={240} y={268}>Physics ???</T>
      <T x={90} y={316}>Fri 25 Dec</T>
      <Cross x1={236} x2={330} y={308} />
      <T x={240} y={316}>Chem</T>
      <T x={90} y={350} size={26} fill={RED}>or Thu 24??</T>
      <T x={90} y={400}>Sat 26 Dec</T>
      <T x={240} y={400}>Electronics</T>
      <Scribble d="M84 436 Q 140 446 190 434 T 300 438" stroke={PENCIL} w={1.6} />
      <T x={84} y={500} size={26} fill={PENCIL}>(check the college notice board again!)</T>
    </Svg>
  );
}

export function PageTimetableRight() {
  return (
    <Svg id="p3" label="Notebook page: more exam dates and a circled question, which subject first?">
      <T x={90} y={76} size={34} fill={PENCIL}>...more dates</T>
      <T x={90} y={140}>Mon 28 Dec</T>
      <T x={260} y={140}>Algorithms</T>
      <T x={90} y={188}>Tue 29 Dec</T>
      <T x={260} y={188}>Networks</T>
      <Cross x1={86} x2={216} y={180} />
      <T x={90} y={222} size={26} fill={RED}>Wed 30!</T>
      <g transform="rotate(-4 250 400)">
        <ellipse cx="250" cy="400" rx="190" ry="82" fill="none" stroke={RED} strokeWidth="3.2" />
        <ellipse cx="252" cy="402" rx="184" ry="76" fill="none" stroke={RED} strokeWidth="1.6" opacity="0.6" />
        <T x={250} y={392} size={50} fill={RED} weight={700} anchor="middle">Which subject</T>
        <T x={250} y={440} size={50} fill={RED} weight={700} anchor="middle">first??</T>
      </g>
      <circle cx="400" cy="540" r="36" fill="none" stroke={PENCIL} strokeWidth="2.4" />
      <Scribble d="M400 540 L400 516 M400 540 L418 548" stroke={PENCIL} w={2.4} />
      <T x={110} y={560} size={28} fill={PENCIL}>so little time...</T>
    </Svg>
  );
}

export function PageSyllabus() {
  return (
    <Svg id="p4" label="Notebook page: a messy syllabus list with arrows saying learn this before that">
      <T x={84} y={76} size={44} weight={700}>SYLLABUS</T>
      <Scribble d="M84 88 Q 190 96 300 86" />
      <T x={84} y={140}>• Integration</T>
      <T x={84} y={188}>• Limits</T>
      <T x={84} y={236}>• Differentiation</T>
      <T x={84} y={284}>• Series</T>
      <T x={84} y={332}>• Laplace transforms</T>
      <T x={84} y={380}>• Differential eqns</T>
      <Scribble d="M300 128 C 380 120, 410 170, 330 182" stroke={RED} w={2.6} />
      <path d="M338 176 L326 184 L340 190" fill="none" stroke={RED} strokeWidth="2.6" strokeLinecap="round" />
      <T x={330} y={118} size={24} fill={RED} rotate={-6}>learn this</T>
      <T x={340} y={218} size={24} fill={RED} rotate={-6}>BEFORE that!</T>
      <Scribble d="M300 230 C 420 250, 430 300, 330 322" stroke={RED} w={2.6} />
      <path d="M338 316 L326 324 L340 330" fill="none" stroke={RED} strokeWidth="2.6" strokeLinecap="round" />
      <Scribble d="M84 392 Q 200 402 330 390" stroke={PENCIL} w={1.6} />
      <rect x="84" y="420" width="240" height="30" fill={HI} />
      <T x={90} y={444}>Which comes first?? 😵</T>
      <T x={84} y={520} size={26} fill={PENCIL}>(no idea what depends on what)</T>
    </Svg>
  );
}

export function PageSticky() {
  return (
    <Svg id="p5" label="Notebook page: a sticky note that says forgot prerequisites again">
      <g transform="rotate(-5 250 250)">
        <rect x="110" y="96" width="290" height="280" fill="#ffe27a" />
        <rect x="110" y="96" width="290" height="22" fill="#f4c94a" opacity="0.7" />
        <rect x="190" y="70" width="130" height="34" fill="rgba(255,255,255,0.55)" stroke="rgba(0,0,0,0.12)" />
        <T x={255} y={190} size={46} weight={700} fill="#3a2f0b" anchor="middle">Forgot</T>
        <T x={255} y={240} size={46} weight={700} fill="#3a2f0b" anchor="middle">prerequisites</T>
        <T x={255} y={296} size={52} weight={700} fill={RED} anchor="middle">AGAIN!</T>
        <Scribble d="M160 312 Q 255 330 350 310" stroke={RED} w={3} />
      </g>
      <circle cx="380" cy="480" r="46" fill="none" stroke="#a37042" strokeWidth="5" opacity="0.4" />
      <circle cx="380" cy="480" r="40" fill="none" stroke="#a37042" strokeWidth="2" opacity="0.3" />
      <T x={110} y={500} size={28} fill={PENCIL}>wasted a whole week</T>
      <T x={110} y={540} size={28} fill={PENCIL}>on the wrong chapter 😩</T>
    </Svg>
  );
}

export function PageRevisionPlan() {
  return (
    <Svg id="p6" label="Notebook page: a crumpled revision plan with a worried face doodle">
      <T x={84} y={76} size={42} weight={700}>REVISION PLAN</T>
      <Scribble d="M84 88 Q 200 100 340 88" />
      <T x={84} y={140}>Day 1: everything</T>
      <T x={84} y={188}>Day 2: everything again</T>
      <Cross x1={80} x2={330} y={180} />
      <T x={84} y={236}>Day 3: ???</T>
      <T x={84} y={284}>Day 4: panic</T>
      <circle cx="350" cy="450" r="64" fill="#fff6" stroke={INK} strokeWidth="3" />
      <circle cx="330" cy="436" r="5" fill={INK} />
      <circle cx="372" cy="436" r="5" fill={INK} />
      <Scribble d="M326 478 Q 350 458 376 478" w={3} />
      <Scribble d="M318 420 L340 428 M384 420 L362 428" w={2.6} />
      <path d="M392 404 q 8 10 0 18 q -8 -8 0 -18z" fill="#8ec9ee" stroke={INK} strokeWidth="1.6" />
      {/* crumple creases */}
      <g stroke="rgba(0,0,0,0.12)" strokeWidth="2" fill="none">
        <path d="M40 120 L220 200 L120 330 L330 420" />
        <path d="M460 60 L300 180 L420 300" />
        <path d="M60 520 L230 470 L200 600" />
      </g>
      <polygon points="40,120 220,200 120,330" fill="rgba(0,0,0,0.04)" />
      <polygon points="460,60 300,180 420,300" fill="rgba(255,255,255,0.18)" />
    </Svg>
  );
}

export function PageNoTime() {
  return (
    <Svg id="p7" label="Notebook page: no time for revision, with a calendar almost fully crossed out">
      <T x={250} y={120} size={64} weight={700} fill={RED} anchor="middle" rotate={-3}>No time</T>
      <T x={250} y={186} size={64} weight={700} fill={RED} anchor="middle" rotate={-3}>for revision!!</T>
      <Scribble d="M70 206 Q 250 224 430 200" stroke={RED} w={3.4} />
      <g transform="translate(86 250)">
        {Array.from({ length: 14 }).map((_, i) => {
          const x = (i % 7) * 46;
          const y = Math.floor(i / 7) * 46;
          const done = i < 12;
          return (
            <g key={i}>
              <rect x={x} y={y} width="42" height="42" fill="#fff8" stroke={PENCIL} strokeWidth="1.5" />
              <T x={x + 6} y={y + 26} size={22} fill={PENCIL}>{20 + i}</T>
              {done && <Scribble d={`M${x + 4} ${y + 4} L${x + 38} ${y + 38} M${x + 38} ${y + 4} L${x + 4} ${y + 38}`} stroke={INK} w={2} />}
            </g>
          );
        })}
      </g>
      <T x={90} y={440} size={34} fill={INK}>exam in 2 days. help.</T>
      <circle cx="390" cy="530" r="34" fill="none" stroke={PENCIL} strokeWidth="2.4" />
      <Scribble d="M390 530 L390 508 M390 530 L408 538" stroke={PENCIL} w={2.4} />
      <T x={90} y={540} size={28} fill={PENCIL}>tick tock...</T>
    </Svg>
  );
}

export function PageBetterWay() {
  return (
    <Svg id="p8" label="Notebook page: there has to be a better way">
      <T x={250} y={250} size={60} weight={700} anchor="middle">There has</T>
      <T x={250} y={320} size={60} weight={700} anchor="middle">to be a</T>
      <T x={250} y={390} size={60} weight={700} anchor="middle" fill={RED}>better way…</T>
      <Scribble d="M110 410 Q 250 428 396 404" stroke={RED} w={3.2} />
      <g transform="translate(250 500)">
        <path d="M0 0 l-14 -20 l8 0 l-8 -16 l30 22 l-9 0 z" fill="#f4c94a" stroke="#c9892b" strokeWidth="2" transform="scale(1.4)" />
      </g>
    </Svg>
  );
}

export function CoverFront() {
  return (
    <div className="nb-cover">
      <div className="nb-cover__stitch" />
      <div className="nb-cover__label">
        <span className="nb-cover__title">My Exam Prep Diary</span>
        <span className="nb-cover__sub">semester plans, mostly panic</span>
      </div>
      <div className="nb-cover__sticker" aria-hidden="true">
        <LogoMark size={40} />
        <span>StepPrep</span>
      </div>
    </div>
  );
}

export function Blank() {
  return <div className="nb-blank" aria-hidden="true" />;
}

/** Page content in reading order. Index 0 is the cover. */
export const PAGE_CONTENT = [
  CoverFront,
  PageInsideLeft,
  PageTimetableRight,
  PageSyllabus,
  PageSticky,
  PageRevisionPlan,
  PageNoTime,
  PageBetterWay,
];
