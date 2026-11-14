import test from "node:test";
import assert from "node:assert/strict";
import { deploy, validateOptions } from "../../infra/aws/deploy.mjs";
import { readFile } from "node:fs/promises";
const source = "a".repeat(40),
  digest = "sha256:" + "b".repeat(64);
const cloud = {
  WebUrl: "https://fixture.cloudfront.net",
  DownloadBaseUrl: "https://fixture.cloudfront.net/downloads",
  InstallerBucketName: "fixture-private",
  ClusterName: "fixture-cluster",
  ServiceName: "fixture-service",
  MigrationTaskArn: "fixture-migration",
  DatabaseId: "fixture-db",
  PublicSubnet1: "subnet-1",
  PublicSubnet2: "subnet-2",
  ApplicationSecurityGroup: "sg-fixture",
  BootstrapSecretArn: "fixture-bootstrap",
};
function fixture(mode) {
  const calls = [];
  const run = async (program, args) => {
    calls.push({ program, args });
    if (program === "git")
      return args[0] === "status"
        ? mode === "dirty"
          ? " M source.ts"
          : ""
        : source;
    assert.equal(program, "aws");
    const [service, action] = args;
    let body = {};
    if (service === "sts") {
      if (mode === "identity") throw new Error("AWS_IDENTITY_UNAVAILABLE");
      body = {
        Account: "123456789012",
        Arn: "arn:aws:iam::123456789012:role/Fixture",
      };
    } else if (action === "deploy") return "Successfully created/updated stack";
    else if (action === "wait") return "";
    else if (action === "describe-stacks") {
      const values = args[args.indexOf("--stack-name") + 1].endsWith(
        "-registry"
      )
        ? {
            RepositoryUri:
              "123456789012.dkr.ecr.us-east-1.amazonaws.com/fixture",
            RepositoryArn:
              "arn:aws:ecr:us-east-1:123456789012:repository/fixture",
          }
        : cloud;
      body = {
        Stacks: [
          {
            Outputs: Object.entries(values).map(([OutputKey, OutputValue]) => ({
              OutputKey,
              OutputValue,
            })),
          },
        ],
      };
    } else if (action === "list-images")
      body = { imageIds: [{ imageTag: source }] };
    else if (action === "describe-images")
      body = { imageDetails: [{ imageDigest: digest }] };
    else if (action === "describe-managed-prefix-lists")
      body = { PrefixLists: [{ PrefixListId: "pl-abc123" }] };
    else if (action === "describe-db-engine-versions")
      body = {
        DBEngineVersions: [
          { EngineVersion: "15.9", Status: "available" },
          { EngineVersion: "15.10", Status: "available" },
          { EngineVersion: "17.1", Status: "available" },
        ],
      };
    else if (action === "describe-db-snapshots")
      body = {
        DBSnapshots: [
          {
            Status: mode === "snapshot" ? "creating" : "available",
            DBInstanceIdentifier: cloud.DatabaseId,
          },
        ],
      };
    else if (action === "run-task")
      body = { tasks: [{ taskArn: "fixture-task" }], failures: [] };
    else if (action === "describe-tasks")
      body = {
        tasks: [
          {
            containers: [
              { name: "gaia", exitCode: mode === "migration" ? 1 : 0 },
            ],
          },
        ],
      };
    else assert.equal(action, "create-db-snapshot");
    return JSON.stringify(body);
  };
  return { run, calls };
}
test("AWS rollout verifies identity, snapshot, stopped workers and migration exit before activation", async () => {
  const f = fixture(),
    prior = globalThis.fetch;
  globalThis.fetch = async url => {
    assert.equal(url, cloud.WebUrl + "/api/v1/health/ready");
    return Response.json({ status: "ready" });
  };
  try {
    const result = await deploy(
      { region: "us-east-1", stack: "gaia-fixture" },
      f.run,
      () => {}
    );
    assert.equal(result.source, source);
    assert.ok(result.image.endsWith("@" + digest));
    const calls = f.calls.filter(x => x.program === "aws").map(x => x.args);
    const activation = calls.findIndex(a => a.includes("DesiredCount=1")),
      task = calls.findIndex(a => a.includes("run-task")),
      verifiedSnapshot = calls.findIndex(a =>
        a.includes("describe-db-snapshots")
      ),
      completion = calls.findIndex(a => a.includes("describe-tasks"));
    assert.ok(
      verifiedSnapshot < task && task < completion && completion < activation
    );
    assert.ok(
      calls
        .find(a => a.includes("DesiredCount=0"))
        .includes("PostgresVersion=15.10")
    );
    assert.ok(!calls.some(a => a.includes("get-secret-value")));
  } finally {
    globalThis.fetch = prior;
  }
});
for (const mode of ["identity", "dirty", "snapshot", "migration"])
  test("AWS rollout fails closed at " + mode, async () => {
    const f = fixture(mode);
    await assert.rejects(
      deploy({ region: "us-east-1", stack: "gaia-fixture" }, f.run, () => {})
    );
    assert.ok(!f.calls.some(c => c.args.includes("DesiredCount=1")));
    if (["identity", "dirty"].includes(mode))
      assert.ok(!f.calls.some(c => c.args.includes("deploy")));
    if (mode === "snapshot")
      assert.ok(!f.calls.some(c => c.args.includes("run-task")));
  });
test("AWS template keeps runtime secrets scoped and storage private", async () => {
  const template = JSON.parse(
      await readFile("infra/aws/cloudformation.json", "utf8")
    ),
    r = template.Resources;
  assert.equal(r.Database.Properties.PubliclyAccessible, false);
  assert.equal(r.Database.Properties.DeletionProtection, true);
  assert.equal(r.Database.DeletionPolicy, "Retain");
  assert.ok(
    r.InstallerBucket.Properties.PublicAccessBlockConfiguration
      .BlockPublicPolicy
  );
  assert.ok(r.MediaFilesystem.Properties.Encrypted);
  assert.ok(
    !r.ApplicationTask.Properties.ContainerDefinitions[0].Secrets.some(
      x => x.Name === "GAIA_DB_MASTER_SECRET"
    )
  );
  assert.ok(
    r.MigrationTask.Properties.ContainerDefinitions[0].Secrets.some(
      x => x.Name === "GAIA_DB_MASTER_SECRET"
    )
  );
  assert.equal(r.Service.Properties.DesiredCount.Ref, "DesiredCount");
  assert.ok(
    r.Distribution.Properties.DistributionConfig.Origins[0].OriginCustomHeaders.some(
      x => x.HeaderName === "X-Gaia-Origin"
    )
  );
  for (const options of [
    { region: "invalid", stack: "gaia" },
    { region: "us-east-1", stack: "../bad" },
  ])
    assert.throws(() => validateOptions(options));
});
