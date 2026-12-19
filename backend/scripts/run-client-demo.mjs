import "dotenv/config";
import { spawn } from "node:child_process";
import { Client } from "pg";
import { setTimeout as delay } from "node:timers/promises";

function requiredEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required .env setting: ${name}`);
  return value;
}

function envOrDefault(name, fallback) {
  return process.env[name]?.trim() || fallback;
}

const demoUrl = requiredEnv("DATABASE_URL");
const databaseUrl = new URL(demoUrl);
const databaseName = decodeURIComponent(databaseUrl.pathname.replace(/^\//, ""));
if (!databaseName) throw new Error("DATABASE_URL must include a database name.");
const apiAddress = new URL(envOrDefault("API_BASE_URL", "http://127.0.0.1:4000"));
// The API binds to IPv4 (0.0.0.0). Node fetch may resolve localhost to ::1
// first on Windows and fail without trying 127.0.0.1, so use the IPv4 loopback.
if (apiAddress.hostname === "localhost") apiAddress.hostname = "127.0.0.1";
const apiUrl = apiAddress.toString().replace(/\/$/, "");
const issuerUrl = envOrDefault("DEV_MOCK_AUTH_BASE_URL", "http://127.0.0.1:4011").replace(/\/$/, "");
const issuerAddress = new URL(issuerUrl);
const env = {
  ...process.env,
  DATABASE_URL: demoUrl,
  AUTH0_ISSUER_BASE_URL: `${issuerUrl}/`,
  API_AUDIENCE: envOrDefault("API_AUDIENCE", "https://api.examinity.local"),
  AUTH0_CLAIM_NAMESPACE: envOrDefault("AUTH0_CLAIM_NAMESPACE", "https://examinity.in/"),
  AUTH0_ADMIN_CLIENT_ID: envOrDefault("AUTH0_ADMIN_CLIENT_ID", "local-admin-client-id"),
  DEV_MOCK_AUTH_PORT: issuerAddress.port || (issuerAddress.protocol === "https:" ? "443" : "80"),
  STORAGE_ENDPOINT: process.env.STORAGE_ENDPOINT || "local",
  TERMS_VERSION: process.env.TERMS_VERSION || "v1",
  NODE_ENV: process.env.NODE_ENV || "development",
};
const children = [];
let reusedExistingApi = false;
const pnpm = (...args) => ["pnpm", "--config.verify-deps-before-run=false", ...args];

async function ensureDatabase() {
  // Normal operation uses the database named by DATABASE_URL directly. Database
  // creation is opt-in because hosted PostgreSQL users usually cannot connect to
  // a separate postgres maintenance database.
  if (process.env.CLIENT_DEMO_CREATE_DATABASE !== "true") {
    console.log(`Using PostgreSQL database ${databaseName} from DATABASE_URL.`);
    return;
  }
  const adminConnection = new URL(demoUrl);
  adminConnection.pathname = "/postgres";
  adminConnection.search = "";
  const client = new Client({ connectionString: process.env.POSTGRES_ADMIN_URL || adminConnection.toString() });
  await client.connect();
  const found = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [databaseName]);
  if (found.rowCount === 0) {
    const quotedDatabaseName = `"${databaseName.replaceAll('"', '""')}"`;
    await client.query(`CREATE DATABASE ${quotedDatabaseName}`);
  }
  await client.end();
  console.log(`PostgreSQL database ${databaseName} is ready.`);
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: "inherit", shell: true, cwd: process.cwd() });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${command} ${args.join(" ")} exited ${code}`))));
  });
}

function start(command, args) {
  const child = spawn(command, args, { env, stdio: "inherit", shell: true, cwd: process.cwd() });
  children.push(child);
  return child;
}

async function waitFor(url, label, { postBody, child, timeoutMs = 60_000 } = {}) {
  const attempts = Math.ceil(timeoutMs / 1000);
  let lastFailure = "no response received";
  for (let i = 0; i < attempts; i += 1) {
    if (child && (child.exitCode !== null || child.signalCode !== null)) {
      throw new Error(`${label} process exited before becoming ready (exit code ${child.exitCode}, signal ${child.signalCode ?? "none"}).`);
    }
    try {
      const response = await fetch(
        url,
        postBody
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(postBody),
            }
          : {},
      );
      if (response.ok) {
        console.log(`${label} is ready`);
        return await response.json().catch(() => ({}));
      }
      const responseText = await response.text().catch(() => "");
      lastFailure = `HTTP ${response.status}${responseText ? `: ${responseText.slice(0, 300)}` : ""}`;
    } catch (error) {
      lastFailure = error instanceof Error ? `${error.message}${error.cause?.code ? ` (${error.cause.code})` : ""}` : String(error);
    }
    await delay(1000);
  }
  throw new Error(`${label} did not become ready at ${url} after ${timeoutMs / 1000}s. Last check: ${lastFailure}`);
}

async function json(method, url, token, body, headers = {}) {
  const response = await fetch(url, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { raw: text };
  }
  console.log(`${method} ${url} -> ${response.status}`);
  if (response.status >= 400) console.log(JSON.stringify(parsed, null, 2));
  return { status: response.status, body: parsed };
}

async function main() {
  await ensureDatabase();
  await run("corepack", pnpm("db:generate"));
  await run("corepack", pnpm("db:deploy"));
  await run("corepack", pnpm("db:seed"));
  await run("corepack", pnpm("exec", "tsx", "scripts/seed-client-demo-role.ts"));

  try {
    await waitFor(`${issuerUrl}/.well-known/openid-configuration`, "Existing mock issuer");
  } catch {
    start("corepack", pnpm("dev:mock-auth"));
    await waitFor(`${issuerUrl}/.well-known/openid-configuration`, "Mock issuer");
  }
  const passwordlessProbe = await fetch(`${issuerUrl}/mock/passwordless/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ connection: "email", email: "email.demo@example.test" }),
  });
  const passwordlessProbeBody = await passwordlessProbe.json().catch(() => ({}));
  if (!passwordlessProbe.ok || passwordlessProbeBody.delivery !== "mock_only")
    throw new Error(
      "The issuer on port 4011 is an older mock. Stop that issuer and restart `corepack pnpm client:demo` from this checkout to enable local email/phone OTP demos.",
    );
  await run("corepack", pnpm("build"));
  try {
    await waitFor(`${apiUrl}/health/ready`, "Existing API");
    reusedExistingApi = true;
  } catch {
    // The API has already been built above. Invoke the compiled entry directly
    // so `pnpm start` does not trigger the package's `prestart` build a second time.
    const apiProcess = start(process.execPath, ["dist/src/main.js"]);
    await waitFor(`${apiUrl}/health/live`, "API liveness", { child: apiProcess });
    await waitFor(`${apiUrl}/health/ready`, "API readiness");
  }

  const tokenResponse = await json("POST", `${issuerUrl}/oauth/token`, null, { profile: "admin" });
  const token = tokenResponse.body.access_token;
  if (!token)
    throw new Error(
      "The issuer on port 4011 does not support the passwordless admin profile. Restart the local mock issuer from this checkout.",
    );

  const sync = await json("POST", `${apiUrl}/api/v1/auth/sync`, token, {
    terms_accepted: true,
    terms_version: "v1",
    registration_source: "SOCIAL",
  });
  if (sync.status >= 400) {
    if (reusedExistingApi && sync.status === 503 && sync.body?.error?.code === "auth_keys_unavailable")
      throw new Error(
        `The API already running at ${apiUrl} is not configured for the local mock issuer (${issuerUrl}/). Stop that API, then run \`corepack pnpm client:demo\` again without starting \`pnpm start\` or \`pnpm start:dev\` separately. The demo will start the API with its required mock configuration.`,
      );
    throw new Error("Could not sync the local mock admin; see API response above.");
  }

  const adminSubject = "auth0|local-demo-user";
  const database = new Client({ connectionString: demoUrl });
  await database.connect();
  const existingAdmin = await database.query(`
    SELECT 1
    FROM identity.user_role_assignments a
    JOIN identity.roles r ON r.id = a.role_id
    JOIN identity.users u ON u.id = a.user_id
    WHERE a.status = 'ACTIVE' AND r.code = 'SUPER_ADMIN' AND r.active AND u.status = 'ACTIVE'
      AND (a.starts_at IS NULL OR a.starts_at <= NOW())
      AND (a.ends_at IS NULL OR a.ends_at > NOW())
    LIMIT 1
  `);
  await database.end();
  const activeAdmin = existingAdmin.rowCount > 0;
  if (!activeAdmin) {
    env.BOOTSTRAP_AUTH0_SUB = adminSubject;
    await run("corepack", pnpm("bootstrap:super-admin"));
  }

  const me = await json("GET", `${apiUrl}/api/v1/auth/me`, token);
  if (!me.body?.data?.roles?.includes("SUPER_ADMIN")) throw new Error("Local mock identity is not SUPER_ADMIN after bootstrap.");
  const userId = me.body?.data?.user?.id;
  console.log("Client demo is running.");
  console.log(`Swagger: ${apiUrl}/api/docs`);
  console.log(`Health:  ${apiUrl}/health/ready`);
  console.log(`Current user: ${userId}`);
  console.log("Postman: postman/Examinity-Module-1-Frozen-API.postman_collection.json");
  console.log(
    "Postman run order: issue admin token → issue user token → sync admin → sync user → run admin APIs → run regular-user denial checks.",
  );
  console.log("Keep this window open. Mock issuer :4011 and API :4000 stay running.");

  await new Promise(() => {});
}

main().catch((error) => {
  console.error(error);
  for (const child of children) child.kill();
  process.exitCode = 1;
});

for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    for (const child of children) child.kill();
    process.exit(0);
  });
