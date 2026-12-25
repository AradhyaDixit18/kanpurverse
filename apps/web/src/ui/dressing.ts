"use client";
/** What the character page is trying on. The person standing in the menu's street wears it at once. */
import { create } from "zustand";
import type { Appearance, AnimState, Outfit } from "@kanpurverse/shared";
interface Dressing { on: { look: Appearance; outfit: Outfit } | null; anim: AnimState; /** Head and shoulders, or all of her. */ close: boolean; /** How far the player has turned her, radians. */ turn: number }
export const useDressing = create<Dressing>(() => ({ on: null, anim: "idle", close: false, turn: 0 }));
