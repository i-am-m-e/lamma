// The shared pieces of the Lamma look (Figma file "Lamma · redesign concepts"): buttons, the play
// button, the speed switch, the lesson header, answer options and audience tags.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { ArrowLeft, Check, Flag, Gauge, Sparkles, User, Users, Volume2, X } from 'lucide-preact';
import type { Speed } from '../audio/clips';
import { play, playingClip, watchPlaying } from '../audio/player';
import type { Audience } from '../content/types';
import { goBack, up } from '../back';
import { askToReport, REPORTS_ON } from '../report';
import { useApp } from './ctx';

export {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  EyeOff,
  Flame,
  House,
  Gauge,
  MessageCircle,
  RotateCcw,
  Sparkles,
  SlidersHorizontal,
  User,
  Users,
  Volume2,
  X,
} from 'lucide-preact';

interface ButtonProps {
  label: ComponentChildren;
  onClick?: () => void;
  disabled?: boolean;
  href?: string;
}

/** The one main action on a screen: full width, 56 px, teal. Grey while disabled. */
export function MainButton({ label, onClick, disabled = false, href }: ButtonProps) {
  if (href) {
    return (
      <a class="btn-main" href={href}>
        {label}
      </a>
    );
  }
  return (
    <button type="button" class="btn-main" disabled={disabled} onClick={onClick}>
      {label}
    </button>
  );
}

/** A second, quieter action under the main one. */
export function SecondButton({ label, onClick, disabled = false, href }: ButtonProps) {
  if (href) {
    return (
      <a class="btn-second" href={href}>
        {label}
      </a>
    );
  }
  return (
    <button type="button" class="btn-second" disabled={disabled} onClick={onClick}>
      {label}
    </button>
  );
}

/** True while `clip` is the clip playing. */
export function usePlaying(clip: string): boolean {
  const [on, setOn] = useState(playingClip() === clip);
  useEffect(() => {
    setOn(playingClip() === clip);
    return watchPlaying(() => setOn(playingClip() === clip));
  }, [clip]);
  return on;
}

interface PlayProps {
  clip: string;
  /** Defaults to her speed setting. */
  speed?: Speed;
  size?: 'huge' | 'big' | 'small';
  label?: string;
  /** Also on a tap, before the clip. */
  onPlay?: () => void;
}

/** A round speaker button; sound bars while its clip plays. Every tap plays at her chosen speed. */
export function PlayButton({ clip, speed, size = 'big', label = 'Play', onPlay }: PlayProps) {
  const { progress } = useApp();
  const playing = usePlaying(clip);
  return (
    <button
      type="button"
      class={`play ${size}`}
      data-about={clip}
      data-playing={playing ? '' : undefined}
      aria-label={label}
      onClick={() => {
        onPlay?.();
        void play(clip, speed ?? progress.settings.speed);
      }}
    >
      {playing ? (
        <span class="bars" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      ) : (
        <Volume2 aria-hidden="true" />
      )}
    </button>
  );
}

/** Plays a clip slowly this once; her speed setting stays. `nudge` outlines it and shakes it briefly. */
export function SlowButton({ clip, label, nudge = false, onPlay }: { clip: string; label: string; nudge?: boolean; onPlay?: () => void }) {
  return (
    <button type="button" class={nudge ? 'slow-once nudge' : 'slow-once'} aria-label={label} onClick={() => (onPlay?.(), void play(clip, 's'))}>
      <Gauge aria-hidden="true" />
      Slow
    </button>
  );
}

export const SPEED_LABEL: Record<Speed, string> = { n: 'Natural', s: 'Slow' };

/** Her speed setting, and a setter that saves it: the speed she last chose is used everywhere. */
export function useSpeed(): [Speed, (s: Speed) => void] {
  const { progress, update } = useApp();
  const set = (speed: Speed) => update((p) => ({ ...p, settings: { ...p.settings, speed } }));
  return [progress.settings.speed, set];
}

