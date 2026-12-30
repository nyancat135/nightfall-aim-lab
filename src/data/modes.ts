import {
  Activity,
  ArrowRightLeft,
  ArrowUp,
  CircleDot,
  CircleX,
  Copy,
  Crosshair,
  Crown,
  Disc3,
  Eye,
  Flame,
  Focus,
  Footprints,
  Ghost,
  LayoutGrid,
  Layers,
  ListRestart,
  MousePointer2,
  MousePointerClick,
  MoveHorizontal,
  Orbit,
  Radar,
  Repeat,
  RotateCcw,
  Route,
  Scan,
  Search,
  Shield,
  Shuffle,
  Skull,
  Sparkles,
  Target,
  Telescope,
  Timer,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { CategoryDef, CategoryId, DifficultyId, ModeDef, ModeSettings, TimeChoice } from '../types';

export const CATEGORIES: CategoryDef[] = [
  {
    id: 'flicking',
    name: 'Flicking',
    blurb: 'Snap to targets fast and land the first shot.',
    accent: '#f5a524',
    icon: MousePointer2,
  },
  {
    id: 'tracking',
    name: 'Tracking',
    blurb: 'Keep the crosshair glued to moving targets.',
    accent: '#38bdf8',
    icon: Activity,
  },
  {
    id: 'precision',
    name: 'Precision',
    blurb: 'Tiny targets, weak points and one-shot discipline.',
    accent: '#34d399',
    icon: Target,
  },
  {
    id: 'speed',
    name: 'Speed',
    blurb: 'Faster spawns, shorter windows, quicker reactions.',
    accent: '#fb7185',
    icon: Zap,
  },
  {
    id: 'movement',
    name: 'Movement',
    blurb: 'Strafe, stop, jump and peek like in a real match.',
    accent: '#a78bfa',
    icon: Footprints,
  },
  {
    id: 'recoil',
    name: 'Recoil & Spray',
    blurb: 'Control climb, reset between bursts and transfer sprays.',
    accent: '#fb923c',
    icon: Flame,
  },
  {
    id: 'special',
    name: 'Special Ops',
    blurb: 'Boss fights and shifting multi-skill gauntlets.',
    accent: '#fbbf24',
    icon: Crown,
  },
];

export const CATEGORY_MAP: Record<CategoryId, CategoryDef> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c]),
) as Record<CategoryId, CategoryDef>;

