import { DIRECTION_NAMES, EXAM_SUBJECT_SHORT, OTHER_OPTION_NAMES, PROFILE_NAMES, SCHOOL_LEVEL_NAMES } from '../data/secondary';
import { isExamSubject } from '../engine/exam';
import { isHavoVwoProfile, isVmbo } from '../engine/route';
import type { HavoVwoProfile, Lang, RathoSubject, SchoolLevel, SchoolProfile, VmboDirection } from '../engine/types';
import type { School, Way } from '../engine/way';
import { HTML_LANG, t, tp } from '../i18n';

/* The words of the two school pages: names, lists, and what a way still asks. */

/** "a, b or c" in the page language. */
export function orList(items: readonly string[], l: Lang): string {
  return new Intl.ListFormat(HTML_LANG[l], { type: 'disjunction' }).format(items);
}

/** "a, b and c" in the page language. */
export function andList(items: readonly string[], l: Lang): string {
  return new Intl.ListFormat(HTML_LANG[l], { type: 'conjunction' }).format(items);
}

export function profileShort(p: HavoVwoProfile, l: Lang): string {
  return PROFILE_NAMES[p].short[l];
}

export function profileList(profiles: readonly HavoVwoProfile[], l: Lang): string {
  return orList(
    profiles.map((p) => profileShort(p, l)),
    l,
  );
}

/** A profile or a vmbo direction in a sentence: "N&T", "Green" without what stands between brackets on its button. */
export function profileName(p: SchoolProfile, l: Lang): string {
  return isHavoVwoProfile(p) ? profileShort(p, l) : (DIRECTION_NAMES[p as VmboDirection][l].split(' (')[0] ?? '');
}

/** A subject in a list: an exam subject by its short name, nlt, o&o and PgP-T by their abbreviation. */
export function subjectName(s: RathoSubject, l: Lang): string {
  return isExamSubject(s) ? EXAM_SUBJECT_SHORT[s][l] : OTHER_OPTION_NAMES[s].short;
}

/**
 * Groups of subjects, of which each needs one: "physics", "maths A or maths B", and with
 * two or more groups "(maths A or maths B) and physics". With `others` false, only the
 * exam subjects (the boxes on the page) are named.
 */
export function groupsText(groups: readonly (readonly RathoSubject[])[], l: Lang, others: boolean): string {
  const named = groups.map((g) => g.filter((s) => others || isExamSubject(s)).map((s) => subjectName(s, l)));
  if (named.length === 1) return orList(named[0] ?? [], l);
  return andList(
    named.map((g) => (g.length > 1 ? `(${orList(g, l)})` : orList(g, l))),
    l,
  );
}

/** "mbo 4 or havo 4": either school is enough. */
export function schoolName(schools: readonly School[], l: Lang): string {
  return orList(
    schools.map((s) => t(l, `school.at.${s}`)),
    l,
  );
}

/** "first mbo 2, then mbo 4". */
export function schoolsText(schools: Way['schools'], l: Lang): string {
  return schools.map((s, i) => t(l, i === 0 ? 'school.first' : 'school.then', { school: schoolName(s, l) })).join(', ');
}

/** What a way still asks, in short phrases; none when the choices fit. */
export function missing(way: Way, l: Lang): string[] {
  const out: string[] = [];
  const { profile: step, subjects, schools } = way;
  if (step.kind === 'choose' || step.kind === 'other') {
    out.push(t(l, `school.miss.${step.kind}`, { list: profileList(step.profiles, l) }));
    if (step.subject) out.push(t(l, 'school.miss.plus'));
  }
  if (subjects.length > 0) {
    const add = t(l, subjects.length === 1 ? 'school.miss.subject' : 'school.miss.subjects', { subjects: groupsText(subjects, l, false) });
    const without = step.kind === 'fits' ? step.without : [];
    out.push(without.length > 0 ? `${add} ${t(l, 'school.miss.without', { list: profileList(without, l) })}` : add);
  }
  if (schools.length > 0) out.push(schoolsText(schools, l));
  return out;
}

/** "vwo · N&G · 2 extra subjects": the choices as they are now. */
export function choicesText(level: SchoolLevel, profile: SchoolProfile | null, subjects: number, l: Lang): string {
  const vmbo = isVmbo(level);
  const parts = [SCHOOL_LEVEL_NAMES[level][l], profile ? profileName(profile, l) : t(l, vmbo ? 'school.noDirection' : 'school.noProfile')];
  if (subjects > 0 && !vmbo) parts.push(tp(l, 'school.extras', subjects));
  return parts.join(' · ');
}