/** A one-line tip shown the first time only (remembered in progress.seen as `hint:<id>`). */
export function Hint({ id, children }: { id: string; children: ComponentChildren }) {
  const { progress, update } = useApp();
  const key = `hint:${id}`;
  const [show] = useState(() => !progress.seen[key]);
  useEffect(() => {
    if (show) update((p) => ({ ...p, seen: { ...p.seen, [key]: true } }));
  }, []);
  if (!show) return null;
  return (
    <p class="hint-line">
      <Sparkles aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/** "Leave this lesson?" Keep going is the main action. */
export function LeaveSheet({
  what,
  body = "What you've done in it so far won't be saved.",
  onStay,
  onLeave,
}: {
  what: string;
  body?: string;
  onStay: () => void;
  onLeave: () => void;
}) {
  return (
    <div class="sheet-backdrop">
      <div class="sheet" role="alertdialog" aria-labelledby="leave-title" aria-describedby="leave-body" aria-modal="true">
        <h2 id="leave-title">Leave this {what}?</h2>
        <p id="leave-body">{body}</p>
        <MainButton label="Keep going" onClick={onStay} />
        <SecondButton label="Leave" onClick={onLeave} />
      </div>
    </div>
  );
}

/** Natural / Slow. */
export function SpeedSwitch({ value, onChange }: { value: Speed; onChange: (s: Speed) => void }) {
  return (
    <div class="speed-switch" role="group" aria-label="Speed">
      {(['s', 'n'] as const).map((s) => (
        <button type="button" key={s} aria-pressed={value === s} onClick={() => onChange(s)}>
          {s === 's' && <Gauge aria-hidden="true" />}
          {SPEED_LABEL[s]}
        </button>
      ))}
    </div>
  );
}

/** The small flag at the top of a lesson, review or chat. */
export function ReportFlag({ step }: { step?: string }) {
  if (!REPORTS_ON) return null;
  return (
    <button type="button" class="icon-btn report-flag" aria-label="Report a problem" onClick={() => askToReport(step)}>
      <Flag aria-hidden="true" />
    </button>
  );
}

/** Back, at the top of every page that isn't one of the four main ones. It stays in reach on a long page. */
export function BackBar({ children }: { children?: ComponentChildren }) {
  return (
    <div class="back-bar">
      <a class="back" href={up(location.hash)} onClick={goBack}>
        <ArrowLeft aria-hidden="true" />
        Back
      </a>
      {children}
    </div>
  );
}

/** Close button, progress track and "3/8" count at the top of a lesson, review or chat. `onBack` goes to the step before. */
export function LessonHeader({ step, total, onQuit, onBack, children }: { step: number; total: number; onQuit: () => void; onBack?: () => void; children?: ComponentChildren }) {
  return (
    <header class="lesson-head">
      <button type="button" class="icon-btn" aria-label="Leave" onClick={onQuit}>
        <X aria-hidden="true" />
      </button>
      {onBack && (
        <button type="button" class="icon-btn" aria-label="Back" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
        </button>
      )}
      <div class="track" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={step}>
        <div class="track-fill" style={{ width: `${total ? (Math.min(step, total) / total) * 100 : 0}%` }} />
      </div>
      <span class="count" aria-hidden="true">
        {step}/{total}
      </span>
      {children}
      <ReportFlag step={`${Math.min(step + 1, total)} of ${total}`} />
    </header>
  );
}

interface OptionProps {
  selected?: boolean;
  /** After checking: the right answer, her wrong pick, or one of the others. */
  state?: 'right' | 'wrong' | 'dim';
  disabled?: boolean;
  onClick?: () => void;
  children: ComponentChildren;
}

/** One answer: white row with a radio circle; teal when picked, green or red once checked. */
export function AnswerOption({ selected = false, state, disabled = false, onClick, children }: OptionProps) {
  const cls = ['option', selected && 'picked', state].filter(Boolean).join(' ');
  return (
    <button type="button" class={cls} aria-pressed={selected} disabled={disabled} onClick={onClick}>
      <span class="option-body">{children}</span>
      <span class="radio" aria-hidden="true">
        {state === 'right' ? <Check /> : state === 'wrong' ? <X /> : null}
      </span>
    </button>
  );
}

export const TAG_LABEL: Record<Audience, string> = {
  f: 'To a woman',
  m: 'To a man',
  pl: 'To a group',
  self: 'About yourself',
  any: 'To anyone',
};

/** Who a phrase is said to, with the same colour and words everywhere in the app. */
export function AudienceTag({ to }: { to: Audience }) {
  const Icon = to === 'pl' ? Users : to === 'f' || to === 'm' ? User : null;
  return (
    <span class={`aud aud-${to}`}>
      {Icon && <Icon aria-hidden="true" />}
      {TAG_LABEL[to]}
    </span>
  );
}