export const MODES: ModeDef[] = [
  /* ───────────────────────── FLICKING (7) ───────────────────────── */
  {
    id: 'static-flick',
    name: 'Static Flick',
    category: 'flicking',
    family: 'static',
    icon: MousePointer2,
    tagline: 'Snap. Click. Reset.',
    description:
      'One target pops up at a time around the range. Flick to it, hit it, and get ready for the next angle. The core drill for raw flick speed and first-shot accuracy.',
    rules: [
      'One target appears at a random angle after every hit.',
      'Each hit scores 100 points, plus your streak bonus.',
      'A missed shot breaks your streak.',
    ],
    tip: 'Move fast, then stop on the target. Do not glide into it.',
    par30: 3800,
    defaultGun: 'm4a1',
  },
  {
    id: 'gridshot',
    name: 'Gridshot',
    category: 'flicking',
    family: 'gridshot',
    icon: LayoutGrid,
    tagline: 'Clear the grid at speed.',
    description:
      'A six-cell grid of orbs stays active in front of you. Blast orbs as fast as you can. Every orb you break respawns in a free cell.',
    rules: [
      'Three orbs stay active on a six-cell grid.',
      'Each destroyed orb respawns in a different free cell.',
      'Chain hits to raise your combo multiplier.',
    ],
    tip: 'Do not chase one orb. Take the closest clean shot.',
    par30: 4600,
    defaultGun: 'ak47',
  },
  {
    id: 'long-range-flick',
    name: 'Long Range Flick',
    category: 'flicking',
    family: 'long',
    icon: Telescope,
    tagline: 'Big swings. Small targets.',
    description:
      'Targets sit far down the range, so every flick needs a long, clean mouse movement. Control the stop or you will fly past them.',
    rules: [
      'Targets are far away and appear across the full width.',
      'Each hit scores 110 points, plus streak bonus.',
      'Misses break your streak.',
    ],
    tip: 'Use your arm for the first move and your fingers for the stop.',
    par30: 3200,
    defaultGun: 'm4a1',
  },
  {
    id: 'micro-flick',
    name: 'Micro Flick',
    category: 'flicking',
    family: 'micro-flick',
    icon: Focus,
    tagline: 'Tiny adjustments, close range.',
    description:
      'Small targets show up close to your crosshair. The moves are short, so every tiny over-correction shows. Build finger control and gentle stops.',
    rules: [
      'Small targets appear near the center at close range.',
      'Each hit scores 100 points.',
      'A calm, controlled stop beats a fast, sloppy one.',
    ],
    tip: 'Relax your grip. Nudge the mouse instead of slamming it.',
    par30: 3200,
    defaultGun: 'm9',
  },
  {
    id: 'wide-flicks',
    name: 'Wide Flicks',
    category: 'flicking',
    family: 'wide',
    icon: MoveHorizontal,
    tagline: 'Left. Right. Repeat.',
    description:
      'Targets alternate from the far left edge to the far right edge. Huge horizontal flicks train your arm speed and your ability to brake on target.',
    rules: [
      'The target jumps between wide left and wide right positions.',
      'Each hit scores 110 points.',
      'Misses break your streak.',
    ],
    tip: 'Aim with your arm, not your wrist. Let the stop be smooth.',
    par30: 3600,
    defaultGun: 'm4a1',
  },
  {
    id: 'angle-snap',
    name: 'Angle Snap',
    category: 'flicking',
    family: 'angle',
    icon: Scan,
    tagline: 'Diagonal snaps with sharp stops.',
    description:
      'Targets snap between diagonal corners around your crosshair. Diagonal flicks are harder than horizontal ones, so this drill sharpens your angle control.',
    rules: [
      'Eight diagonal anchor points surround the center.',
      'The next target lands on a different diagonal angle.',
      'Each hit scores 110 points.',
    ],
    tip: 'Keep your wrist neutral. Turn the flick into one clean line.',
    par30: 3600,
    defaultGun: 'ak47',
  },
  {
    id: 'target-switch',
    name: 'Target Switch',
    category: 'flicking',
    family: 'switch',
    icon: Repeat,
    tagline: 'Hit the lit target. Not the decoy.',
    description:
      'Two orbs share the range. Only the glowing active orb counts. Hit it and the roles swap. Shooting the decoy counts as a miss.',
    rules: [
      'Only the bright orb is active. The dim orb is a decoy.',
      'Hitting the active orb scores 120 points and swaps roles.',
      'Hitting the decoy counts as a miss and breaks your streak.',
    ],
    tip: 'Read the color first, then flick. Do not guess.',
    par30: 3600,
    defaultGun: 'm9',
  },

  /* ───────────────────────── TRACKING (6) ───────────────────────── */
  {
    id: 'smooth-tracking',
    name: 'Smooth Tracking',
    category: 'tracking',
    family: 'track-smooth',
    icon: Activity,
    tagline: 'Glue your crosshair to the orb.',
    description:
      'One orb drifts along a smooth curve. Keep your crosshair on it. You do not need to fire — score builds every second you stay on target.',
    rules: [
      'Keep the crosshair inside the orb. No firing needed.',
      'You earn about 100 points per second on target.',
      'On-target time counts as your accuracy in tracking drills.',
    ],
    tip: 'Predict the curve. Lead a little instead of chasing.',
    par30: 2600,
    defaultGun: 'm4a1',
    tracking: true,
  },
  {
    id: 'strafe-tracking',
    name: 'Strafe Tracking',
    category: 'tracking',
    family: 'track-strafe',
    icon: Route,
    tagline: 'Follow the bot side to side.',
    description:
      'A sparring bot strafes left and right and changes direction without warning. Mirror its movement and keep your crosshair planted on its chest core.',
    rules: [
      'Track the bot’s chest core while it strafes.',
      'Direction changes are sharp and random.',
      'Score builds while your crosshair stays on target.',
    ],
    tip: 'Match the bot’s rhythm. Stay smooth when it turns.',
    par30: 2400,
    defaultGun: 'm4a1',
    tracking: true,
  },
  {
    id: 'air-tracking',
    name: 'Air Tracking',
    category: 'tracking',
    family: 'track-air',
    icon: Wind,
    tagline: 'Track a target bouncing through the air.',
    description:
      'An orb bounces around the range under gravity. Its speed rises and falls on every arc. Keep your crosshair on it through each bounce.',
    rules: [
      'Track the bouncing orb as it falls and rebounds.',
      'Each bounce can change its speed and direction.',
      'Score builds while you stay on target.',
    ],
    tip: 'Follow the arc, not the bounce. Think one beat ahead.',
    par30: 2200,
    defaultGun: 'm4a1',
    tracking: true,
  },
  {
    id: 'mid-range-tracking',
    name: 'Mid-Range Tracking',
    category: 'tracking',
    family: 'track-mid',
    icon: Radar,
    tagline: 'Read the path. Stay locked.',
    description:
      'A smaller orb moves at mid range with layered, changing curves. It is harder to read, so your tracking has to stay smooth and steady.',
    rules: [
      'Keep the crosshair on the smaller mid-range orb.',
      'Its path blends two speeds and changes direction.',
      'Score builds while you stay on target.',
    ],
    tip: 'Keep your arm loose and make many small corrections.',
    par30: 2300,
    defaultGun: 'm4a1',
    tracking: true,
  },
  {
    id: 'orbit-tracking',
    name: 'Orbit Tracking',
    category: 'tracking',
    family: 'track-orbit',
    icon: Orbit,
    tagline: 'Follow a target circling in 3D.',
    description:
      'The orb loops around an oval path that also comes closer and moves farther away. Your crosshair has to track both angle and apparent size.',
    rules: [
      'Track the orb around its tilted 3D orbit.',
      'The orbit changes distance, so its apparent size shifts.',
      'Score builds while you stay on target.',
    ],
    tip: 'Keep the speed constant through the near and far turns.',
    par30: 2300,
    defaultGun: 'm4a1',
    tracking: true,
  },
  {
    id: 'micro-tracking',
    name: 'Micro Tracking',
    category: 'tracking',
    family: 'track-micro',
    icon: CircleDot,
    tagline: 'Tiny orb. Tight control.',
    description:
      'A very small orb weaves close to your crosshair. There is nowhere to hide small errors here. Stay gentle and keep the dot glued to it.',
    rules: [
      'Track a tiny close-range orb with tight movements.',
      'Score builds faster while you stay on target.',
      'Any shake or jitter will pull you off.',
    ],
    tip: 'Lower your grip pressure and steer with your fingertips.',
    par30: 2000,
    defaultGun: 'm4a1',
    tracking: true,
  },

  /* ───────────────────────── PRECISION (6) ───────────────────────── */
  {
    id: 'micro-shot',
    name: 'Micro Shot',
    category: 'precision',
    family: 'micro-shot',
    icon: Crosshair,
    tagline: 'Tiny targets. Every click counts.',
    description:
      'Small targets appear at mid range. They are not fast, but they are small. Slow down just enough to make every single shot land.',
    rules: [
      'One small target appears at a random mid-range spot.',
      'Each hit scores 100 points.',
      'Missed shots break your streak.',
    ],
    tip: 'Take an extra quarter second to confirm the shot.',
    par30: 3600,
    defaultGun: 'm9',
  },
  {
    id: 'headshot-dot',
    name: 'Headshot Dot',
    category: 'precision',
    family: 'headshot',
    icon: Skull,
    tagline: 'Head only. Body shots do not count.',
    description:
      'Tactical target boards stand across the range. Only the head circle counts. Hit the body and the shot is wasted.',
    rules: [
      'Only the glowing head circle counts as a hit.',
      'A body hit is a miss and breaks your streak.',
      'Head hits score 150 points.',
    ],
    tip: 'Place the crosshair at head height first, then micro-adjust.',
    par30: 4200,
    defaultGun: 'm4a1',
  },
  {
    id: 'one-tap',
    name: 'One Tap',
    category: 'precision',
    family: 'one-tap',
    icon: MousePointerClick,
    tagline: 'Semi-auto only. One shot per target.',
    description:
      'Locked to semi-auto pistols. One target, one clean first shot, then the next. Full-auto weapons are disabled here.',
    rules: [
      'Semi-auto pistols only.',
      'One target at a time — make the first shot land.',
      'Each hit scores 120 points, plus streak bonus.',
    ],
    tip: 'Let your arm settle before each click. Do not spam.',
    par30: 3600,
    defaultGun: 'm9',
    gunRule: 'semi',
  },
  {
    id: 'sentry',
    name: 'Sentry',
    category: 'precision',
    family: 'sentry',
    icon: Shield,
    tagline: 'Break the glowing weak point.',
    description:
      'Armored sentry plates drift across the range. Shots on the heavy armor bounce off. Find the bright center weak point and break it.',
    rules: [
      'Only the bright center weak point counts.',
      'Armor hits bounce off and count as misses.',
      'Each destroyed sentry scores 160 points.',
    ],
    tip: 'Aim small. The weak point is much smaller than the armor.',
    par30: 3600,
    defaultGun: 'm4a1',
  },
  {
    id: 'pixel-hunt',
    name: 'Pixel Hunt',
    category: 'precision',
    family: 'pixel',
    icon: Search,
    tagline: 'Very small, very far, very precise.',
    description:
      'Tiny far-range targets test your smallest mouse movements. Use your scope if you like — the AWP is the default here for a reason.',
    rules: [
      'Tiny targets spawn at long range, one at a time.',
      'Each hit scores 180 points.',
      'There is no timer on each target. Take the shot you know is good.',
    ],
    tip: 'Right-click to aim down sights. Breathe out, then click.',
    par30: 3600,
    defaultGun: 'awp',
  },
  {
    id: 'deadeye',
    name: 'Deadeye',
    category: 'precision',
    family: 'deadeye',
    icon: Target,
    tagline: 'Shrinking target. Bigger reward.',
    description:
      'A target ring starts wide and shrinks over a few seconds. Hit it early for a safe score, or wait and hit small for a much bigger reward.',
    rules: [
      'The target shrinks the longer it stays alive.',
      'Smaller target at the moment of the hit = more points.',
      'If the window closes, the target escapes and your streak resets.',
    ],
    tip: 'Find the balance between safe and greedy.',
    par30: 4200,
    defaultGun: 'm9',
  },

  /* ───────────────────────── SPEED (7) ───────────────────────── */
  {
    id: 'speed-shot',
    name: 'Speed Shot',
    category: 'speed',
    family: 'speed',
    icon: Zap,
    tagline: 'See it. Hit it. Next.',
    description:
      'Targets appear quickly in random spots and only stay for a short time. Fire as soon as your crosshair arrives and keep the pace up.',
    rules: [
      'A new target appears as soon as the last one breaks.',
      'If a target expires, your streak resets and a new one appears.',
      'Each hit scores 100 points.',
    ],
    tip: 'Trust your first flick. Hesitation is what kills the run.',
    par30: 4200,
    defaultGun: 'm4a1',
  },
  {
    id: 'blink',
    name: 'Blink',
    category: 'speed',
    family: 'blink',
    icon: Ghost,
    tagline: 'Targets vanish in under a second.',
    description:
      'Orbs only stay visible for a blink. You have to read the position and shoot almost immediately. Miss the window and the orb disappears.',
    rules: [
      'Each orb vanishes after less than one second.',
      'Hit it before it fades for 120 points.',
      'An expired target resets your streak.',
    ],
    tip: 'Start your flick as soon as the orb starts to form.',
    par30: 4000,
    defaultGun: 'm9',
  },
  {
    id: 'double-tap',
    name: 'Double Tap',
    category: 'speed',
    family: 'double-tap',
    icon: Copy,
    tagline: 'Two hits before it drops.',
    description:
      'Every orb needs two hits. The first hit cracks it and shrinks it. Land the second hit fast to finish it before it vanishes.',
    rules: [
      'Each orb takes two hits.',
      'First hit: 60 points. Second hit: 140 points.',
      'Expired targets break your streak.',
    ],
    tip: 'Stay on the orb for the second shot. Do not flick away.',
    par30: 5200,
    defaultGun: 'm4a1',
  },
  {
    id: 'spinner',
    name: 'Spinner',
    category: 'speed',
    family: 'spinner',
    icon: Disc3,
    tagline: 'Hit orbs as they swing around the ring.',
    description:
      'Three orbs ride a large spinning ring. Time your shots as they pass your crosshair. Broken orbs respawn on the ring after a moment.',
    rules: [
      'Three orbs orbit a ring at a steady speed.',
      'A destroyed orb respawns on the ring shortly after.',
      'Each hit scores 100 points.',
    ],
    tip: 'Aim where the orb will be, not where it is.',
    par30: 3600,
    defaultGun: 'm4a1',
  },
  {
    id: 'reaction',
    name: 'Reaction',
    category: 'speed',
    family: 'reaction',
    icon: Timer,
    tagline: 'Wait for it… then fire.',
    description:
      'Wait through a random delay. The moment the target appears, hit it. The game measures your reaction time in milliseconds and rewards fast, clean clicks.',
    rules: [
      'Hold your aim and wait for the target to appear.',
      'Faster hits score more: up to 300 points.',
      'If the target times out, your streak resets.',
    ],
    tip: 'Keep your eyes on the center of the screen. Do not blink.',
    par30: 3200,
    defaultGun: 'm9',
  },
  {
    id: 'phase-shift',
    name: 'Phase Shift',
    category: 'speed',
    family: 'phase',
    icon: Sparkles,
    tagline: 'Strike when it becomes solid.',
    description:
      'One orb drifts across the range while fading in and out of phase. Shots pass straight through it while it is a ghost. Hit it while it is solid.',
    rules: [
      'The orb fades between ghost and solid states.',
      'Shots on a ghost orb count as misses.',
      'Hitting a solid orb scores 120 points.',
    ],
    tip: 'Watch the glow. Bright means solid and hittable.',
    par30: 3600,
    defaultGun: 'm4a1',
  },
  {
    id: 'punisher',
    name: 'Punisher',
    category: 'speed',
    family: 'punisher',
    icon: CircleX,
    tagline: 'Every miss costs you points.',
    description:
      'A high-risk accuracy drill. Targets teleport to new spots if you leave them too long, and every missed shot takes 50 points off your score.',
    rules: [
      'Each hit scores 150 points.',
      'Every missed shot takes 50 points away and breaks your streak.',
      'Targets relocate if they stay alive too long.',
    ],
    tip: 'Only take the shot when you are sure. One clean hit beats two rushed ones.',
    par30: 4400,
    defaultGun: 'ak47',
  },

  /* ───────────────────────── MOVEMENT (4) ───────────────────────── */
  {
    id: 'strafe-shot',
    name: 'Strafe Shot',
    category: 'movement',
    family: 'strafe-shot',
    icon: Footprints,
    tagline: 'Keep moving. Keep hitting.',
    description:
      'Move left and right with A and D while hitting targets that appear across the range. Shots fired on the move earn a bonus.',
    rules: [
      'Hold A or D to strafe around the bay.',
      'Hits while moving score 130 points. Standing hits score 70.',
      'One target at a time, no target timer.',
    ],
    tip: 'Move constantly. Your aim gets better when you are not parked.',
    par30: 4200,
    defaultGun: 'm4a1',
  },
  {
    id: 'counter-strafe',
    name: 'Counter-Strafe',
    category: 'movement',
    family: 'counter-strafe',
    icon: ArrowRightLeft,
    tagline: 'Strafe. Stop. Then fire.',
    description:
      'Each target is cold until you strafe and then brake to a stop. Tap the opposite key to kill your momentum. When the target turns bright, fire.',
    rules: [
      'Strafe with A / D to start moving.',
      'Tap the opposite direction key to counter-strafe to a stop.',
      'Only an armed target scores. A cold hit is a miss (160 points when armed).',
    ],
    tip: 'Do not release the key and wait. Tap the other key to stop faster.',
    par30: 3200,
    defaultGun: 'ak47',
  },
  {
    id: 'jump-shot',
    name: 'Jump Shot',
    category: 'movement',
    family: 'jump-shot',
    icon: ArrowUp,
    tagline: 'Only shots in the air count.',
    description:
      'Jump with Space and land your shots while airborne. Grounded hits do not count, so time your jump before you fire.',
    rules: [
      'Press Space to jump.',
      'Only hits while airborne score 140 points.',
      'A grounded hit counts as a miss and the target stays.',
    ],
    tip: 'Jump first, then aim. Do not jump after you start the flick.',
    par30: 3400,
    defaultGun: 'm9',
  },
  {
    id: 'peek-shot',
    name: 'Peek Shot',
    category: 'movement',
    family: 'peek-shot',
    icon: Eye,
    tagline: 'Read the peek. Take the shot.',
    description:
      'A target board hides behind a steel barrier and peeks out around the corner. Fire only when it slides into view. You can also lean with Q and E.',
    rules: [
      'The board peeks from either side of the barrier.',
      'Shots blocked by the barrier are misses.',
      'Hitting the board while exposed scores 130 points.',
    ],
    tip: 'Keep your crosshair near the barrier edge so the peek is a short flick.',
    par30: 3600,
    defaultGun: 'm4a1',
  },

  /* ───────────────────────── RECOIL (4) ───────────────────────── */
  {
    id: 'spray-control',
    name: 'Spray Control',
    category: 'recoil',
    family: 'spray',
    icon: Flame,
    tagline: 'Hold the trigger. Hold the plate.',
    description:
      'A large scoring plate sits downrange. Hold the trigger and pull against the weapon’s real recoil pattern. Keep every round as close to the center as you can.',
    rules: [
      'Full-auto weapons only.',
      'Bullseye 160 · inner ring 110 · plate 60 · off plate 0.',
      'Reloads are automatic when the magazine is empty.',
    ],
    tip: 'Pull down steadily after the first few shots, then correct sideways.',
    par30: 5000,
    defaultGun: 'ak47',
    gunRule: 'auto',
  },
  {
    id: 'recoil-reset',
    name: 'Recoil Reset',
    category: 'recoil',
    family: 'recoil-reset',
    icon: RotateCcw,
    tagline: 'Three rounds. Release. Reset.',
    description:
      'A plate shows up in a new spot each round. Put a three-round burst on it, then release the trigger and let your view recover before the next plate appears.',
    rules: [
      'Full-auto weapons only. Fire three rounds per plate.',
      'Rounds on the plate score. Rounds fired during the reset window are wasted misses.',
      'Release the trigger during the reset window.',
    ],
    tip: 'Three quick rounds, then let go. Do not hold the trigger.',
    par30: 4200,
    defaultGun: 'ak47',
    gunRule: 'auto',
  },
  {
    id: 'burst-control',
    name: 'Burst Control',
    category: 'recoil',
    family: 'burst-control',
    icon: ListRestart,
    tagline: 'Two-round bursts on a moving plate.',
    description:
      'A plate slides side to side. Only the first two rounds of each trigger pull score. Hold the trigger longer and the extra rounds are wasted.',
    rules: [
      'Full-auto weapons only. Fire in two-round bursts.',
      'Rounds after the second in one trigger pull do not score and count as misses.',
      'Release and pull the trigger again for the next burst.',
    ],
    tip: 'Think “tap-tap, release”. Ride the moving plate with your whole arm.',
    par30: 5200,
    defaultGun: 'm4a1',
    gunRule: 'auto',
  },
  {
    id: 'spray-transfer',
    name: 'Spray Transfer',
    category: 'recoil',
    family: 'spray-transfer',
    icon: ArrowRightLeft,
    tagline: 'Six rounds on one plate, then switch.',
    description:
      'Two plates sit side by side. Put six rounds on the bright active plate, then immediately transfer your spray to the other plate. Keep the recoil controlled through the switch.',
    rules: [
      'Full-auto weapons only.',
      'Land six hits on the active plate to switch targets.',
      'Hits on the inactive plate count as misses.',
    ],
    tip: 'Plan the switch early. Start pulling across before you finish the sixth round.',
    par30: 5400,
    defaultGun: 'ak47',
    gunRule: 'auto',
  },

  /* ───────────────────────── SPECIAL (2) ───────────────────────── */
  {
    id: 'warden',
    name: 'The Warden',
    category: 'special',
    family: 'boss',
    icon: Crown,
    tagline: 'Boss round. Break the weak points.',
    description:
      'A huge armored core glides across the range with three weak points orbiting it. The core itself is armored. Break the orbiting weak points to bring the Warden down one health bar at a time.',
    rules: [
      'Shoot the glowing orbiting weak points. Armor hits are misses.',
      'Each Warden has a health bar. Deplete it for a 600-point bonus.',
      'Defeating a Warden spawns a faster one.',
    ],
    tip: 'Ignore the huge core. Track the small orbiting nodes and fire in bursts.',
    par30: 4200,
    defaultGun: 'm4a1',
  },
  {
    id: 'gauntlet',
    name: 'Nightfall Gauntlet',
    category: 'special',
    family: 'gauntlet',
    icon: Shuffle,
    tagline: 'Flick. Track. Precision. Every 10 seconds.',
    description:
      'The range changes the rules on you. Every ten seconds the drill rotates: a flick target, then a pure tracking orb, then a small precision target. Adapt fast.',
    rules: [
      'Phase 1 — FLICK: snap to the orb for 110 points.',
      'Phase 2 — TRACK: hold your crosshair on the drifting orb for about 110 points per second.',
      'Phase 3 — PRECISION: hit the tiny orb for 160 points. Then it repeats.',
    ],
    tip: 'Reset your grip and posture when the phase name changes.',
    par30: 3800,
    defaultGun: 'm4a1',
  },
];

