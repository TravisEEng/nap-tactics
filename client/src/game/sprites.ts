import type { Unit } from "../engine";

// Presentation only: which image to draw for a unit.
export function spriteFor(u: Pick<Unit, "team" | "type">): string {
  if (u.team === "B" && u.type === "infantry") return "/sprites/units/infantry_red_idle.png";
  return "/sprites/units/infantry_idle.png";
}
