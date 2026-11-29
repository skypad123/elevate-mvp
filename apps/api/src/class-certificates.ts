import { createDeps } from './deps'
import { loadEnv } from './env'
import { ClassCertificatesService } from './services/class-certificates.service'

/**
 * One run of the certificates task (docs/designs/scheduled-classes-materials.md, "Progress,
 * completion and the certificate"): class completions recorded, class certificates issued, and
 * unfinished ones given their PDF and email. A schedule starts it once an hour as a one-off task
 * from the API's image, whose task definition has `node dist/class-certificates.js` as its
 * command. It builds its dependencies as the server does and connects as the API's restricted
 * database user, `elevate_api`, with `DATABASE_URL`.
 *
 * Its lock, its schedule, its scheduler role and its log events are its own. It shares with the
 * release job the image, the database user, the log group, the SNS topic and address its one
 * alarm sends to, and the metric namespace. A stopped certificates task does not stop a release
 * run, and a stopped release job does not stop a certificates run.
 *
 * Exit 0 when the run returned: a run that found another holding the lock
 * (`class_certificates_run_locked`) and a run that finished (`class_certificates_run_finished`),
 * including one in which seats were counted in `failed`. Exit 1 when it threw before its finished
 * line (`class_certificates_run_failed`).
 */
const env = loadEnv()
const deps = await createDeps(env)
let code = 0
try {
  await new ClassCertificatesService(deps).run(new Date())
} catch (error) {
  deps.log.error('class certificates run failed', {
    event: 'class_certificates_run_failed',
    error: error instanceof Error ? error.message : String(error),
  })
  code = 1
} finally {
  await deps.close()
}
process.exit(code)