export const MODE_MAP: Record<string, ModeDef> = Object.fromEntries(MODES.map((m) => [m.id, m]));

export function getMode(id: string): ModeDef {
  return MODE_MAP[id] || MODES[0];
}

export function modesByCategory(category: CategoryId): ModeDef[] {
  return MODES.filter((m) => m.category === category);
}

export function modeAccent(mode: ModeDef): string {
  return mode.accent || CATEGORY_MAP[mode.category].accent;
}

export interface DifficultyDef {
  id: DifficultyId;
  label: string;
  size: number;
  speed: number;
  rate: number;
  score: number;
  color: string;
  blurb: string;
}

export const DIFFICULTIES: DifficultyDef[] = [
  { id: 'easy', label: 'Easy', size: 1.24, speed: 0.78, rate: 0.78, score: 0.9, color: '#34d399', blurb: 'Bigger targets, slower movement, fewer spawns.' },
  { id: 'normal', label: 'Normal', size: 1.0, speed: 1.0, rate: 1.0, score: 1.0, color: '#38bdf8', blurb: 'The standard benchmark for every mode.' },
  { id: 'hard', label: 'Hard', size: 0.84, speed: 1.24, rate: 1.25, score: 1.25, color: '#f5a524', blurb: 'Smaller targets, faster movement, tighter windows.' },
  { id: 'insane', label: 'Insane', size: 0.7, speed: 1.52, rate: 1.55, score: 1.6, color: '#fb7185', blurb: 'Tiny targets and relentless pace. Maximum score multiplier.' },
];

