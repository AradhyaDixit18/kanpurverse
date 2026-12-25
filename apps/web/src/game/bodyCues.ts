import type { Ragdoll } from "./ragdoll";
/** Live state a person's body reads every frame. The player, the crowd and anyone in a fight each keep one and change it in place. */
export interface Act { /** Changes for every new one, so the same blow can follow itself. */ id: number; clip: string; /** Clip seconds per second. */ rate: number; /** Keeps going until it is taken away. */ hold?: boolean; /** Moves the legs too while she is standing. */ full?: boolean; /** The legs even on the move: a roll. */ whole?: boolean; /** Seconds to come in and to leave. */ blend?: number; /** Seconds into the clip to begin at. */ from?: number }
/** How somebody carries himself, small lifelong habits on top of every movement: a stoop, a swing of the shoulders, arms held off the body, the head on one side. */
export interface Habit { bow: number; strut: number; wide: number; tip: number }
export interface BodyCues {
  /** Speed over the ground (m/s); the gait follows it. */ speed: number;
  /** Going backwards, and how far the legs are turned from the way she faces. */ back?: boolean; legs?: number;
  /** Turning to the left (rad/s), gathering speed forwards (m/s²), and leaning over (rad). */ turning?: number; push?: number; lean?: number;
  /** Bent low, 0..1; ready to fight, and with which clip. */ low?: number; guard?: string;
  /** Standing still: a clip instead of the usual one (leaning on a staff). */ idle?: string;
  look?: { yaw: number; pitch: number; weight?: number }; /** Aiming up or down. */ pitch?: number;
  landed?: { id: number; speed: number }; breath?: number; time?: number;
  /** The body has gone limp: the clips stand aside until it is handed back. */ rag?: Ragdoll | null; /** Eyes closed for good. */ gone?: boolean;
  act?: Act | null; /** Time stands nearly still for a blink when a blow lands. */ freeze?: number;
  habit?: Habit;
  carry?: { along: [number, number, number]; fingers?: [number, number, number]; weight: number } | null; /** How far along a stick the hand sits (m from the butt). */ grip?: number;
  ground?: ((x: number, z: number) => number) | null; /** Set by the body: strides 0..1, for footsteps and the camera. */ phase?: number; /** Where in the stride to begin walking. */ start?: number; /** Nobody is him just now: nothing need be worked out. */ off?: boolean;
}
