# LTM model

Our own model for three jobs: writing report narratives, reasoning over engine results, and checking draft reports. It is an open-weight model tuned on Amazon Bedrock. Nothing here is used by the app yet, and nothing here changes the app.

**Status: ready to train, not trained.** The data, reward function and test harness are built and tested. No model has been called or tuned.

## How it learns

Bedrock's reinforcement fine-tuning needs prompts and a scoring function, not example answers. Both come from our engines:

1. `src/cases.ts` makes up assessments and scores them with the real Cost IQ and Sovereign IQ engines.
2. `src/tasks.ts` turns each one into three prompts, with the right answer computed from the engine result.
3. `src/reward.ts` scores each reply from 0 to 1 in plain code. It reuses the live grounding check, and also catches a real number given to the wrong Cost IQ dimension.

There is no client data and no model-written example answer in the training set. The prompts, templates and scoring code were written with Claude Code, so have the use of this material for training covered in the licence review.

| Job | The model must | A reply counts as usable when |
|---|---|---|
| `narrative` | Write the summary, priorities and next steps | It is grounded and has the right structure |
| `reasoning` | Answer a question, or say the result does not hold the answer | The answer is exactly right |
| `validation` | Find each wrong statement in a draft report and say what kind of error it is | Every error is found, with no false alarm |

The test set never shares an assessment with training. It includes the approved Cost IQ (CQ8) and Sovereign IQ (S9) eval cases, and uses wordings and trick instructions that training does not show.

## Train it

Tuning runs in **us-west-2 (Oregon)**, the only Region where Bedrock tunes these models: `openai.gpt-oss-20b` and `qwen.qwen3-32b`. You need an AWS account, a Bedrock API key and permission to create a Lambda function and its role. [AWS prerequisites](https://docs.aws.amazon.com/bedrock/latest/userguide/rft-open-weight-access-security.html).

**1. Build the files.** `pilot` has 210 training examples, `full` has 3,000.

```bash
npx tsx packages/ltm-model/bin/build.ts pilot
```

**2. Set the endpoint and key** in your terminal. Do not commit the key.

```bash
export OPENAI_BASE_URL=https://bedrock-mantle.us-west-2.api.aws/v1 OPENAI_API_KEY=<Bedrock API key>
```

**3. Score the untuned models.** This is the baseline to beat. Keep the better one.

```bash
npx tsx packages/ltm-model/bin/evaluate.ts openai.gpt-oss-20b
```

```bash
npx tsx packages/ltm-model/bin/evaluate.ts qwen.qwen3-32b
```

**4. Deploy the reward function.** The role needs only `AWSLambdaBasicExecutionRole`. The identity that starts the job needs `lambda:InvokeFunction` on this function.

```bash
(cd packages/ltm-model/dist/reward && zip -q ../reward.zip index.cjs)
```

```bash
aws lambda create-function --region us-west-2 --function-name ltm-model-reward --runtime nodejs22.x --handler index.handler --timeout 300 --memory-size 1024 --role <role ARN> --zip-file fileb://packages/ltm-model/dist/reward.zip
```

**5. Start the job.** Without `--confirm` it only prints the plan.

```bash
npx tsx packages/ltm-model/bin/train.ts start --model openai.gpt-oss-20b --reward <Lambda ARN> --confirm
```

**6. Follow it, then score the tuned model** with the ID that `status` shows.

```bash
npx tsx packages/ltm-model/bin/train.ts status <job ID>
```

```bash
npx tsx packages/ltm-model/bin/evaluate.ts <tuned model ID>
```

Run the pilot first. Move to `full` only if the pilot beats the baseline. If a baseline already scores above 0.95 on a job, AWS advises that tuning may not be needed for it. To choose between checkpoints use `--split validation`, so the test set stays a fair final check.

## Ready means

Proposed gate, for the product owner to approve: on the test set the tuned model beats its baseline on all three jobs, at least 95% of replies are usable on each, and a consultant has read a sample of the narratives. The score cannot judge tone or whether advice is sensible.

## Open decisions

- **Where it runs.** The tuned model is served from the US. Decision D29 keeps inference in India, so use it only on this synthetic data until that is settled. The alternative is to tune and host the open weights ourselves in Mumbai; the data and reward code here can be reused for that.
- **Coverage.** Only Cost IQ and Sovereign IQ have an approved redacted brief, so the model learns only those two. Other accelerators need a brief first.
- **Practice reports are simple.** Validation drafts are lists of single statements, not full reports. Real reports corrected by consultants should be added when permission allows.
