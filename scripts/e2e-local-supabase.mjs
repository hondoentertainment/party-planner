/**
 * Run every browser test, signed-in ones included, against a throwaway Supabase
 * on this computer. Needs Docker, and no secrets.
 *
 *   npm run supabase:start
 *   npm run test:e2e:local [-- playwright arguments]
 */
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost):/;

function localStack() {
  try {
    const out = execFileSync("npx", ["--yes", "supabase@3.8.0", "status", "-o", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
  } catch {
    console.error("No local Supabase is running. Start one with: npm run supabase:start");
    process.exit(1);
  }
}

const stack = localStack();
if (!LOCAL.test(stack.API_URL ?? "")) {
  console.error("Refusing to run: these tests create users and events, and this is not a local Supabase.");
  process.exit(1);
}

// A fresh user each run, so nothing left over from the last run can matter.
const user = {
  email: `e2e-${Date.now()}@example.com`,
  password: randomBytes(18).toString("base64url"),
  name: "E2E Host",
};
const response = await fetch(`${stack.API_URL}/auth/v1/admin/users`, {
  method: "POST",
  headers: {
    apikey: stack.SERVICE_ROLE_KEY,
    authorization: `Bearer ${stack.SERVICE_ROLE_KEY}`,
    "content-type": "application/json",
  },
  body: JSON.stringify({
    email: user.email,
    password: user.password,
    email_confirm: true,
    user_metadata: { display_name: user.name },
  }),
});
if (!response.ok) {
  console.error("Could not create the test user:", response.status, await response.text());
  process.exit(1);
}

const env = {
  ...process.env,
  VITE_SUPABASE_URL: stack.API_URL,
  VITE_SUPABASE_ANON_KEY: stack.ANON_KEY,
  E2E_EMAIL: user.email,
  E2E_PASSWORD: user.password,
  E2E_DISPLAY_NAME: user.name,
  // The local stack runs without edge functions (email sending).
  E2E_NO_EDGE_FUNCTIONS: "1",
};

for (const args of [
  ["run", "build"],
  ["run", "test:e2e", "--", "--project=chromium", ...process.argv.slice(2)],
]) {
  const { status } = spawnSync("npm", args, { stdio: "inherit", env });
  if (status !== 0) process.exit(status ?? 1);
}
