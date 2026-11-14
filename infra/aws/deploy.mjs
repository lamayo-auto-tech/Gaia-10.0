import { spawn } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Output from AWS may contain secret material. Buffer it; expose only deliberate summaries.
export async function command(program, args, input) {
  return new Promise((done, reject) => {
    const env = { ...process.env, AWS_PAGER: "", AWS_CLI_AUTO_PROMPT: "off" };
    if (program === "docker")
      for (const name of [
        "DOCKER_HOST",
        "DOCKER_CONTEXT",
        "DOCKER_TLS",
        "DOCKER_TLS_VERIFY",
        "DOCKER_CERT_PATH",
      ])
        delete env[name];
    const child = spawn(program, args, {
      env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let output = "",
      size = 0;
    child.stdout.on("data", bytes => {
      size += bytes.length;
      if (size <= 16 * 1024 * 1024) output += bytes;
      else child.kill();
    });
    child.stderr.on("data", () => {});
    child.on("error", () =>
      reject(
        new Error(
          program === "aws" ? "AWS_CLI_UNAVAILABLE" : "LOCAL_COMMAND_FAILED"
        )
      )
    );
    child.on("close", code =>
      code === 0 && size <= 16 * 1024 * 1024
        ? done(output.trim())
        : reject(
            new Error(
              program === "aws" ? "AWS_COMMAND_FAILED" : "LOCAL_COMMAND_FAILED"
            )
          )
    );
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}
export function validateOptions({ region, stack, billing }) {
  if (
    !/^(us|eu|ap|sa|ca|me|af|il|mx)-[a-z]+-\d$/.test(region ?? "") ||
    !/^[a-z][a-z0-9-]{2,40}$/.test(stack ?? "")
  )
    throw new Error("DEPLOY_OPTIONS_INVALID");
  if (billing) {
    if (!["disabled", "test", "live"].includes(billing.mode))
      throw new Error("DEPLOY_BILLING_OPTIONS_INVALID");
    if (billing.mode === "live" && billing.liveApproved !== true)
      throw new Error("DEPLOY_BILLING_LIVE_NOT_APPROVED");
    if (
      billing.mode !== "disabled" &&
      (!/^arn:aws:secretsmanager:[a-z0-9-]+:[0-9]{12}:secret:[A-Za-z0-9/_+=.@-]+-[A-Za-z0-9]{6}$/.test(
        billing.secretArn ?? ""
      ) ||
        !/^price_[A-Za-z0-9]{6,200}$/.test(billing.priceId ?? "") ||
        !/^bpc_[A-Za-z0-9]{6,200}$/.test(billing.portalConfigurationId ?? ""))
    )
      throw new Error("DEPLOY_BILLING_OPTIONS_INVALID");
  }
}

/** User-authorized AWS deployment. Never creates resources before verifying a real identity. */
export async function deploy(
  options,
  run = command,
  report = value => console.log(value)
) {
  validateOptions(options);
  const { region, stack } = options;
  const aws = async args => {
    const raw = await run("aws", [
      ...args,
      "--region",
      region,
      "--output",
      "json",
      "--no-cli-pager",
    ]);
    if (["deploy", "wait"].includes(args[1])) return {};
    return raw ? JSON.parse(raw) : {};
  };
  const outputs = async name => {
    const result = await aws([
      "cloudformation",
      "describe-stacks",
      "--stack-name",
      name,
    ]);
    return Object.fromEntries(
      result.Stacks[0].Outputs.map(x => [x.OutputKey, x.OutputValue])
    );
  };
  const identity = await aws(["sts", "get-caller-identity"]);
  if (!/^\d{12}$/.test(identity.Account ?? "") || !identity.Arn)
    throw new Error("AWS_IDENTITY_UNAVAILABLE");
  if (
    options.billing?.mode !== "disabled" &&
    options.billing?.secretArn &&
    !options.billing.secretArn.startsWith(
      `arn:aws:secretsmanager:${region}:${identity.Account}:secret:`
    )
  )
    throw new Error("DEPLOY_BILLING_SECRET_BOUNDARY_INVALID");
  const dirty = await run("git", [
    "status",
    "--porcelain",
    "--untracked-files=normal",
  ]);
  if (dirty) throw new Error("DEPLOY_CLEAN_CHECKPOINT_REQUIRED");
  const source = await run("git", ["rev-parse", "HEAD"]);
  if (!/^[a-f0-9]{40}$/.test(source)) throw new Error("DEPLOY_SOURCE_INVALID");
  if (options.billing?.mode !== "disabled" && options.billing?.secretArn) {
    const secret = await aws([
      "secretsmanager",
      "describe-secret",
      "--secret-id",
      options.billing.secretArn,
    ]);
    if (secret.ARN !== options.billing.secretArn || secret.DeletedDate)
      throw new Error("DEPLOY_BILLING_SECRET_INVALID");
    if (secret.KmsKeyId && secret.KmsKeyId !== "alias/aws/secretsmanager")
      throw new Error("DEPLOY_BILLING_CUSTOM_KMS_POLICY_REQUIRED");
  }
  report("Identidade AWS verificada; preparando repositório de imagem.");
  await aws([
    "cloudformation",
    "deploy",
    "--stack-name",
    stack + "-registry",
    "--template-file",
    "infra/aws/registry.json",
    "--no-fail-on-empty-changeset",
  ]);
  const registry = await outputs(stack + "-registry"),
    repo = registry.RepositoryUri,
    repositoryArn = registry.RepositoryArn;
  if (
    !new RegExp(
      "^" +
        identity.Account +
        "\\.dkr\\.ecr\\." +
        region +
        "\\.amazonaws\\.com/[a-z0-9/_-]+$"
    ).test(repo ?? "")
  )
    throw new Error("DEPLOY_REGISTRY_INVALID");
  const repository = repo.split("/").slice(1).join("/");
  const images = await aws([
    "ecr",
    "list-images",
    "--repository-name",
    repository,
    "--filter",
    "tagStatus=TAGGED",
  ]);
  if (!images.imageIds.some(x => x.imageTag === source)) {
    const docker = ["--host=unix:///var/run/docker.sock"];
    const build = [
      ...docker,
      "build",
      "--platform",
      "linux/amd64",
      "--target",
      "web",
      "-f",
      "infra/Dockerfile",
      "--label",
      "org.opencontainers.image.revision=" + source,
      "-t",
      repo + ":" + source,
    ];
    if (
      process.env.NODE_EXTRA_CA_CERTS &&
      (await stat(process.env.NODE_EXTRA_CA_CERTS).catch(() => undefined))
    )
      build.push(
        "--secret",
        "id=proxy_ca,src=" + process.env.NODE_EXTRA_CA_CERTS
      );
    build.push(".");
    report("Compilando imagem do produto e enviando ao ECR.");
    await run("docker", build);
    const password = await run("aws", [
      "ecr",
      "get-login-password",
      "--region",
      region,
      "--no-cli-pager",
    ]);
    await run(
      "docker",
      [
        ...docker,
        "login",
        "--username",
        "AWS",
        "--password-stdin",
        repo.split("/")[0],
      ],
      password + "\n"
    );
    await run("docker", [...docker, "push", repo + ":" + source]);
  }
  const image = await aws([
    "ecr",
    "describe-images",
    "--repository-name",
    repository,
    "--image-ids",
    "imageTag=" + source,
  ]);
  const digest = image.imageDetails?.[0]?.imageDigest;
  if (!/^sha256:[a-f0-9]{64}$/.test(digest ?? ""))
    throw new Error("DEPLOY_IMAGE_DIGEST_INVALID");
  const prefix = await aws([
    "ec2",
    "describe-managed-prefix-lists",
    "--filters",
    "Name=prefix-list-name,Values=com.amazonaws.global.cloudfront.origin-facing",
  ]);
  const prefixId = prefix.PrefixLists?.[0]?.PrefixListId;
  if (!/^pl-[a-f0-9]+$/.test(prefixId ?? ""))
    throw new Error("DEPLOY_CLOUDFRONT_PREFIX_UNAVAILABLE");
  const versions = await aws([
    "rds",
    "describe-db-engine-versions",
    "--engine",
    "postgres",
  ]);
  const available = versions.DBEngineVersions.filter(
    x => /^15\.\d+$/.test(x.EngineVersion) && x.Status === "available"
  )
    .map(x => x.EngineVersion)
    .sort((a, b) => Number(a.split(".")[1]) - Number(b.split(".")[1]));
  const postgresVersion = available.at(-1);
  if (!postgresVersion) throw new Error("DEPLOY_POSTGRES_VERSION_UNAVAILABLE");
  report(
    "Aplicando infraestrutura com serviço parado para a migração protegida."
  );
  const parameters = [
    "ImageUri=" + repo + "@" + digest,
    "ImageRepositoryArn=" + repositoryArn,
    "CloudFrontPrefixListId=" + prefixId,
    "PostgresVersion=" + postgresVersion,
    ...(options.billing
      ? [
          "BillingMode=" + options.billing.mode,
          "BillingLiveApproved=" +
            (options.billing.liveApproved === true ? "true" : "false"),
          ...(options.billing.mode !== "disabled"
            ? [
                "StripeSecretResource=" +
                  options.billing.secretArn.split(":secret:")[1],
                "StripeAccessPriceId=" + options.billing.priceId,
                "StripePortalConfigurationId=" +
                  options.billing.portalConfigurationId,
              ]
            : []),
        ]
      : []),
    "DesiredCount=0",
  ];
  await aws([
    "cloudformation",
    "deploy",
    "--stack-name",
    stack,
    "--template-file",
    "infra/aws/cloudformation.json",
    "--capabilities",
    "CAPABILITY_IAM",
    "--parameter-overrides",
    ...parameters,
    "--no-fail-on-empty-changeset",
  ]);
  const cloud = await outputs(stack);
  // Wait for all old workers to drain before taking a consistent pre-upgrade snapshot.
  await aws([
    "ecs",
    "wait",
    "services-stable",
    "--cluster",
    cloud.ClusterName,
    "--services",
    cloud.ServiceName,
  ]);
  const snapshotId = "gaia-before-" + stack + "-" + Date.now();
  await aws([
    "rds",
    "create-db-snapshot",
    "--db-instance-identifier",
    cloud.DatabaseId,
    "--db-snapshot-identifier",
    snapshotId,
  ]);
  await aws([
    "rds",
    "wait",
    "db-snapshot-available",
    "--db-snapshot-identifier",
    snapshotId,
  ]);
  const snapshot = await aws([
    "rds",
    "describe-db-snapshots",
    "--db-snapshot-identifier",
    snapshotId,
  ]);
  if (
    snapshot.DBSnapshots?.[0]?.Status !== "available" ||
    snapshot.DBSnapshots[0].DBInstanceIdentifier !== cloud.DatabaseId
  )
    throw new Error("DEPLOY_SNAPSHOT_UNVERIFIED");
  report("Snapshot confirmado; executando migração com identidade separada.");
  const network = {
    awsvpcConfiguration: {
      assignPublicIp: "ENABLED",
      subnets: [cloud.PublicSubnet1, cloud.PublicSubnet2],
      securityGroups: [cloud.ApplicationSecurityGroup],
    },
  };
  const task = await aws([
    "ecs",
    "run-task",
    "--cluster",
    cloud.ClusterName,
    "--launch-type",
    "FARGATE",
    "--platform-version",
    "1.4.0",
    "--task-definition",
    cloud.MigrationTaskArn,
    "--network-configuration",
    JSON.stringify(network),
    "--overrides",
    JSON.stringify({
      containerOverrides: [
        {
          name: "gaia",
          environment: [
            { name: "GAIA_PRE_MIGRATION_SNAPSHOT", value: snapshotId },
          ],
        },
      ],
    }),
  ]);
  if (task.failures?.length || task.tasks?.length !== 1)
    throw new Error("DEPLOY_MIGRATION_START_FAILED");
  const taskArn = task.tasks[0].taskArn;
  await aws([
    "ecs",
    "wait",
    "tasks-stopped",
    "--cluster",
    cloud.ClusterName,
    "--tasks",
    taskArn,
  ]);
  const completion = await aws([
    "ecs",
    "describe-tasks",
    "--cluster",
    cloud.ClusterName,
    "--tasks",
    taskArn,
  ]);
  const containers = completion.tasks?.[0]?.containers;
  if (
    completion.failures?.length ||
    containers?.length !== 1 ||
    containers[0].name !== "gaia" ||
    containers[0].exitCode !== 0
  )
    throw new Error("DEPLOY_MIGRATION_FAILED_SERVICE_REMAINS_STOPPED");
  await aws([
    "cloudformation",
    "deploy",
    "--stack-name",
    stack,
    "--template-file",
    "infra/aws/cloudformation.json",
    "--capabilities",
    "CAPABILITY_IAM",
    "--parameter-overrides",
    ...parameters.slice(0, -1),
    "DesiredCount=1",
    "--no-fail-on-empty-changeset",
  ]);
  await aws([
    "ecs",
    "wait",
    "services-stable",
    "--cluster",
    cloud.ClusterName,
    "--services",
    cloud.ServiceName,
  ]);
  report("Serviço estabilizado. Verificando HTTPS e readiness.");
  const health = await fetch(cloud.WebUrl + "/api/v1/health/ready", {
    signal: globalThis.AbortSignal.timeout(15000),
  });
  if (!health.ok || (await health.json()).status !== "ready")
    throw new Error("DEPLOY_PUBLIC_READINESS_FAILED");
  return {
    source,
    image: repo + "@" + digest,
    webUrl: cloud.WebUrl,
    downloadBaseUrl: cloud.DownloadBaseUrl,
    installerBucket: cloud.InstallerBucketName,
    bootstrapSecretArn: cloud.BootstrapSecretArn,
    snapshotId,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    const args = process.argv.slice(2),
      values = new Map(),
      allowed = [
        "--region",
        "--stack",
        "--billing-mode",
        "--stripe-secret-arn",
        "--stripe-price-id",
        "--stripe-portal-configuration-id",
        "--billing-live-approved",
      ];
    for (let i = 0; i < args.length; i += 2) {
      if (!allowed.includes(args[i]) || !args[i + 1] || values.has(args[i]))
        throw new Error("DEPLOY_OPTIONS_INVALID");
      values.set(args[i], args[i + 1]);
    }
    const region = values.get("--region"),
      stack = values.get("--stack");
    if (
      !values.has("--billing-mode") &&
      allowed.slice(3).some(k => values.has(k))
    )
      throw new Error("DEPLOY_BILLING_OPTIONS_INVALID");
    const billing = values.has("--billing-mode")
      ? {
          mode: values.get("--billing-mode"),
          secretArn: values.get("--stripe-secret-arn"),
          priceId: values.get("--stripe-price-id"),
          portalConfigurationId: values.get("--stripe-portal-configuration-id"),
          liveApproved: values.get("--billing-live-approved") === "true",
        }
      : undefined;
    // Refuse stale/missing templates before any AWS mutation.
    for (const file of [
      "infra/aws/registry.json",
      "infra/aws/cloudformation.json",
    ])
      JSON.parse(await readFile(file, "utf8"));
    console.log(JSON.stringify(await deploy({ region, stack, billing })));
  } catch (error) {
    const code =
      error instanceof Error && /^[A-Z_]+$/.test(error.message)
        ? error.message
        : "DEPLOY_FAILED";
    console.error(JSON.stringify({ event: "aws_deploy_failed", code }));
    process.exitCode = 1;
  }
}
