import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * The class-materials guard (docs/designs/scheduled-classes-materials.md, "The plan and class
 * files" and "Joining details and change emails"). It reads the source, as `class-guards.test.ts`
 * does, so a pull request that writes these tables from another file fails before review.
 *
 * Every file under `apps/api/src` fails if it:
 * - inserts into, updates or deletes from `classPlanLessons` or `classFiles`, other than
 *   `services/class-plan.service.ts`, the one writer (rule "plan write"). Reads, such as the
 *   coverage counts in `class-checkout.service.ts`, and the relation keys `planLessons` and
 *   `files`, are not writes;
 * - inserts into, updates or deletes from a `classTemplate*` table, other than
 *   `services/class-templates.service.ts` (rule "template write", ADR 028);
 * - names `classJoiningDetails` at all, other than `services/class-joining.service.ts` (rule
 *   "joining table"). No relation from `classes` loads the table under another name, so the
 *   identifier is the whole rule;
 * - reads a seat's learning rows on the full client (rule "seat read"): a
 *   `query.enrollments.findFirst(` or `findMany(` call whose receiver does not end in
 *   `learnerDb` and whose argument has a `with:` that names `progress`, `attempts` or
 *   `certificate`. Only the three `SEAT_READERS` may (D17). A `with:` held in a constant is not
 *   followed; the reads that use one today name neither of those relations;
 * - names `s.artefactProgress` or `s.quizAttempts` at all (rule "seat progress"), other than
 *   the `SEAT_READERS`, `services/learning.service.ts` and `services/learning-core.ts`;
 * - inserts into `certificates`, with or without `s.`, other than the two certificate services,
 *   `services/certificates.service.ts` and `services/class-certificates.service.ts` (rule
 *   "certificate insert"). `ClassCertificatesService.tryIssue` is the only code that inserts a
 *   certificate with a class.
 *
 * `RULES` is a list: later phases add their rules to it.
 */
const SRC = fileURLToPath(new URL('../src', import.meta.url))
const PLAN_WRITER = 'services/class-plan.service.ts'
const TEMPLATE_WRITER = 'services/class-templates.service.ts'
const JOINING_OWNER = 'services/class-joining.service.ts'
/** The services that may read a seat's progress, attempts and certificate on the full client. */
const SEAT_READERS = [
  'services/class-access.service.ts',
  'services/class-learning.service.ts',
  'services/class-certificates.service.ts',
] as const
const SELF_PACED_LEARNING = ['services/learning.service.ts', 'services/learning-core.ts'] as const
/** The two services that may insert a certificate. */
const CERTIFICATE_WRITERS = [
  'services/certificates.service.ts',
  'services/class-certificates.service.ts',
] as const

type Rule = {
  name: string
  /** Files the rule allows. */
  allowed: readonly string[]
  /** Whether the code, with its comments stripped, breaks the rule. */
  breaks: (code: string) => boolean
}

const PLAN_WRITE = /\.(?:insert|update|delete)\(\s*(?:s\.)?(?:classPlanLessons|classFiles)\b/
const TEMPLATE_WRITE = /\.(?:insert|update|delete)\(\s*(?:s\.)?classTemplate[A-Za-z]+\b/
const JOINING_TABLE = /\bclassJoiningDetails\b/
// Only the call: its receiver is whatever comes before it, so `(tx ?? this.deps.db)` and
// `this.deps['db']` are receivers too.
const ENROLLMENT_READ = /\.\s*query\s*\.\s*enrollments\s*\.\s*(?:findFirst|findMany)\s*\(/g
const SEAT_RELATION = /(?:^|[{,\s])(?:progress|attempts|certificate)\s*[:,}]/
const SEAT_PROGRESS = /\bs\.(?:artefactProgress|quizAttempts)\b/
const CERTIFICATE_INSERT = /\.insert\(\s*(?:s\.)?certificates\b/

/** The text from `open` (an opening bracket) through its matching close, or to the end. */
function balanced(code: string, open: number): string {
  const pairs: Record<string, string> = { '(': ')', '{': '}', '[': ']' }
  const stack: string[] = []
  for (let i = open; i < code.length; i++) {
    const ch = code[i] as string
    if (pairs[ch]) stack.push(pairs[ch] as string)
    else if (ch === stack[stack.length - 1]) {
      stack.pop()
      if (stack.length === 0) return code.slice(open, i + 1)
    }
  }
  return code.slice(open)
}

/** Whether some `with: { ... }` in the text names a seat's learning relation. */
function withNamesSeatRows(args: string): boolean {
  const withs = args.matchAll(/\bwith\s*:\s*\{/g)
  for (const found of withs) {
    const start = (found.index ?? 0) + found[0].length - 1
    if (SEAT_RELATION.test(balanced(args, start))) return true
  }
  return false
}

/** Rule "seat read": an enrollment read on the full client that loads a seat's learning rows. */
function readsSeatRows(code: string): boolean {
  for (const found of code.matchAll(ENROLLMENT_READ)) {
    const before = code.slice(0, found.index ?? 0).replace(/\s+/g, '')
    if (before.endsWith('learnerDb')) continue
    const open = (found.index ?? 0) + found[0].length - 1
    if (withNamesSeatRows(balanced(code, open))) return true
  }
  return false
}

const RULES: Rule[] = [
  { name: 'plan write', allowed: [PLAN_WRITER], breaks: (code) => PLAN_WRITE.test(code) },
  {
    name: 'template write',
    allowed: [TEMPLATE_WRITER],
    breaks: (code) => TEMPLATE_WRITE.test(code),
  },
  { name: 'joining table', allowed: [JOINING_OWNER], breaks: (code) => JOINING_TABLE.test(code) },
  { name: 'seat read', allowed: SEAT_READERS, breaks: readsSeatRows },
  {
    name: 'seat progress',
    allowed: [...SEAT_READERS, ...SELF_PACED_LEARNING],
    breaks: (code) => SEAT_PROGRESS.test(code),
  },
  {
    name: 'certificate insert',
    allowed: CERTIFICATE_WRITERS,
    breaks: (code) => CERTIFICATE_INSERT.test(code),
  },
]

function violations(source: string, file = ''): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  return RULES.filter((rule) => !rule.allowed.includes(file) && rule.breaks(code)).map(
    (rule) => rule.name,
  )
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return entry.name.endsWith('.ts') ? [path] : []
  })
}

describe('class-materials guard', () => {
  it('finds no file that breaks a rule: no other writer of the plan, no other reader of a seat', () => {
    const files = sourceFiles(SRC)
    expect(files.length).toBeGreaterThan(40)
    const offenders = files
      .map((path) => {
        const file = relative(SRC, path)
        return { file, rules: violations(readFileSync(path, 'utf8'), file) }
      })
      .filter(({ rules }) => rules.length > 0)
    expect(offenders).toEqual([])
  })

  it('finds the writer and the owner where it expects them', () => {
    const plan = readFileSync(join(SRC, PLAN_WRITER), 'utf8')
    expect(/\.insert\(\s*s\.classPlanLessons\b/.test(plan)).toBe(true)
    expect(/\.insert\(\s*s\.classFiles\b/.test(plan)).toBe(true)
    expect(violations(plan, 'services/other.ts')).toContain('plan write')
    expect(violations(plan, PLAN_WRITER)).toEqual([])
    const templates = readFileSync(join(SRC, TEMPLATE_WRITER), 'utf8')
    expect(violations(templates, 'services/other.ts')).toEqual(['template write'])
    expect(violations(templates, TEMPLATE_WRITER)).toEqual([])
    const joining = readFileSync(join(SRC, JOINING_OWNER), 'utf8')
    expect(JOINING_TABLE.test(joining)).toBe(true)
    expect(violations(joining, 'services/other.ts')).toContain('joining table')
    expect(violations(joining, JOINING_OWNER)).toEqual([])
  })

  it('fires on each rule', () => {
    expect(violations('tx.update(s.classPlanLessons).set({ blockId: null })', 'x.ts')).toEqual([
      'plan write',
    ])
    expect(violations('db.delete(classFiles).where(w)', 'x.ts')).toEqual(['plan write'])
    expect(violations('tx.insert(s.classTemplateFiles).values(v)', 'x.ts')).toEqual([
      'template write',
    ])
    expect(violations('db.query.classJoiningDetails.findFirst()', 'x.ts')).toEqual([
      'joining table',
    ])
    expect(violations('tx.update(s.classPlanLessons).set({ blockId: null })', PLAN_WRITER)).toEqual(
      [],
    )
    expect(violations('db.delete(classFiles).where(w)', PLAN_WRITER)).toEqual([])
    expect(violations('db.query.classJoiningDetails.findFirst()', JOINING_OWNER)).toEqual([])
  })

  it('finds the seat read and the progress tables where it expects them', () => {
    const learning = readFileSync(join(SRC, 'services/class-learning.service.ts'), 'utf8')
    expect(violations(learning, 'services/other.ts')).toContain('seat read')
    expect(violations(learning, 'services/class-learning.service.ts')).toEqual([])
    const core = readFileSync(join(SRC, 'services/learning-core.ts'), 'utf8')
    expect(SEAT_PROGRESS.test(core)).toBe(true)
    expect(violations(core, 'services/other.ts')).toContain('seat progress')
    expect(violations(core, 'services/learning-core.ts')).toEqual([])
  })

  it('fires on each seat rule alone', () => {
    const read = `this.deps.db.query.enrollments.findFirst({
      where: { id },
      with: { progress: true },
    })`
    expect(violations(read, 'x.ts')).toEqual(['seat read'])
    expect(
      violations('db.query.enrollments.findMany({ with: { attempts: true } })', 'x.ts'),
    ).toEqual(['seat read'])
    expect(
      violations(
        'tx.query.enrollments.findFirst({ with: { class: true, certificate: true } })',
        'x.ts',
      ),
    ).toEqual(['seat read'])
    expect(
      violations(
        '(tx ?? this.deps.db).query.enrollments.findFirst({ with: { progress: true } })',
        'x.ts',
      ),
    ).toEqual(['seat read'])
    expect(
      violations(
        "this.deps['db'].query.enrollments.findMany({ with: { attempts: true } })",
        'x.ts',
      ),
    ).toEqual(['seat read'])
    expect(violations('db.select().from(s.artefactProgress)', 'x.ts')).toEqual(['seat progress'])
    expect(violations('db.insert(s.quizAttempts).values(v)', 'x.ts')).toEqual(['seat progress'])
    for (const file of SEAT_READERS) {
      expect(violations(read, file)).toEqual([])
      expect(violations('db.select().from(s.artefactProgress)', file)).toEqual([])
    }
    for (const file of SELF_PACED_LEARNING) {
      expect(violations('db.insert(s.quizAttempts).values(v)', file)).toEqual([])
    }
    expect(violations(read, 'services/learning.service.ts')).toEqual(['seat read'])
  })

  it('does not fire a seat rule on the learner client, on the seat reads of Parts 1 and 2, or in comments', () => {
    const fine = `
      this.deps.learnerDb.query.enrollments.findFirst({
        where: { id },
        with: { course: { with: COURSE_GRAPH }, progress: true, attempts: true, certificate: true },
      })
      db.query.enrollments.findFirst({ where: { id }, with: { user: true } })
      tx.query.enrollments.findMany({ where: { classId }, with: { class: true } })
      // db.query.enrollments.findFirst({ with: { progress: true } }) is only mentioned here
      /* s.artefactProgress and s.quizAttempts are only mentioned here */
    `
    expect(violations(fine, 'x.ts')).toEqual([])
  })

  it('finds the read forSeat makes in the class certificates service', () => {
    const file = 'services/class-certificates.service.ts'
    expect(existsSync(join(SRC, file))).toBe(true)
    const issuer = readFileSync(join(SRC, file), 'utf8')
    expect(violations(issuer, 'services/other.ts')).toContain('seat read')
    expect(violations(issuer, file)).toEqual([])
    const namesCertificate = [...issuer.matchAll(ENROLLMENT_READ)].some((found) => {
      const args = balanced(issuer, (found.index ?? 0) + found[0].length - 1)
      return [...args.matchAll(/\bwith\s*:\s*\{/g)].some((w) =>
        /(?:^|[{,\s])certificate\s*[:,}]/.test(balanced(args, (w.index ?? 0) + w[0].length - 1)),
      )
    })
    expect(namesCertificate).toBe(true)
  })

  it('finds the certificate insert where it expects it, and fires on it elsewhere', () => {
    const issuer = readFileSync(join(SRC, 'services/class-certificates.service.ts'), 'utf8')
    expect(CERTIFICATE_INSERT.test(issuer)).toBe(true)
    expect(violations(issuer, 'services/other.ts')).toContain('certificate insert')
    expect(violations('tx.insert(s.certificates).values(v)', 'x.ts')).toEqual([
      'certificate insert',
    ])
    expect(violations('db.insert( certificates ).values(v)', 'x.ts')).toEqual([
      'certificate insert',
    ])
    for (const file of CERTIFICATE_WRITERS) {
      expect(violations('tx.insert(s.certificates).values(v)', file)).toEqual([])
    }
    expect(violations('// db.insert(s.certificates) is only mentioned here', 'x.ts')).toEqual([])
    expect(violations('db.query.certificates.findFirst({ where: { token } })', 'x.ts')).toEqual([])
  })

  it('does not fire on reads or on words in comments', () => {
    const fine = `
      // tx.update(s.classPlanLessons) is only mentioned here
      tx.select().from(s.classPlanLessons)
      db.query.classFiles.findMany({ where: { classId } })
      /* db.query.classJoiningDetails is only mentioned here */
      db.query.classes.findFirst({ with: { planLessons: true, files: true } })
    `
    expect(violations('tx.select().from(s.classPlanLessons)', 'x.ts')).toEqual([])
    expect(violations(fine, 'x.ts')).toEqual([])
  })
})