export const DIFFICULTY_MAP: Record<DifficultyId, DifficultyDef> = Object.fromEntries(
  DIFFICULTIES.map((d) => [d.id, d]),
) as Record<DifficultyId, DifficultyDef>;

export function defaultModeSettings(mode: ModeDef): ModeSettings {
  return {
    time: (mode.recommendedTime as TimeChoice) || 30,
    customTime: 45,
    difficulty: 'normal',
    targetSize: 1,
    targetSpeed: 1,
    gunId: mode.defaultGun,
  };
}

export function resolveDuration(settings: ModeSettings): number | null {
  if (settings.time === 'endless') return null;
  if (settings.time === 'custom') return Math.max(5, Math.min(900, Math.round(settings.customTime || 45)));
  return settings.time;
}

export function durationLabel(settings: ModeSettings): string {
  const d = resolveDuration(settings);
  return d === null ? 'Endless' : `${d}s`;
}

export function getPar(mode: ModeDef, durationSec: number, difficulty: DifficultyId): number {
  const diff = DIFFICULTY_MAP[difficulty];
  return Math.round(mode.par30 * (Math.max(6, durationSec) / 30) * diff.score);
}

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D';

export function gradeFromRating(rating: number): Grade {
  if (rating >= 1.15) return 'S';
  if (rating >= 0.85) return 'A';
  if (rating >= 0.55) return 'B';
  if (rating >= 0.3) return 'C';
  return 'D';
}

export const GRADE_COLORS: Record<Grade, string> = {
  S: '#fbbf24',
  A: '#34d399',
  B: '#38bdf8',
  C: '#f5a524',
  D: '#94a3b8',
};

export interface TierDef {
  name: string;
  min: number;
  color: string;
  short: string;
}

export const TIERS: TierDef[] = [
  { name: 'Bronze', min: 0, color: '#c08457', short: 'BR' },
  { name: 'Silver', min: 0.35, color: '#cbd5e1', short: 'SV' },
  { name: 'Gold', min: 0.58, color: '#f5c451', short: 'GD' },
  { name: 'Platinum', min: 0.85, color: '#67e8f9', short: 'PL' },
  { name: 'Diamond', min: 1.15, color: '#93c5fd', short: 'DM' },
  { name: 'Nightfall', min: 1.5, color: '#fbbf24', short: 'NF' },
];

export function tierFromRating(rating: number): TierDef {
  let out = TIERS[0];
  for (const t of TIERS) if (rating >= t.min) out = t;
  return out;
}

export function nextTier(rating: number): TierDef | null {
  for (const t of TIERS) if (rating < t.min) return t;
  return null;
}
