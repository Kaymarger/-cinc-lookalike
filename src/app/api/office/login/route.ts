import { POST as agentLogin } from "../../agent/login/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return agentLogin(request);
}
