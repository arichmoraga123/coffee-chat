/**
 * Skill progress from saved attempts. A skill is "mastered" only after correct, unaided work (no hint level 3,
 * no reveal) on at least two different cases or drills; "practicing" after any correct work.
 */
import type { AttemptGrading, LabCase } from "./types";
import { DRILL_CONCEPTS } from "./drills";

export type SkillProgress = { skill: string; correct: number; attempts: number; unaidedCases: number; mastered: boolean; lastAt: string | null };

export function skillProgress(cases: LabCase[], attempts: { caseId: string; grading: AttemptGrading; updatedAt: Date | string }[]): SkillProgress[] {
  const map = new Map<string, { correct: number; attempts: number; unaided: Set<string>; lastAt: string | null }>();
  const touch = (skill: string) => {
    if (!map.has(skill)) map.set(skill, { correct: 0, attempts: 0, unaided: new Set(), lastAt: null });
    return map.get(skill)!;
  };
  for (const a of attempts) {
    const at = typeof a.updatedAt === "string" ? a.updatedAt : a.updatedAt.toISOString();
    if (a.caseId.startsWith("drill:")) {
      const concept = a.caseId.slice(6);
      const skill = DRILL_CONCEPTS.find((d) => d.id === concept)?.skill;
      const chk = a.grading?.checks?.drill;
      if (!skill || !chk) continue;
      const s = touch(skill);
      s.attempts++;
      if (chk.correct) {
        s.correct++;
        if (chk.hintLevel < 3) s.unaided.add(a.caseId + at);
      }
      s.lastAt = !s.lastAt || at > s.lastAt ? at : s.lastAt;
      continue;
    }
    const c = cases.find((x) => x.id === a.caseId);
    if (!c) continue;
    for (const cp of c.checkpoints) {
      const chk = a.grading?.checks?.[cp.id];
      if (!chk) continue;
      const s = touch(cp.skill);
      s.attempts++;
      if (chk.correct && chk.fraction > 0) {
        s.correct++;
        if (chk.hintLevel < 3 && !chk.revealed) s.unaided.add(c.id);
      }
      s.lastAt = !s.lastAt || at > s.lastAt ? at : s.lastAt;
    }
  }
  return [...map.entries()]
    .map(([skill, s]) => ({ skill, correct: s.correct, attempts: s.attempts, unaidedCases: s.unaided.size, mastered: s.unaided.size >= 2, lastAt: s.lastAt }))
    .sort((a, b) => a.correct / Math.max(1, a.attempts) - b.correct / Math.max(1, b.attempts));
}

/** The weakest practiced skill (lowest hit rate), for "Retry my weakest skill". */
export function weakestSkill(p: SkillProgress[]): SkillProgress | null {
  const tried = p.filter((x) => x.attempts > 0 && !x.mastered);
  return tried[0] ?? null;
}
