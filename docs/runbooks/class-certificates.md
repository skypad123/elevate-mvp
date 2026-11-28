# The certificates task and its alarm

The certificates task issues the class certificates that no request issued
([ADR 014](../adr/014-class-materials-and-certificates.md)). This page is for the person its alarm
emails, and for Support when a learner asks about a certificate. The pieces, the settings and the
commands are in [`infra/README.md`](../../infra/README.md), "The certificates task".

## What the task does

A run records completion and issues certificates for the seats of classes whose last block ended
in the last 8 days and for the seats that themselves got a manual mark in the last 8 days, and
finishes any class certificate left without a PDF or an email. It looks at 200 seats a run at
most. It is started every hour. It has its own lock and its own schedule, so when it stops,
refunds and payouts carry on.

## What learners see while it is stopped

A certificate that is due is still issued when the learner opens the class page or the
certificate. A learner who finished and does not come back gets no certificate and no email until
the task runs again. A run picks up the seats whose class ended, or whose manual mark was made, in
the 8 days before it; an older case waits for the learner's next visit. A manual mark settles 7
days after it is made, so a seat that waits on a mark is inside those 8 days for one day after the
mark settles.

## Starting a run by hand

Start the revision the schedule points at, as a one-off task. This also works while the schedule
is off, and the alarm's metric counts the run.

```bash
TASK_DEFINITION=$(aws scheduler get-schedule --name "$CLASS_CERTIFICATES_SCHEDULE_NAME" \
  --query Target.EcsParameters.TaskDefinitionArn --output text)

aws ecs run-task \
  --cluster "$ECS_CLUSTER" \
  --task-definition "$TASK_DEFINITION" \
  --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[$ECS_SUBNETS],securityGroups=[$ECS_SECURITY_GROUP],assignPublicIp=ENABLED}"
```

The values come from `terraform output github_environment_variables` in `envs/<environment>`. The
run ends with a `class_certificates_run_finished` line in the API's log group (`infra/README.md`,
"Reading a certificates run"). A run started while another holds the lock logs
`class_certificates_run_locked` and does nothing.

## Turning the schedule on

1. The release that carries the task has been deployed, so the schedule points at the built image
   (`infra/README.md`, "The first deploy with the certificates task").
2. Start one run by hand (above) and confirm a `class_certificates_run_finished` line.
3. Soon after, set `class_certificates_schedule_enabled = true` and `terraform apply`. The apply
   creates the alarm.
4. One email from the alarm before the first hourly run has finished is possible. If it arrives,
   confirm that a finished line follows within the hour, and do nothing else.

## When the alarm emails you

The alarm is `elevate-<environment>-class-certificates-not-finished`. It means no run finished in
2 hours. It exists only while the schedule is on. It emails once and sends nothing when it clears.

1. Read the schedule's state and revision:
   `aws scheduler get-schedule --name "$CLASS_CERTIFICATES_SCHEDULE_NAME"`. A disabled schedule, or
   a revision that does not exist, is the cause.
2. Tail the API's log group for `class_certificates_run_failed` and
   `class_certificates_run_finished`. Read the error on a failed line and fix it.
3. Neither line in 2 hours: look for a task that is still running and holds the lock, with
   `aws ecs list-tasks --cluster "$ECS_CLUSTER" --family "$ECS_CLASS_CERTIFICATES_TASK_FAMILY"`,
   and stop it with `aws ecs stop-task`. A `class_certificates_run_locked` line each hour is the
   sign of one.
4. No task and no line: the schedule could not start the task (a missing permission, no Fargate
   capacity). Start a run by hand ("Starting a run by hand") and read why it does not start.
5. Confirm a `class_certificates_run_finished` line. The alarm clears at its next evaluation.

## Failures inside a run

A run counts in `failed`, on its finished line, each seat whose attempt (`tryIssue`) threw or
whose PDF or email step failed in that run. No alarm fires for them. One seat can count in both
`certificatesIssued` and `failed`: its certificate was written, and its PDF or its email was not.
Each such seat also has one line at warn level, with the seat's enrollment id and the error and
with no `event` field:

- `class certificate PDF not stored`: the PDF could not be made or stored; the email waits for it.
- `class certificate email not sent`: the email could not be sent, and any claim on it was released.
- `class certificate not issued in a run`: the attempt for that seat threw an error, which the
  line carries.

The PDF and the email are also made and sent in a learner's request, which writes the same two
lines when a step fails. Three more lines name a seat by its enrollment id, with the error:

- `class certificate email claim not released`, at error level, in a run or a request: after an
  email that could not be sent, the claim on it could not be released either. The row then reads
  as emailed although no email went, and no run or read sends it again until an operator sets
  `certificates.emailed_at` back to null on that row.
- `class certificate not reprinted`, at warn level, from a read of the certificate: the PDF could
  not be made again under the learner's changed name; the certificate was answered as it stood.
- `class certificate hook failed`, at warn level, from a read of the class page or a progress
  write: the attempt to issue or finish the certificate in that request threw; the request itself
  was answered. No run counts it.

`capped: true` means the run left out at least one candidate seat, over its cap of 200 seats. A
seat that failed or was left out is looked at again by the next run: a certificate without a PDF
or an email at every run, another seat while it is inside the 8 days. It is also tried again at the
learner's next visit.

## A learner says a certificate is missing

The learner's class page says what the certificate still needs. All five must hold:

1. The seat is active. A refunded seat earns nothing.
2. The class is not cancelled.
3. The class has ended: the end time of its last block has passed.
4. The learner is counted as attended in every session of the class as it stands: by their own
   check-in that stands, or by a manual mark that has settled, 7 days after it was made. A
   check-in that was overturned does not count. A mark the learner disputed and lost never
   counts.
5. Every lesson in the class's plan is complete.

A session that was not held and is still in the schedule counts against every learner. Teach shows
a warning for it on the class page. The profile's owner or a manager removes the block and gives a
reason; the certificate is then issued at the learner's next visit or the task's next run.

If all five hold and there is no certificate, look for errors from the certificates task or the
class page in the API's log ("Failures inside a run" names the lines).

A certificate that is issued but has no PDF or no email is finished by the next run, or by the
learner's next read of the class page or of the certificate. No screen withdraws a class
certificate; an operator can set `certificates.revoked_at`, which the verify page honours.

## Turning the task off

Set `class_certificates_schedule_enabled = false` and `terraform apply`. That also deletes the
alarm. Certificates are then issued only at a learner's visit to the class page.
